/**
 * Aether Browser main process entry point.
 */
import { app, BrowserWindow, session } from 'electron';
import { registerPrivilegedSchemes } from './protocol';
import { AetherController } from './controller';
import { AppDatabase } from './db/database';
import { join } from 'node:path';
import { CrashLog } from './crash-log';
import { portableInfo, setPortableInfo } from './portable';

// Must run before the app is ready.
registerPrivilegedSchemes();
app.setName('Aether Browser');
if (process.platform === 'win32') app.setAppUserModelId('app.aether.browser');

// Portable Edition: the profile lives next to the .exe. This must come before the single-instance
// lock and the database, which both use the profile folder.
const portable = portableInfo(process.env, process.platform, app.isPackaged);
setPortableInfo(portable);
if (portable.dataDir) app.setPath('userData', portable.dataDir);

// The lock comes first: a second instance must exit before it opens (and migrates) the database
// that the running instance is using.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // Hardware acceleration is a start-up switch in Chromium, so the setting applies after a restart.
  try {
    const db = new AppDatabase(join(app.getPath('userData'), 'aether.db'));
    const settings = db.getJson<{ performance?: { hardwareAcceleration?: boolean } }>('settings');
    db.close();
    if (settings?.performance?.hardwareAcceleration === false) app.disableHardwareAcceleration();
  } catch {
    /* first run or unreadable settings: keep the default */
  }

  let controller: AetherController | null = null;

  // Crashes are written to crash.log in the profile folder (see TROUBLESHOOTING.md). A main-process
  // error is logged and the browser keeps running, as Electron does by default.
  const crashLog = new CrashLog(app.getPath('userData'));
  process.on('uncaughtException', (error) => crashLog.write('main-error', error.stack ?? String(error)));
  process.on('unhandledRejection', (reason) => crashLog.write('main-rejection', reason instanceof Error ? (reason.stack ?? reason.message) : String(reason)));
  app.on('child-process-gone', (_event, details) => {
    if (details.reason !== 'clean-exit') crashLog.write('process-gone', `${details.type} ${details.reason} exit=${details.exitCode}${details.name ? ` ${details.name}` : ''}`);
  });
  app.on('render-process-gone', (_event, contents, details) => {
    if (details.reason !== 'clean-exit') crashLog.write('renderer-gone', `${contents.getType()} ${details.reason} exit=${details.exitCode} ${contents.getURL()}`);
  });

  app.on('second-instance', (_event, argv) => {
    const win = controller?.window;
    if (win) {
      // It may be put away while Aether keeps running for the screen assistant.
      if (!win.isVisible()) win.show();
      if (win.isMinimized()) win.restore();
      win.focus();
    }
    const url = argv.find((a) => /^https?:\/\//.test(a));
    if (url && controller) controller.tabs.create({ url });
  });

  // Defence in depth for every WebContents the app ever creates.
  app.on('web-contents-created', (_event, contents) => {
    contents.on('will-attach-webview', (event) => event.preventDefault());
    if (contents.getType() === 'window') {
      // Popup windows opened by sites: keep them inside the web and away from aether://.
      contents.on('will-navigate', (event, url) => {
        if (!/^(https?|about|blob|data):/.test(url) && BrowserWindow.fromWebContents(contents) !== controller?.window) event.preventDefault();
      });
    }
  });

  void app.whenReady().then(() => {
    // The default session only hosts the browser UI: deny every permission request there.
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    controller = new AetherController();
    controller.start();
    // A web address given on the command line ("Open with", a shortcut) opens in a new tab.
    const url = process.argv.slice(1).find((a) => /^https?:\/\//.test(a));
    if (url) controller.tabs.create({ url });
  });

  let cleaned = false;
  app.on('before-quit', (event) => {
    if (!controller || cleaned) return;
    event.preventDefault();
    const current = controller;
    void current.confirmCloseUnsaved().then((ok) => {
      if (!ok) return;
      if (!current.confirmQuitWithDownloads()) {
        current.resetCloseChecks();
        return;
      }
      void current.beforeQuit().finally(() => {
        cleaned = true;
        app.quit();
      });
    });
  });

  // Close the database last, after every window has saved its state.
  app.on('will-quit', () => {
    controller?.dispose();
  });

  app.on('window-all-closed', () => {
    app.quit();
  });

  app.on('activate', () => {
    controller?.window?.show();
  });
}
