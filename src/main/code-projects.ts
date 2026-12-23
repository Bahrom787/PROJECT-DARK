/**
 * Local folders opened in AI Studio. A folder is read only after the user picks it in the system
 * dialog, and only text files of supported kinds are read (no node_modules, .git, build output or
 * hidden folders). Writing back is limited to folders the user picked in this session, inside
 * them, and only when the page asks for one file at a time after showing the change; the
 * previous content is returned so the change can be undone. The model never touches files.
 */
import { lstat, mkdir, readdir, readFile, realpath, stat, writeFile } from 'node:fs/promises';
import { dirname, extname, join, relative, sep } from 'node:path';
import { randomUUID } from 'node:crypto';
import { safeJoin } from './protocol';

export const CODE_EXTENSIONS = new Set(['.html', '.htm', '.css', '.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.py', '.sql', '.json', '.md', '.txt', '.svg', '.yml', '.yaml', '.toml', '.sh']);
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'out', 'release', '.next', '.venv', 'venv', '__pycache__', 'target', 'coverage']);
export const MAX_PROJECT_FILES = 300;
export const MAX_FILE_BYTES = 1024 * 1024;
const MAX_TOTAL_BYTES = 20 * 1024 * 1024;

export interface CodeFile {
  path: string;
  content: string;
}

export interface CodeProject {
  id: string;
  name: string;
  files: CodeFile[];
  /** Files left out: too many, too large or not text. */
  skipped: number;
}

export class CodeProjects {
  /** Folders the user picked in this session, by project id. */
  private readonly roots = new Map<string, string>();

  async read(root: string): Promise<CodeProject> {
    const files: CodeFile[] = [];
    let skipped = 0;
    let total = 0;
    const walk = async (dir: string): Promise<void> => {
      const entries = await readdir(dir, { withFileTypes: true });
      for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
        const full = join(dir, entry.name);
        if (entry.isSymbolicLink()) continue;
        if (entry.isDirectory()) {
          if (!SKIP_DIRS.has(entry.name) && !entry.name.startsWith('.')) await walk(full);
          continue;
        }
        if (!entry.isFile()) continue;
        if (!CODE_EXTENSIONS.has(extname(entry.name).toLowerCase()) || entry.name.startsWith('.env')) {
          skipped++;
          continue;
        }
        const size = (await stat(full)).size;
        if (files.length >= MAX_PROJECT_FILES || size > MAX_FILE_BYTES || total + size > MAX_TOTAL_BYTES) {
          skipped++;
          continue;
        }
        const content = await readFile(full, 'utf8');
        if (content.includes('\0')) {
          skipped++;
          continue;
        }
        total += size;
        files.push({ path: relative(root, full).split(sep).join('/'), content });
      }
    };
    await walk(root);
    const id = randomUUID();
    this.roots.set(id, root);
    return { id, name: root.split(/[\\/]/).filter(Boolean).pop() ?? root, files, skipped };
  }

  /** Writes one file inside a folder picked in this session. Returns what was there before. */
  async save(projectId: string, path: string, content: string): Promise<{ previous: string | null }> {
    const root = this.roots.get(projectId);
    if (!root) throw new Error('This folder was not opened in this session. Open it again to save.');
    if (!CODE_EXTENSIONS.has(extname(path).toLowerCase()) || /(^|\/)\.env/.test(path)) throw new Error('This kind of file cannot be saved from AI Studio.');
    const target = safeJoin(root, `/${path}`);
    if (!target) throw new Error('The path is outside the project folder.');
    // The path is checked as text above; a symbolic link inside the folder could still lead out.
    if (!(await staysInside(root, target))) throw new Error('The path is outside the project folder.');
    const previous = await readFile(target, 'utf8').catch(() => null);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content, 'utf8');
    return { previous };
  }

  forget(projectId: string): void {
    this.roots.delete(projectId);
  }
}

/**
 * True when the file and every folder on the way to it are really inside the root, after links
 * are followed (2.3 audit: a link in the project to another folder let a save write there).
 * The file itself may not be a link.
 */
export async function staysInside(root: string, target: string): Promise<boolean> {
  const realRoot = await realpath(root).catch(() => null);
  if (!realRoot) return false;
  const info = await lstat(target).catch(() => null);
  if (info?.isSymbolicLink()) return false;
  // The deepest part of the path that exists already decides where the new folders go.
  let existing = info ? target : dirname(target);
  while (!(await stat(existing).catch(() => null))) {
    const up = dirname(existing);
    if (up === existing) return false;
    existing = up;
  }
  const real = await realpath(existing).catch(() => null);
  if (!real) return false;
  const rel = relative(realRoot, real);
  return rel === '' || (!rel.startsWith('..') && !rel.startsWith(sep) && !/^[a-zA-Z]:/.test(rel));
}
