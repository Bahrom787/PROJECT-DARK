/**
 * Browser command registry and keyboard accelerator matching.
 * Accelerators use Electron syntax ("CmdOrCtrl+Shift+T"). They are matched in the main
 * process against `before-input-event`, so shortcuts work no matter which web page has focus.
 * Titles and categories are English and marked with msg(); show them with t(title).
 */
import { msg } from './i18n';

export type CommandId =
  | 'tab.new'
  | 'tab.close'
  | 'tab.reopen'
  | 'tab.next'
  | 'tab.previous'
  | 'tab.duplicate'
  | 'tab.pin'
  | 'tab.mute'
  | 'tab.select1'
  | 'tab.select2'
  | 'tab.select3'
  | 'tab.select4'
  | 'tab.select5'
  | 'tab.select6'
  | 'tab.select7'
  | 'tab.select8'
  | 'tab.selectLast'
  | 'nav.back'
  | 'nav.forward'
  | 'nav.reload'
  | 'nav.hardReload'
  | 'nav.stop'
  | 'nav.home'
  | 'address.focus'
  | 'find.open'
  | 'find.next'
  | 'find.previous'
  | 'zoom.in'
  | 'zoom.out'
  | 'zoom.reset'
  | 'palette.open'
  | 'devtools.toggle'
  | 'page.print'
  | 'page.save'
  | 'page.viewSource'
  | 'page.screenshot'
  | 'bookmark.toggle'
  | 'bookmarksBar.toggle'
  | 'history.open'
  | 'downloads.open'
  | 'bookmarks.open'
  | 'settings.open'
  | 'studio.open'
  | 'sidebar.toggle'
  | 'ai.toggle'
  | 'ai.open'
  | 'ai.hud'
  | 'ai.screen'
  | 'math.open'
  | 'code.open'
  | 'devmode.toggle'
  | 'media.panel'
  | 'reader.toggle'
  | 'extensions.panel'
  | 'workspace.next'
  | 'workspace.previous'
  | 'split.toggle'
  | 'split.close'
  | 'fullscreen.window'
  | 'fullscreen.exit'
  | 'mode.standard'
  | 'mode.compact'
  | 'mode.immersive'
  | 'mode.pure'
  | 'mode.custom'
  | 'mode.gaming'
  | 'widgets.panel'
  | 'tabs.organize'
  | 'ui.reveal';

/** Command groups, in English; translate where shown with t(category). */
export const COMMAND_CATEGORIES = [msg('Tabs'), msg('Navigation'), msg('Page'), msg('View'), msg('Fullscreen'), msg('Tools'), msg('Workspaces')] as const;

export interface CommandDefinition {
  id: CommandId;
  title: string;
  category: (typeof COMMAND_CATEGORIES)[number];
  /** Default accelerator on Windows/Linux. */
  defaultKey: string | null;
  /** Default accelerator on macOS, when it differs. */
  macKey?: string | null;
}

export const COMMANDS: CommandDefinition[] = [
  { id: 'tab.new', title: msg('New tab'), category: 'Tabs', defaultKey: 'CmdOrCtrl+T' },
  { id: 'tab.close', title: msg('Close tab'), category: 'Tabs', defaultKey: 'CmdOrCtrl+W' },
  { id: 'tab.reopen', title: msg('Reopen closed tab'), category: 'Tabs', defaultKey: 'CmdOrCtrl+Shift+T' },
  { id: 'tab.next', title: msg('Next tab'), category: 'Tabs', defaultKey: 'Ctrl+Tab' },
  { id: 'tab.previous', title: msg('Previous tab'), category: 'Tabs', defaultKey: 'Ctrl+Shift+Tab' },
  { id: 'tab.duplicate', title: msg('Duplicate tab'), category: 'Tabs', defaultKey: 'CmdOrCtrl+Shift+D' },
  { id: 'tab.pin', title: msg('Pin or unpin tab'), category: 'Tabs', defaultKey: null },
  { id: 'tab.mute', title: msg('Mute or unmute tab'), category: 'Tabs', defaultKey: 'CmdOrCtrl+Shift+M' },
  { id: 'tab.select1', title: msg('Go to tab 1'), category: 'Tabs', defaultKey: 'CmdOrCtrl+1' },
  { id: 'tab.select2', title: msg('Go to tab 2'), category: 'Tabs', defaultKey: 'CmdOrCtrl+2' },
  { id: 'tab.select3', title: msg('Go to tab 3'), category: 'Tabs', defaultKey: 'CmdOrCtrl+3' },
  { id: 'tab.select4', title: msg('Go to tab 4'), category: 'Tabs', defaultKey: 'CmdOrCtrl+4' },
  { id: 'tab.select5', title: msg('Go to tab 5'), category: 'Tabs', defaultKey: 'CmdOrCtrl+5' },
  { id: 'tab.select6', title: msg('Go to tab 6'), category: 'Tabs', defaultKey: 'CmdOrCtrl+6' },
  { id: 'tab.select7', title: msg('Go to tab 7'), category: 'Tabs', defaultKey: 'CmdOrCtrl+7' },
  { id: 'tab.select8', title: msg('Go to tab 8'), category: 'Tabs', defaultKey: 'CmdOrCtrl+8' },
  { id: 'tab.selectLast', title: msg('Go to last tab'), category: 'Tabs', defaultKey: 'CmdOrCtrl+9' },
  { id: 'nav.back', title: msg('Back'), category: 'Navigation', defaultKey: 'Alt+Left', macKey: 'Cmd+[' },
  { id: 'nav.forward', title: msg('Forward'), category: 'Navigation', defaultKey: 'Alt+Right', macKey: 'Cmd+]' },
  { id: 'nav.reload', title: msg('Reload'), category: 'Navigation', defaultKey: 'CmdOrCtrl+R' },
  { id: 'nav.hardReload', title: msg('Reload ignoring cache'), category: 'Navigation', defaultKey: 'CmdOrCtrl+Shift+R' },
  { id: 'nav.stop', title: msg('Stop loading'), category: 'Navigation', defaultKey: null },
  { id: 'nav.home', title: msg('Home page'), category: 'Navigation', defaultKey: 'Alt+Home', macKey: 'Cmd+Shift+H' },
  { id: 'address.focus', title: msg('Focus address bar'), category: 'Navigation', defaultKey: 'CmdOrCtrl+L' },
  { id: 'find.open', title: msg('Find in page'), category: 'Page', defaultKey: 'CmdOrCtrl+F' },
  { id: 'find.next', title: msg('Find next'), category: 'Page', defaultKey: 'CmdOrCtrl+G' },
  { id: 'find.previous', title: msg('Find previous'), category: 'Page', defaultKey: 'Shift+F3', macKey: 'Cmd+Shift+G' },
  { id: 'zoom.in', title: msg('Zoom in'), category: 'Page', defaultKey: 'CmdOrCtrl+=' },
  { id: 'zoom.out', title: msg('Zoom out'), category: 'Page', defaultKey: 'CmdOrCtrl+-' },
  { id: 'zoom.reset', title: msg('Reset zoom'), category: 'Page', defaultKey: 'CmdOrCtrl+0' },
  { id: 'palette.open', title: msg('Command palette'), category: 'Tools', defaultKey: 'CmdOrCtrl+K' },
  { id: 'devtools.toggle', title: msg('Developer tools'), category: 'Tools', defaultKey: 'F12', macKey: 'Cmd+Alt+I' },
  { id: 'page.print', title: msg('Print page'), category: 'Page', defaultKey: 'CmdOrCtrl+P' },
  { id: 'page.save', title: msg('Save page as'), category: 'Page', defaultKey: 'CmdOrCtrl+S' },
  { id: 'page.viewSource', title: msg('View page source'), category: 'Page', defaultKey: 'CmdOrCtrl+U', macKey: 'Cmd+Alt+U' },
  { id: 'page.screenshot', title: msg('Take screenshot of page'), category: 'Page', defaultKey: 'CmdOrCtrl+Shift+S' },
  { id: 'bookmark.toggle', title: msg('Bookmark this page'), category: 'Page', defaultKey: 'CmdOrCtrl+D' },
  { id: 'bookmarksBar.toggle', title: msg('Show or hide bookmarks bar'), category: 'View', defaultKey: 'CmdOrCtrl+Shift+B' },
  { id: 'history.open', title: msg('History'), category: 'Tools', defaultKey: 'CmdOrCtrl+H', macKey: 'Cmd+Y' },
  { id: 'downloads.open', title: msg('Downloads'), category: 'Tools', defaultKey: 'CmdOrCtrl+J', macKey: 'Cmd+Shift+J' },
  { id: 'bookmarks.open', title: msg('Bookmark manager'), category: 'Tools', defaultKey: 'CmdOrCtrl+Shift+O', macKey: 'Cmd+Alt+B' },
  { id: 'settings.open', title: msg('Settings'), category: 'Tools', defaultKey: 'CmdOrCtrl+,' },
  { id: 'studio.open', title: msg('Aether Studio'), category: 'View', defaultKey: 'CmdOrCtrl+Shift+,' },
  { id: 'sidebar.toggle', title: msg('Show or hide sidebar'), category: 'View', defaultKey: 'CmdOrCtrl+Shift+L' },
  { id: 'ai.toggle', title: msg('AI Assistant'), category: 'Tools', defaultKey: 'CmdOrCtrl+Shift+Space' },
  { id: 'ai.open', title: msg('AI Chat in a tab'), category: 'Tools', defaultKey: null },
  { id: 'ai.hud', title: msg('AI HUD over the page'), category: 'Tools', defaultKey: 'CmdOrCtrl+Shift+A' },
  // Registered with the system, so it works in every program (main/managers/screen-assistant.ts).
  // Ctrl+Option+Space switches the input source on macOS, so the Mac has its own keys.
  { id: 'ai.screen', title: msg('AI Screen Assistant (in any program)'), category: 'Tools', defaultKey: 'Ctrl+Alt+Space', macKey: 'Ctrl+Shift+Space' },
  { id: 'math.open', title: msg('Math Tutor'), category: 'Tools', defaultKey: null },
  { id: 'code.open', title: msg('AI Studio (code)'), category: 'Tools', defaultKey: null },
  { id: 'devmode.toggle', title: msg('Dev Studio panel'), category: 'Tools', defaultKey: 'CmdOrCtrl+Shift+E' },
  { id: 'media.panel', title: msg('Media Center'), category: 'Tools', defaultKey: 'CmdOrCtrl+Alt+M' },
  { id: 'reader.toggle', title: msg('Reader mode'), category: 'Tools', defaultKey: 'CmdOrCtrl+Alt+R' },
  { id: 'extensions.panel', title: msg('Extensions panel'), category: 'Tools', defaultKey: 'CmdOrCtrl+Shift+X' },
  { id: 'workspace.next', title: msg('Next workspace'), category: 'Workspaces', defaultKey: 'Ctrl+Alt+Right' },
  { id: 'workspace.previous', title: msg('Previous workspace'), category: 'Workspaces', defaultKey: 'Ctrl+Alt+Left' },
  { id: 'split.toggle', title: msg('Split view with next tab'), category: 'View', defaultKey: 'CmdOrCtrl+\\' },
  { id: 'split.close', title: msg('Close split view'), category: 'View', defaultKey: 'CmdOrCtrl+Shift+\\' },
  { id: 'fullscreen.window', title: msg('Toggle window fullscreen'), category: 'Fullscreen', defaultKey: 'F11', macKey: 'Ctrl+Cmd+F' },
  { id: 'fullscreen.exit', title: msg('Exit fullscreen and restore interface'), category: 'Fullscreen', defaultKey: 'CmdOrCtrl+Shift+F' },
  { id: 'mode.standard', title: msg('Standard mode'), category: 'Fullscreen', defaultKey: 'CmdOrCtrl+Alt+1' },
  { id: 'mode.compact', title: msg('Compact mode'), category: 'Fullscreen', defaultKey: 'CmdOrCtrl+Alt+2' },
  { id: 'mode.immersive', title: msg('Immersive mode'), category: 'Fullscreen', defaultKey: 'CmdOrCtrl+Alt+3' },
  { id: 'mode.pure', title: msg('Pure fullscreen mode'), category: 'Fullscreen', defaultKey: 'CmdOrCtrl+Alt+4' },
  { id: 'mode.custom', title: msg('Custom fullscreen mode'), category: 'Fullscreen', defaultKey: 'CmdOrCtrl+Alt+5' },
  { id: 'ui.reveal', title: msg('Reveal hidden interface'), category: 'Fullscreen', defaultKey: 'Alt+Space' },
  // Ctrl (not Cmd) on macOS too: Cmd+Shift+G is "Find previous" there.
  { id: 'mode.gaming', title: msg('Gaming mode on or off'), category: 'View', defaultKey: 'Ctrl+Shift+G' },
  { id: 'widgets.panel', title: msg('Widget panel'), category: 'Tools', defaultKey: 'CmdOrCtrl+Alt+W' },
  { id: 'tabs.organize', title: msg('Organize tabs (AI or by site)'), category: 'Tabs', defaultKey: null },
];

export const COMMAND_IDS = COMMANDS.map((c) => c.id);

export function defaultKeybindings(platform: string): Record<CommandId, string | null> {
  const map = {} as Record<CommandId, string | null>;
  for (const c of COMMANDS) {
    map[c.id] = platform === 'darwin' && c.macKey !== undefined ? c.macKey : c.defaultKey;
  }
  return map;
}

/** Minimal subset of Electron's `Input` used for matching. */
export interface KeyInput {
  type?: string;
  key: string;
  code?: string;
  control: boolean;
  meta: boolean;
  shift: boolean;
  alt: boolean;
}

interface ParsedAccelerator {
  ctrl: boolean;
  meta: boolean;
  shift: boolean;
  alt: boolean;
  key: string;
}

const KEY_ALIASES: Record<string, string> = {
  esc: 'escape',
  return: 'enter',
  left: 'arrowleft',
  right: 'arrowright',
  up: 'arrowup',
  down: 'arrowdown',
  plus: '+',
  space: ' ',
  del: 'delete',
};

export function parseAccelerator(accelerator: string, platform: string): ParsedAccelerator | null {
  // Split on '+' but keep a trailing '+' key ("CmdOrCtrl++").
  const parts = accelerator.split(/\+(?!$)/).map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return null;
  const result: ParsedAccelerator = { ctrl: false, meta: false, shift: false, alt: false, key: '' };
  const isMac = platform === 'darwin';
  for (let i = 0; i < parts.length; i++) {
    const raw = parts[i] as string;
    const p = raw.toLowerCase();
    const last = i === parts.length - 1;
    if (!last) {
      if (p === 'cmdorctrl' || p === 'commandorcontrol') {
        if (isMac) result.meta = true;
        else result.ctrl = true;
      } else if (p === 'ctrl' || p === 'control') result.ctrl = true;
      else if (p === 'cmd' || p === 'command' || p === 'meta' || p === 'super') result.meta = true;
      else if (p === 'shift') result.shift = true;
      else if (p === 'alt' || p === 'option' || p === 'altgr') result.alt = true;
      else return null;
    } else {
      result.key = KEY_ALIASES[p] ?? p;
    }
  }
  return result.key ? result : null;
}

/** Keys whose produced character changes with Shift; we compare by physical code instead. */
const CODE_KEYS: Record<string, string> = {
  '=': 'Equal',
  '-': 'Minus',
  '[': 'BracketLeft',
  ']': 'BracketRight',
  '\\': 'Backslash',
  ',': 'Comma',
  '.': 'Period',
  '/': 'Slash',
  ';': 'Semicolon',
  "'": 'Quote',
  '`': 'Backquote',
};

/** Whether two accelerators mean the same keys on this platform ("Ctrl+K" and "CmdOrCtrl+K" on Windows). */
export function sameAccelerator(a: string | null, b: string | null, platform: string): boolean {
  if (!a || !b) return false;
  const x = parseAccelerator(a, platform);
  const y = parseAccelerator(b, platform);
  if (!x || !y) return a === b;
  return x.ctrl === y.ctrl && x.meta === y.meta && x.alt === y.alt && x.shift === y.shift && x.key === y.key;
}

export function matchesAccelerator(accelerator: string | null, input: KeyInput, platform: string): boolean {
  if (!accelerator) return false;
  const parsed = parseAccelerator(accelerator, platform);
  if (!parsed) return false;
  if (parsed.ctrl !== input.control) return false;
  if (parsed.meta !== input.meta) return false;
  if (parsed.alt !== input.alt) return false;
  if (parsed.shift !== input.shift) return false;
  const key = input.key.toLowerCase();
  if (key === parsed.key) return true;
  // Digits and punctuation: compare the physical key so Shift / layouts do not break shortcuts.
  if (input.code) {
    const code = CODE_KEYS[parsed.key];
    if (code && input.code === code) return true;
    if (/^[0-9]$/.test(parsed.key) && input.code === `Digit${parsed.key}`) return true;
    if (/^[a-z]$/.test(parsed.key) && input.code === `Key${parsed.key.toUpperCase()}`) return true;
  }
  // "CmdOrCtrl+=" should also react to the "+" key (Shift+= on many layouts).
  if (parsed.key === '=' && key === '+') return true;
  return false;
}

export function findCommandForInput(
  bindings: Partial<Record<CommandId, string | null>>,
  input: KeyInput,
  platform: string,
): CommandId | null {
  for (const [id, accel] of Object.entries(bindings) as [CommandId, string | null][]) {
    if (matchesAccelerator(accel, input, platform)) return id;
  }
  return null;
}

/** Turns a KeyboardEvent-like input into an accelerator string, used by the shortcut recorder. */
export function acceleratorFromInput(input: KeyInput, platform: string): string | null {
  const key = input.key;
  if (['Control', 'Shift', 'Alt', 'Meta'].includes(key)) return null;
  const parts: string[] = [];
  const isMac = platform === 'darwin';
  if (input.control && input.meta) {
    parts.push('Ctrl', 'Cmd');
  } else if (isMac ? input.meta : input.control) {
    parts.push('CmdOrCtrl');
  } else if (input.control) {
    parts.push('Ctrl');
  } else if (input.meta) {
    parts.push('Cmd');
  }
  if (input.alt) parts.push('Alt');
  if (input.shift) parts.push('Shift');
  let name = key;
  if (input.code?.startsWith('Key')) name = input.code.slice(3);
  else if (input.code?.startsWith('Digit')) name = input.code.slice(5);
  else if (key === ' ') name = 'Space';
  else if (key.startsWith('Arrow')) name = key.slice(5);
  else if (key.length === 1) name = key.toUpperCase();
  parts.push(name);
  return parts.join('+');
}

export function formatAccelerator(accelerator: string | null, platform: string): string {
  if (!accelerator) return '';
  const isMac = platform === 'darwin';
  return accelerator
    .split(/\+(?!$)/)
    .map((part) => {
      const p = part.toLowerCase();
      if (p === 'cmdorctrl' || p === 'commandorcontrol') return isMac ? '⌘' : 'Ctrl';
      if (p === 'cmd' || p === 'command') return isMac ? '⌘' : 'Win';
      if (p === 'ctrl' || p === 'control') return isMac ? '⌃' : 'Ctrl';
      if (p === 'alt' || p === 'option') return isMac ? '⌥' : 'Alt';
      if (p === 'shift') return isMac ? '⇧' : 'Shift';
      return part.length === 1 ? part.toUpperCase() : part;
    })
    .join(isMac ? '' : '+');
}
