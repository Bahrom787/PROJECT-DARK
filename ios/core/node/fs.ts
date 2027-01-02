/**
 * node:fs over the app's own folders. Paths are made up and stay the same when iOS moves the
 * app's container (it does on every update): /data (private), /documents (shown in Files),
 * /tmp, /export (a file written there is handed to the user to save or share) and /folders/<id>
 * (a folder the user picked in Files). Swift turns them into real ones (ios/Aether/Core/Files.swift)
 * and refuses anything else.
 */
import { Buffer } from '../buffer';
import { host } from '../host';

export interface FileStat {
  size: number;
  mtimeMs: number;
  isFile: () => boolean;
  isDirectory: () => boolean;
  isSymbolicLink: () => boolean;
}
interface RawStat {
  size: number;
  mtimeMs: number;
  type: 'file' | 'directory' | 'link';
}
const wrap = (s: RawStat): FileStat => ({
  size: s.size,
  mtimeMs: s.mtimeMs,
  isFile: () => s.type === 'file',
  isDirectory: () => s.type === 'directory',
  isSymbolicLink: () => s.type === 'link',
});
type Data = string | Uint8Array;
type ReadOptions = string | { encoding?: string } | undefined;
const encodingOf = (o: ReadOptions) => (typeof o === 'string' ? o : o?.encoding);
const body = (data: Data) => (typeof data === 'string' ? { text: data } : { data: host.toBase64(data) });
const result = (base64: string, options: ReadOptions) => {
  const bytes = Buffer.from(base64, 'base64');
  return encodingOf(options) ? bytes.toString() : bytes;
};

export const existsSync = (path: string): boolean => host.sync<boolean>('fs.exists', { path });
export function readFileSync(path: string, options: string | { encoding: string }): string;
export function readFileSync(path: string): Buffer;
export function readFileSync(path: string, options?: ReadOptions): string | Buffer {
  return result(host.sync<string>('fs.read', { path }), options);
}
export const statSync = (path: string): FileStat => wrap(host.sync<RawStat>('fs.stat', { path }));
export const renameSync = (from: string, to: string): void => host.sync<void>('fs.rename', { from, to });
export const appendFileSync = (path: string, text: string): void => host.sync<void>('fs.write', { path, text, append: true });

export const mkdirSync = (path: string): void => host.sync<void>('fs.mkdir', { path });
export const constants = { W_OK: 2 };
/** Only asked about the Windows portable edition's folder. */
export const accessSync = (): never => {
  throw new Error('Not available on iOS');
};

export const promises = {
  async readFile(path: string, options?: ReadOptions): Promise<string | Buffer> {
    return result(await host.request<string>('fs.read', { path }), options);
  },
  async writeFile(path: string, data: Data, options?: string | { flag?: string; mode?: number }): Promise<void> {
    const exclusive = typeof options === 'object' && options.flag === 'wx';
    await host.request('fs.write', { path, ...body(data), ...(exclusive ? { exclusive } : {}) });
  },
  async mkdir(path: string): Promise<void> {
    await host.request('fs.mkdir', { path });
  },
  async readdir(path: string, options?: { withFileTypes?: boolean }): Promise<unknown[]> {
    const entries = await host.request<(RawStat & { name: string })[]>('fs.list', { path });
    return options?.withFileTypes ? entries.map((e) => ({ name: e.name, ...wrap(e) })) : entries.map((e) => e.name);
  },
  async stat(path: string): Promise<FileStat> {
    return wrap(await host.request<RawStat>('fs.stat', { path }));
  },
  async lstat(path: string): Promise<FileStat> {
    return wrap(await host.request<RawStat>('fs.stat', { path, link: true }));
  },
  realpath: (path: string): Promise<string> => host.request<string>('fs.realpath', { path }),
  rename: (from: string, to: string): Promise<void> => host.request('fs.rename', { from, to }),
  copyFile: (from: string, to: string): Promise<void> => host.request('fs.copy', { from, to }),
  async rm(path: string, options?: { force?: boolean }): Promise<void> {
    await host.request('fs.remove', { path, force: options?.force === true });
  },
};
export default { existsSync, readFileSync, statSync, renameSync, appendFileSync, promises };
