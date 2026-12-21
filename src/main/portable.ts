/**
 * Portable Edition for Windows. electron-builder's "portable" build unpacks to a temporary folder
 * on each start and tells the app where the .exe really is (PORTABLE_EXECUTABLE_DIR). Aether then
 * keeps its profile in an "Aether Data" folder next to the .exe, so the browser can run from a USB
 * stick and leave nothing in the user's AppData.
 *
 * What does not travel: saved API keys and synced passwords are encrypted with Electron's
 * safeStorage, which on Windows is tied to the Windows user account. On another PC or account
 * they cannot be read, and Aether asks for them again. Nothing is built in: no keys and no models.
 */
import { accessSync, constants, mkdirSync } from 'node:fs';
import { win32 } from 'node:path';

export const PORTABLE_DATA_FOLDER = 'Aether Data';

export interface PortableInfo {
  portable: boolean;
  /** The folder with the profile when portable; null otherwise or when it cannot be written. */
  dataDir: string | null;
  /** Why the profile stayed in AppData although this is the portable build. */
  problem: 'not-writable' | null;
}

export function portableInfo(
  env: Record<string, string | undefined>,
  platform: NodeJS.Platform,
  packaged: boolean,
  fs: { mkdir(path: string): void; writable(path: string): boolean } = {
    mkdir: (path) => mkdirSync(path, { recursive: true }),
    writable: (path) => {
      try {
        accessSync(path, constants.W_OK);
        return true;
      } catch {
        return false;
      }
    },
  },
): PortableInfo {
  const exeDir = env['PORTABLE_EXECUTABLE_DIR'];
  // Only the packaged Windows portable build sets this; a variable set by hand elsewhere is ignored.
  if (!exeDir || platform !== 'win32' || !packaged) return { portable: false, dataDir: null, problem: null };
  // Windows-only build, so join with Windows rules (same result on Windows, stable in tests elsewhere).
  const dataDir = win32.join(exeDir, PORTABLE_DATA_FOLDER);
  try {
    fs.mkdir(dataDir);
    if (!fs.writable(dataDir)) return { portable: true, dataDir: null, problem: 'not-writable' };
  } catch {
    return { portable: true, dataDir: null, problem: 'not-writable' };
  }
  return { portable: true, dataDir, problem: null };
}

let current: PortableInfo = { portable: false, dataDir: null, problem: null };

/** Set once at start-up, before the profile is opened. */
export function setPortableInfo(info: PortableInfo): void {
  current = info;
}

export function portableState(): PortableInfo {
  return current;
}
