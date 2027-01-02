/**
 * What `import ... from 'electron'` gives Aether's logic on iOS. Only what the logic uses is
 * here (ios/vite.core.config.ts puts this file in Electron's place; tests/unit/ios-core.test.ts
 * runs the real controller on it).
 */
import './electron/downloads';

export { nativeImage, NativeImage } from './electron/image';
export { net } from './electron/net';
export { session, Session } from './electron/session';
export { webContents, WebContents, WebContentsView } from './electron/web-contents';
export { BrowserWindow } from './electron/window';
export { screen } from './electron/screen';
export { app, clipboard, desktopCapturer, dialog, globalShortcut, ipcMain, Menu, nativeTheme, Notification, powerMonitor, protocol, safeStorage, shell, systemPreferences, Tray, utilityProcess } from './electron/system';
