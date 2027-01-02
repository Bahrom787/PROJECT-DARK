/** The rest of Electron's main-process modules, each over what iOS has for it. */
import { EventEmitter } from '../events';
import { Buffer } from '../buffer';
import { host } from '../host';
import type { MenuEntry } from '../menu-entry';
import { VERSION } from '../version';
import { NativeImage, captured, nativeImage } from './image';
import type { BrowserWindow } from './window';
import { PreventableEvent, webContents, type WebContents } from './web-contents';

// ---------------- app ----------------

const PATHS: Record<string, string> = { userData: '/data', downloads: '/documents/Downloads', pictures: '/documents', documents: '/documents', temp: '/tmp' };

class App extends EventEmitter {
  readonly isPackaged = true;
  readonly name = 'Aether Browser';
  readonly dock = undefined;
  getName(): string {
    return this.name;
  }
  getVersion(): string {
    return VERSION;
  }
  getPath(name: string): string {
    return PATHS[name] ?? '/data';
  }
  getPreferredSystemLanguages(): string[] {
    return (this.languages ??= host.sync<string[]>('system.languages'));
  }
  private languages: string[] | null = null;
  /** iOS reports this app's own process; the pages' processes belong to the system. */
  getAppMetrics(): { pid: number; type: string; cpu: { percentCPUUsage: number }; memory: { workingSetSize: number } }[] {
    const { cpuPercent, memoryKb } = host.sync<{ cpuPercent: number; memoryKb: number }>('system.usage');
    return [{ pid: process.pid, type: 'Browser', cpu: { percentCPUUsage: cpuPercent }, memory: { workingSetSize: memoryKb } }];
  }
  /** Every iPhone draws with its graphics chip. */
  getGPUFeatureStatus(): { webgl: string } {
    return { webgl: 'enabled' };
  }
  getGPUInfo(): Promise<unknown> {
    return Promise.resolve(null);
  }
  /** An app does not end itself on iOS: the state is saved and the user leaves by the home screen. */
  quit(): void {
    host.post('app.quit');
  }
  relaunch(): void {}
}
export const app = new App();

// ---------------- messages between pages and the browser ----------------

type Invoked = (event: { sender: WebContents; senderFrame: { url: string } | null }, ...args: unknown[]) => unknown;
const handlers = new Map<string, Invoked>();
let watched = false;
export const ipcMain = {
  handle: (channel: string, handler: Invoked): void => void handlers.set(channel, handler),
};
/** What a page asked for, with the address WebKit says the asking frame has. */
host.on<{ view: number; call: string; channel: string; args: string; url: string; mainFrame: boolean }>('ipc', ({ view, call, channel, args, url, mainFrame }) => {
  const sender = webContents.fromId(view);
  const reply = (answer: { result: string } | { error: string }) => host.post('ipc.reply', { view, call, ...answer });
  const handler = handlers.get(channel);
  // Dev Studio reads a page's console; pages get the script for it only from then on.
  if (channel.startsWith('aether:dev:') && !watched) {
    watched = true;
    host.post('console.watch');
  }
  if (!sender || !handler) return reply({ error: `No handler registered for '${channel}'` });
  // The interface is one page; anything else in its view has no business here.
  if (sender.getType() === 'window' && !url.startsWith('aether://')) return reply({ error: 'Not a page of Aether' });
  sender.mainFrame.url = mainFrame ? url : sender.mainFrame.url;
  void (async () => {
    try {
      const result = await handler({ sender, senderFrame: mainFrame ? sender.mainFrame : { url } }, ...(JSON.parse(args) as unknown[]));
      reply({ result: JSON.stringify(result) ?? 'null' });
    } catch (error) {
      reply({ error: `Error invoking remote method '${channel}': ${error instanceof Error ? `${error.name}: ${error.message}` : String(error)}` });
    }
  })();
});

// ---------------- menus ----------------

export interface MenuItemOptions {
  label?: string;
  type?: string;
  role?: string;
  enabled?: boolean;
  visible?: boolean;
  checked?: boolean;
  click?: () => void;
  submenu?: MenuItemOptions[];
}
/** The menu on screen: one at a time, so a choice in an old one does nothing. */
let clicks = new Map<number, () => void>();
let nextItem = 1;
/** Set while a page's menu is made for iOS, which shows it at the link that was pressed. */
let taken: ((items: MenuEntry[]) => void) | null = null;
/** What iOS does with a selection. The rest of Electron's roles is about desktop windows. */
const ROLES = new Set(['undo', 'redo', 'cut', 'copy', 'paste', 'pasteAndMatchStyle', 'selectAll']);

export class Menu {
  constructor(readonly template: MenuItemOptions[]) {}
  static buildFromTemplate(template: MenuItemOptions[]): Menu {
    return new Menu(template);
  }
  static setApplicationMenu(): void {}
  entries(): MenuEntry[] {
    clicks = new Map();
    const convert = (items: MenuItemOptions[]): MenuEntry[] =>
      items
        .filter((i) => i.visible !== false && (!i.role || ROLES.has(i.role)))
        .map((i) => {
          const id = nextItem++;
          const { role } = i;
          if (role) clicks.set(id, () => host.post('view.edit', { role }));
          else if (i.click) clicks.set(id, i.click);
          return { id, label: i.label ?? '', type: i.type ?? (i.submenu ? 'submenu' : 'normal'), role: i.role ?? null, enabled: i.enabled !== false, checked: i.checked === true, items: i.submenu ? convert(i.submenu) : null };
        });
    return convert(this.template);
  }
  popup(): void {
    const items = this.entries();
    if (taken) taken(items);
    else host.post('ui.tell', { type: 'menu', items });
  }
}
export function menuPicked(id: number): void {
  clicks.get(id)?.();
}

/**
 * A page was pressed for long, or its selection's menu was asked for. With a `request` iOS shows
 * the menu where the finger is; without one it opens as a sheet of the interface.
 */
host.on<{ id: number; request?: number; params: Partial<Electron.ContextMenuParams> }>('view.menu', ({ id, request, params }) => {
  let items: MenuEntry[] | null = null;
  if (request !== undefined) taken = (made) => (items = made);
  try {
    const none = { canUndo: false, canRedo: false, canCut: false, canCopy: false, canPaste: false };
    webContents.fromId(id)?.emit('context-menu', new PreventableEvent(), { x: 0, y: 0, linkURL: '', linkText: '', mediaType: 'none', srcURL: '', selectionText: '', pageURL: '', isEditable: false, misspelledWord: '', dictionarySuggestions: [], editFlags: none, ...params });
  } finally {
    taken = null;
  }
  if (request !== undefined) host.post('view.menuItems', { request, items });
});

// ---------------- questions and files ----------------

interface MessageBox {
  message: string;
  detail?: string;
  buttons?: string[];
  cancelId?: number;
}
interface OpenOptions {
  title?: string;
  properties?: string[];
  filters?: { name: string; extensions: string[] }[];
}
interface SaveOptions {
  defaultPath?: string;
}
/** Every dialog may be given the window it belongs to first. */
const options = <T>(a: unknown, b?: T): T => (b ?? a) as T;
const box = (o: MessageBox) => ({ message: o.message, detail: o.detail ?? '', buttons: o.buttons ?? ['OK'], cancelId: o.cancelId ?? 0 });

export const dialog = {
  /** Stops the logic until the user answers, as on the desktop; the screen goes on. */
  showMessageBoxSync: (a: BrowserWindow | MessageBox, b?: MessageBox): number => host.sync<number>('dialog.ask', box(options(a, b))),
  showMessageBox: async (a: BrowserWindow | MessageBox, b?: MessageBox): Promise<{ response: number }> => ({ response: await host.request<number>('dialog.ask', box(options(a, b))) }),
  async showOpenDialog(a: BrowserWindow | OpenOptions, b?: OpenOptions): Promise<{ canceled: boolean; filePaths: string[] }> {
    const o = options(a, b);
    const filePaths = await host.request<string[]>('dialog.open', { folder: o.properties?.includes('openDirectory') ?? false, extensions: (o.filters ?? []).flatMap((f) => f.extensions) });
    return { canceled: filePaths.length === 0, filePaths };
  },
  /** iOS asks where to put a file when it is there: writing to this path shows the system's sheet. */
  showSaveDialog(a: BrowserWindow | SaveOptions, b?: SaveOptions): Promise<{ canceled: boolean; filePath: string }> {
    const name = (options(a, b).defaultPath ?? 'aether').split('/').pop() ?? 'aether';
    return Promise.resolve({ canceled: false, filePath: `/export/${name}` });
  },
};

export const shell = {
  openExternal: async (url: string): Promise<void> => void (await host.request('system.openUrl', { url })),
  /** A file opens in the system's viewer; a folder in the Files app. */
  openPath: async (path: string): Promise<string> => {
    await host.request('system.openPath', { path });
    return '';
  },
  showItemInFolder: (path: string): void => host.post('system.showInFiles', { path }),
};

export const clipboard = { writeText: (text: string): void => host.post('system.copy', { text }) };

// ---------------- the device ----------------

class Theme extends EventEmitter {
  private dark: boolean | null = null;
  get shouldUseDarkColors(): boolean {
    return (this.dark ??= host.sync<boolean>('system.dark'));
  }
  changed(dark: boolean): void {
    if (this.dark === dark) return;
    this.dark = dark;
    this.emit('updated');
  }
}
export const nativeTheme = new Theme();
host.on<{ dark: boolean }>('system.dark', ({ dark }) => nativeTheme.changed(dark));

class Power extends EventEmitter {
  private battery: boolean | null = null;
  isOnBatteryPower(): boolean {
    return (this.battery ??= host.sync<boolean>('system.onBattery'));
  }
  changed(onBattery: boolean): void {
    if (this.battery === onBattery) return;
    this.battery = onBattery;
    this.emit(onBattery ? 'on-battery' : 'on-ac');
  }
}
export const powerMonitor = new Power();
host.on<{ onBattery: boolean }>('system.onBattery', ({ onBattery }) => powerMonitor.changed(onBattery));

/** Encrypted with a key in the Keychain that never leaves this iPhone. */
export const safeStorage = {
  isEncryptionAvailable: (): boolean => host.sync<boolean>('keychain.available'),
  encryptString: (text: string): Buffer => Buffer.from(host.sync<string>('keychain.seal', { text }), 'base64'),
  decryptString: (bytes: Uint8Array): string => host.sync<string>('keychain.open', { data: host.toBase64(bytes) }),
};

export class Notification extends EventEmitter {
  private static next = 1;
  private static readonly shown = new Map<number, Notification>();
  constructor(private readonly text: { title: string; body: string }) {
    super();
  }
  static isSupported(): boolean {
    return true;
  }
  show(): void {
    const id = Notification.next++;
    Notification.shown.set(id, this);
    host.post('system.notify', { id, title: this.text.title, body: this.text.body });
  }
  static clicked(id: number): void {
    Notification.shown.get(id)?.emit('click');
  }
}
host.on<{ id: number }>('notification.click', ({ id }) => Notification.clicked(id));

// ---------------- what iOS does not have ----------------

/** No app gets keys while another one is in front. Shortcuts and the share sheet do that job. */
export const globalShortcut = { register: (): boolean => false, unregister: (): void => {} };
export const systemPreferences = { getMediaAccessStatus: (): string => 'granted' };
export class Tray {
  constructor() {
    throw new Error('iOS has no notification area');
  }
}
export const utilityProcess = {};
export const protocol = { registerSchemesAsPrivileged: (): void => {} };

/**
 * iOS gives no app a picture of another one. The picture for the screen assistant is the one the
 * user shared with Aether, picked from Photos, took with the camera, or the page in Aether.
 */
export const desktopCapturer = {
  async getSources(): Promise<{ id: string; display_id: string; thumbnail: NativeImage }[]> {
    const picture = await host.request<{ data?: string; capture?: number; width?: number; height?: number } | null>('picture.take');
    const image = !picture ? new NativeImage(null, { width: 0, height: 0 }) : picture.data ? nativeImage.createFromBuffer(Buffer.from(picture.data, 'base64')) : captured(picture as { capture: number; width: number; height: number });
    return [{ id: 'screen:1:0', display_id: '1', thumbnail: image }];
  },
};

export { PreventableEvent };
