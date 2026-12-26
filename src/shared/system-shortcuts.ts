/**
 * Shortcuts the operating system or the desktop usually keeps for itself. Aether cannot always
 * receive them (the system acts first), so the shortcut editor warns before one is used.
 * The lists cover the defaults of Windows 10/11, macOS and common Linux desktops (GNOME, KDE);
 * a user's own system settings can differ.
 */
import { msg } from './i18n';
import { parseAccelerator } from './commands';

interface Reserved {
  keys: string;
  what: string;
}

const WINDOWS: Reserved[] = [
  { keys: 'Alt+F4', what: msg('closes the window') },
  { keys: 'Alt+Tab', what: msg('switches between windows') },
  { keys: 'Alt+Shift+Tab', what: msg('switches between windows') },
  { keys: 'Alt+Esc', what: msg('switches between windows') },
  { keys: 'Alt+Space', what: msg('opens the window menu') },
  { keys: 'Ctrl+Esc', what: msg('opens the Start menu') },
  { keys: 'Ctrl+Shift+Esc', what: msg('opens Task Manager') },
  { keys: 'Ctrl+Alt+Delete', what: msg('opens the security screen') },
  { keys: 'Ctrl+Alt+Tab', what: msg('switches between windows') },
  { keys: 'PrintScreen', what: msg('takes a screenshot') },
  { keys: 'Ctrl+Shift+Space', what: msg('may switch the input language') },
  { keys: 'Alt+Shift', what: msg('switches the input language') },
];

const MAC: Reserved[] = [
  { keys: 'Cmd+Q', what: msg('quits the app') },
  { keys: 'Cmd+Tab', what: msg('switches between apps') },
  { keys: 'Cmd+Shift+Tab', what: msg('switches between apps') },
  { keys: 'Cmd+Space', what: msg('opens Spotlight') },
  { keys: 'Ctrl+Space', what: msg('switches the input source') },
  { keys: 'Ctrl+Alt+Space', what: msg('switches the input source') },
  { keys: 'Cmd+H', what: msg('hides the app') },
  { keys: 'Cmd+Alt+H', what: msg('hides the other apps') },
  { keys: 'Cmd+M', what: msg('minimises the window') },
  { keys: 'Cmd+`', what: msg('switches between windows of the app') },
  { keys: 'Cmd+Alt+Esc', what: msg('opens Force Quit') },
  { keys: 'Cmd+Ctrl+Q', what: msg('locks the screen') },
  { keys: 'Cmd+Shift+3', what: msg('takes a screenshot') },
  { keys: 'Cmd+Shift+4', what: msg('takes a screenshot') },
  { keys: 'Cmd+Shift+5', what: msg('takes a screenshot') },
  { keys: 'Cmd+Alt+D', what: msg('shows or hides the Dock') },
  { keys: 'Ctrl+Up', what: msg('opens Mission Control') },
  { keys: 'Ctrl+Down', what: msg('shows the app’s windows') },
  { keys: 'Ctrl+Left', what: msg('moves to another desktop') },
  { keys: 'Ctrl+Right', what: msg('moves to another desktop') },
];

const LINUX: Reserved[] = [
  { keys: 'Alt+F4', what: msg('closes the window') },
  { keys: 'Alt+Tab', what: msg('switches between windows') },
  { keys: 'Alt+Shift+Tab', what: msg('switches between windows') },
  { keys: 'Alt+F2', what: msg('opens the run dialog') },
  { keys: 'Ctrl+Alt+T', what: msg('opens a terminal') },
  { keys: 'Ctrl+Alt+Delete', what: msg('logs out or restarts') },
  { keys: 'Ctrl+Alt+L', what: msg('locks the screen') },
  { keys: 'Ctrl+Alt+Left', what: msg('may move to another desktop') },
  { keys: 'Ctrl+Alt+Right', what: msg('may move to another desktop') },
  { keys: 'Ctrl+Alt+Up', what: msg('may move to another desktop') },
  { keys: 'Ctrl+Alt+Down', what: msg('may move to another desktop') },
  { keys: 'PrintScreen', what: msg('takes a screenshot') },
];

function listFor(platform: string): Reserved[] {
  return platform === 'darwin' ? MAC : platform === 'win32' ? WINDOWS : LINUX;
}

/**
 * What the system does with these keys on this platform, or null when they are free. Any
 * shortcut with the Windows key (Super) is the system's on Windows and Linux.
 */
export function systemShortcutConflict(accelerator: string | null, platform: string): string | null {
  if (!accelerator) return null;
  const parsed = parseAccelerator(accelerator, platform);
  if (!parsed) return null;
  if (parsed.meta && platform !== 'darwin') return msg('the Windows key is used by the system');
  for (const r of listFor(platform)) {
    const p = parseAccelerator(r.keys, platform);
    if (p && p.ctrl === parsed.ctrl && p.meta === parsed.meta && p.alt === parsed.alt && p.shift === parsed.shift && p.key === parsed.key) return r.what;
  }
  return null;
}
