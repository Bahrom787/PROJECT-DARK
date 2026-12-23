import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { codeBlocks, languageOf, previewDocument } from '../../src/shared/code';

vi.mock('electron', () => ({
  app: { getPath: () => '/tmp', isPackaged: false },
  protocol: { registerSchemesAsPrivileged: vi.fn() },
  net: { fetch: vi.fn() },
}));

const { CodeProjects } = await import('../../src/main/code-projects');

describe('AI Studio helpers', () => {
  it('picks the editor language from the file name', () => {
    expect(languageOf('src/App.tsx')).toBe('typescript');
    expect(languageOf('index.HTML')).toBe('html');
    expect(languageOf('main.py')).toBe('python');
    expect(languageOf('query.sql')).toBe('sql');
    expect(languageOf('LICENSE')).toBe('plaintext');
  });

  it('finds the code blocks of an answer with their language', () => {
    const blocks = codeBlocks('Here:\n```tsx\nconst a = 1;\n```\nand\n```\nplain\n```');
    expect(blocks).toEqual([
      { lang: 'tsx', code: 'const a = 1;' },
      { lang: '', code: 'plain' },
    ]);
  });

  it('puts linked CSS and JavaScript inline for the preview', () => {
    const files = [
      { path: 'index.html', content: '<link rel="stylesheet" href="style.css"><script src="./app.js"></script><script src="https://cdn.example/x.js"></script>' },
      { path: 'style.css', content: 'body{color:red}' },
      { path: 'app.js', content: 'document.title = "</script>"' },
    ];
    const html = previewDocument(files, 'index.html');
    expect(html).toContain('<style>body{color:red}</style>');
    expect(html).toContain('document.title = "<\\/script>"');
    // A file the project does not have stays a link (the frame's CSP then blocks it).
    expect(html).toContain('src="https://cdn.example/x.js"');
  });
});

describe('local project folders', () => {
  let root: string;
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'aether-code-'));
    await mkdir(join(root, 'src'));
    await mkdir(join(root, 'node_modules', 'pkg'), { recursive: true });
    await mkdir(join(root, '.git'));
    await writeFile(join(root, 'index.html'), '<h1>hi</h1>');
    await writeFile(join(root, 'src', 'app.ts'), 'export const x = 1;');
    await writeFile(join(root, 'node_modules', 'pkg', 'index.js'), 'module.exports = 1');
    await writeFile(join(root, '.git', 'config'), '[core]');
    await writeFile(join(root, '.env'), 'SECRET=1');
    await writeFile(join(root, 'photo.png'), Buffer.from([0x89, 0x50]));
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('reads only text files and leaves out dependencies, git, secrets and pictures', async () => {
    const project = await new CodeProjects().read(root);
    expect(project.files.map((f) => f.path).sort()).toEqual(['index.html', 'src/app.ts']);
    expect(project.skipped).toBe(2); // .env and photo.png
  });

  it('does not follow symbolic links out of the folder', async () => {
    const outside = await mkdtemp(join(tmpdir(), 'aether-outside-'));
    await writeFile(join(outside, 'secret.txt'), 'secret');
    await symlink(outside, join(root, 'linked'));
    const project = await new CodeProjects().read(root);
    expect(project.files.some((f) => f.path.startsWith('linked'))).toBe(false);
    await rm(outside, { recursive: true, force: true });
  });

  it('saves inside the picked folder and returns the previous content', async () => {
    const projects = new CodeProjects();
    const { id } = await projects.read(root);
    expect(await projects.save(id, 'index.html', '<h1>new</h1>')).toEqual({ previous: '<h1>hi</h1>' });
    expect(await readFile(join(root, 'index.html'), 'utf8')).toBe('<h1>new</h1>');
    expect(await projects.save(id, 'src/new.ts', 'x')).toEqual({ previous: null });
  });

  it('refuses paths outside the folder, secret files and folders not opened in this session', async () => {
    const projects = new CodeProjects();
    const { id } = await projects.read(root);
    await expect(projects.save(id, '../escape.txt', 'x')).rejects.toThrow();
    await expect(projects.save(id, '.env', 'x')).rejects.toThrow();
    await expect(projects.save(id, 'run.exe', 'x')).rejects.toThrow();
    await expect(projects.save('not-opened', 'index.html', 'x')).rejects.toThrow();
    projects.forget(id);
    await expect(projects.save(id, 'index.html', 'x')).rejects.toThrow();
  });
});

describe('saving through a link (2.3 audit)', () => {
  it('refuses a save that a symbolic link inside the folder would lead outside it', async () => {
    const root = await mkdtemp(join(tmpdir(), 'aether-root-'));
    const outside = await mkdtemp(join(tmpdir(), 'aether-out-'));
    await symlink(outside, join(root, 'link'), 'dir');
    await writeFile(join(root, 'a.ts'), 'x');
    const { staysInside } = await import('../../src/main/code-projects');
    expect(await staysInside(root, join(root, 'link', 'x.json'))).toBe(false);
    expect(await staysInside(root, join(root, 'src', 'new', 'b.ts'))).toBe(true);
    expect(await staysInside(root, join(root, 'a.ts'))).toBe(true);
    await symlink(join(outside, 'f.ts'), join(root, 'f.ts'));
    expect(await staysInside(root, join(root, 'f.ts'))).toBe(false);
    await rm(root, { recursive: true, force: true });
    await rm(outside, { recursive: true, force: true });
  });
});
