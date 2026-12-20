/** Helpers shared by the download manager and the downloads UI. */
import { msg, translator, type Translator } from './i18n';
import { formatNumber } from './i18n/format';

const EN = translator('en');

/**
 * Extensions of files that run code when opened on Windows, macOS or Linux. Aether never opens
 * downloads by itself; for these it asks a second time before opening one the user clicked.
 */
const EXECUTABLE = new Set([
  'exe', 'msi', 'msix', 'msixbundle', 'appx', 'appxbundle', 'bat', 'cmd', 'com', 'scr', 'pif', 'cpl', 'hta', 'jar', 'js', 'jse',
  'vbs', 'vbe', 'wsf', 'wsh', 'ps1', 'psm1', 'reg', 'lnk', 'inf', 'msc', 'dll', 'sys', 'gadget', 'application', 'appref-ms',
  'app', 'pkg', 'mpkg', 'dmg', 'command', 'tool', 'workflow', 'action', 'scpt', 'sh', 'bash', 'zsh', 'csh', 'run', 'bin',
  'deb', 'rpm', 'appimage', 'apk', 'py', 'pyw', 'pl', 'rb', 'desktop', 'xpi', 'crx',
  // Disk images (mounted files lose the "downloaded from the internet" mark on Windows).
  'iso', 'img', 'vhd', 'vhdx',
  // Shortcuts and handler files that run or open what they point at.
  'url', 'scf', 'library-ms', 'settingcontent-ms', 'search-ms', 'searchconnector-ms', 'webloc', 'inetloc', 'fileloc', 'terminal',
  // Windows: help, installer patches, script components, PowerShell and Office add-ins, Access, Java Web Start.
  'chm', 'hlp', 'msp', 'mst', 'msh', 'mshxml', 'ps1xml', 'ps2', 'ps2xml', 'psc1', 'psc2', 'psd1', 'wsc', 'ws', 'vb', 'ocx', 'xll', 'xbap',
  'diagcab', 'appinstaller', 'mde', 'ade', 'adp', 'jnlp', 'mht', 'mhtml',
  // More shells.
  'ksh', 'fish',
]);

export function fileExtension(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
}

export function isExecutableFile(name: string): boolean {
  return EXECUTABLE.has(fileExtension(name.trim().replace(/[.\s]+$/, '')));
}

/** http from anything but this computer or a private network address. */
export function isInsecureDownload(url: string): boolean {
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:') return false;
    const host = u.hostname.replace(/^\[|\]$/g, '');
    return !(host === 'localhost' || host === '::1' || /^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host));
  } catch {
    return false;
  }
}

/** Seconds left at the current speed, or null when it cannot be estimated. */
export function secondsLeft(total: number, received: number, speed: number): number | null {
  if (!total || total <= received || speed <= 0) return null;
  return Math.ceil((total - received) / speed);
}

/** "5 s", "2 min 5 s", "1 h 2 min", in the interface language when a translator is given. */
export function formatDuration(seconds: number, tr: Translator = EN): string {
  const { t } = tr;
  if (seconds < 60) return t('{seconds} s', { seconds });
  const m = Math.floor(seconds / 60);
  if (m < 60) return seconds % 60 ? t('{minutes} min {seconds} s', { minutes: m, seconds: seconds % 60 }) : t('{minutes} min', { minutes: m });
  const h = Math.floor(m / 60);
  return t('{hours} h {minutes} min', { hours: h, minutes: m % 60 });
}

const UNITS = [msg('{size} B'), msg('{size} KB'), msg('{size} MB'), msg('{size} GB'), msg('{size} TB')];

export function formatBytes(bytes: number, tr: Translator = EN): string {
  const { t } = tr;
  if (!bytes || bytes < 0) return t('{size} B', { size: 0 });
  const i = Math.min(UNITS.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const digits = i === 0 ? 0 : 1;
  const size = formatNumber(bytes / 1024 ** i, tr.locale, { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false });
  return t(UNITS[i] as string, { size });
}

/** One line of progress: size, speed and time left while running; size when done. */
export function downloadStatusText(d: { status: string; receivedBytes: number; totalBytes: number; speed: number }, tr: Translator = EN): string {
  const { t } = tr;
  const received = formatBytes(d.receivedBytes, tr);
  const size = d.totalBytes ? t('{received} of {total}', { received, total: formatBytes(d.totalBytes, tr) }) : received;
  switch (d.status) {
    case 'progressing': {
      const left = secondsLeft(d.totalBytes, d.receivedBytes, d.speed);
      const speed = d.speed ? ` · ${t('{speed}/s', { speed: formatBytes(d.speed, tr) })}` : '';
      const time = left !== null ? ` · ${t('{time} left', { time: formatDuration(left, tr) })}` : '';
      return `${size}${speed}${time}`;
    }
    case 'paused':
      return t('Paused · {size}', { size });
    case 'completed':
      return formatBytes(d.totalBytes || d.receivedBytes, tr);
    case 'cancelled':
      return t('Cancelled');
    default:
      return t('Failed');
  }
}

export const DOWNLOAD_CATEGORIES = ['documents', 'images', 'video', 'audio', 'archives', 'programs', 'other'] as const;
export type DownloadCategory = (typeof DOWNLOAD_CATEGORIES)[number];

export const DOWNLOAD_CATEGORY_LABELS: Record<DownloadCategory, string> = {
  documents: msg('Documents'),
  images: msg('Images'),
  video: msg('Video'),
  audio: msg('Audio'),
  archives: msg('Archives'),
  programs: msg('Programs'),
  other: msg('Other'),
};

const CATEGORY_EXTENSIONS: Record<Exclude<DownloadCategory, 'programs' | 'other'>, string[]> = {
  documents: ['pdf', 'doc', 'docx', 'odt', 'rtf', 'txt', 'md', 'xls', 'xlsx', 'ods', 'csv', 'ppt', 'pptx', 'odp', 'epub', 'djvu', 'tex', 'json', 'xml', 'html', 'htm'],
  images: ['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'bmp', 'svg', 'tif', 'tiff', 'heic', 'ico', 'psd', 'raw'],
  video: ['mp4', 'mkv', 'webm', 'mov', 'avi', 'wmv', 'flv', 'm4v', 'mpg', 'mpeg', '3gp'],
  audio: ['mp3', 'wav', 'flac', 'ogg', 'opus', 'm4a', 'aac', 'wma', 'aiff', 'mid', 'midi'],
  archives: ['zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz', 'zst', 'cab'],
};

/** The group a file belongs to on the downloads page, from its name (programs first, for safety). */
export function downloadCategory(name: string): DownloadCategory {
  if (isExecutableFile(name)) return 'programs';
  const ext = fileExtension(name);
  for (const [category, list] of Object.entries(CATEGORY_EXTENSIONS)) if (list.includes(ext)) return category as DownloadCategory;
  return 'other';
}
