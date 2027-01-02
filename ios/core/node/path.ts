/** node:path for POSIX paths. */
export const sep = '/';

export function normalize(path: string): string {
  const absolute = path.startsWith('/');
  const out: string[] = [];
  for (const part of path.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') {
      if (out.length && out[out.length - 1] !== '..') out.pop();
      else if (!absolute) out.push('..');
    } else out.push(part);
  }
  const trailing = path.endsWith('/') && out.length ? '/' : '';
  return `${absolute ? '/' : ''}${out.join('/')}${trailing}` || (absolute ? '/' : '.');
}

export function join(...parts: string[]): string {
  const joined = parts.filter(Boolean).join('/');
  return joined ? normalize(joined) : '.';
}

export function resolve(...parts: string[]): string {
  let path = '';
  for (const part of [...parts].reverse()) {
    path = path ? `${part}/${path}` : part;
    if (part.startsWith('/')) break;
  }
  const full = normalize(path.startsWith('/') ? path : `/${path}`);
  return full.length > 1 ? full.replace(/\/$/, '') : full;
}

export function dirname(path: string): string {
  const clean = path.length > 1 ? path.replace(/\/+$/, '') : path;
  const at = clean.lastIndexOf('/');
  return at < 0 ? '.' : at === 0 ? '/' : clean.slice(0, at);
}

export function basename(path: string, suffix = ''): string {
  const name = path.replace(/\/+$/, '').split('/').pop() ?? '';
  return suffix && name !== suffix && name.endsWith(suffix) ? name.slice(0, -suffix.length) : name;
}

export function extname(path: string): string {
  const name = basename(path);
  const at = name.lastIndexOf('.');
  return at <= 0 ? '' : name.slice(at);
}

export function relative(from: string, to: string): string {
  const a = resolve(from).split('/').filter(Boolean);
  const b = resolve(to).split('/').filter(Boolean);
  let same = 0;
  while (same < a.length && same < b.length && a[same] === b[same]) same++;
  return [...a.slice(same).map(() => '..'), ...b.slice(same)].join('/');
}

/** Named by the Windows portable edition only, which does not exist here. */
export const win32 = { join };

export default { sep, normalize, join, resolve, dirname, basename, extname, relative };
