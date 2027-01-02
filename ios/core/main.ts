/**
 * Aether on iOS: the same controller as on the desktop (src/main/controller.ts), started in
 * JavaScriptCore. What src/main/index.ts does for the desktop app, this does for the phone.
 */
import { timerFired } from './polyfills';
import { host, receive } from './host';
import { app, session } from 'electron';
import { AetherController } from '../../src/main/controller';
import { CrashLog } from '../../src/main/crash-log';
import { COMMAND_IDS, type CommandId } from '@shared/commands';
import { isAllowedTabUrl } from '@shared/url';
import { menuPicked } from './electron/system';

const crashLog = new CrashLog(app.getPath('userData'));
let controller: AetherController | null = null;

/** Calls from the phone interface (ios/ui), which has no desktop counterpart. */
const fromInterface: Record<string, (args: Record<string, unknown>) => void> = {
  'menu.pick': ({ id }) => menuPicked(Number(id)),
  'desktopSite': ({ tabId, on }) => {
    const contents = controller?.tabs.webContentsOf(String(tabId));
    if (contents) host.post('view.desktopSite', { id: contents.id, on: on === true });
  },
};

function start(): void {
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  controller = new AetherController();
  controller.start();
}

host.on<{ name: string; args: Record<string, unknown> }>('interface', ({ name, args }) => fromInterface[name]?.(args));

/** A link or a file another app gave to Aether. */
host.on<{ url: string }>('app.open', ({ url }) => {
  if (!controller || !isAllowedTabUrl(url) || url.startsWith('aether:')) return;
  controller.tabs.create({ url });
});

/** A command from a keyboard, a Shortcut or the system. */
host.on<{ id: string }>('app.command', ({ id }) => {
  if (COMMAND_IDS.includes(id as CommandId)) controller?.runCommand(id as CommandId);
});

/** iOS may end an app that is not in front at any moment, so everything is saved on the way out. */
host.on<{ active: boolean }>('app.active', ({ active }) => {
  if (active || !controller) return;
  controller.saveSession();
  controller.shield.flush();
});

/** iOS is short of memory: pages out of sight go to sleep now instead of being ended. */
host.on('app.memory', () => void controller?.performance.sleepInactive());

Object.assign(globalThis, {
  aetherHost: {
    receive,
    timer: timerFired,
    failed: (kind: string, text: string) => crashLog.write(kind, text),
  },
});

start();
host.post('core.ready');
