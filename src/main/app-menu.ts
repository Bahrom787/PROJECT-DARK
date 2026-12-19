/**
 * Application menu. On macOS a menu is required for standard editing shortcuts (Cmd+C, Cmd+V...)
 * to reach web pages. Browser shortcuts are not registered here: they are matched in the main
 * process from before-input-event so the user can rebind them (see shortcuts in ./controller).
 * On Windows and Linux the frameless window has no menu bar; the "⋯" button opens this menu.
 */
import { app, Menu, type MenuItemConstructorOptions } from 'electron';
import type { CommandId } from '@shared/commands';
import type { Translator } from '@shared/i18n';

/**
 * Built in the interface language of the moment; the controller builds it again when the
 * language changes. Items with a role get an explicit label, because Electron's own role
 * labels are English.
 */
export function buildAppMenu(run: (id: CommandId) => void, { t }: Pick<Translator, 't'>): Menu {
  const isMac = process.platform === 'darwin';
  const name = app.name;
  const template: MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' as const, label: t('About {name}', { name }) },
              { type: 'separator' as const },
              { label: t('Settings…'), click: () => run('settings.open') },
              { type: 'separator' as const },
              { role: 'services' as const, label: t('Services') },
              { type: 'separator' as const },
              { role: 'hide' as const, label: t('Hide {name}', { name }) },
              { role: 'hideOthers' as const, label: t('Hide Others') },
              { role: 'unhide' as const, label: t('Show All') },
              { type: 'separator' as const },
              { role: 'quit' as const, label: t('Quit {name}', { name }) },
            ],
          },
        ]
      : []),
    {
      label: t('File'),
      submenu: [
        { label: t('New Tab'), click: () => run('tab.new') },
        { label: t('Reopen Closed Tab'), click: () => run('tab.reopen') },
        { label: t('Close Tab'), click: () => run('tab.close') },
        { type: 'separator' },
        { label: t('Save Page As…'), click: () => run('page.save') },
        { label: t('Print…'), click: () => run('page.print') },
        ...(isMac ? [] : [{ type: 'separator' as const }, { label: t('Settings'), click: () => run('settings.open') }, { role: 'quit' as const, label: process.platform === 'win32' ? t('Exit') : t('Quit') }]),
      ],
    },
    {
      label: t('Edit'),
      submenu: [
        { role: 'undo', label: t('Undo') },
        { role: 'redo', label: t('Redo') },
        { type: 'separator' },
        { role: 'cut', label: t('Cut') },
        { role: 'copy', label: t('Copy') },
        { role: 'paste', label: t('Paste') },
        { role: 'pasteAndMatchStyle', label: t('Paste and Match Style') },
        { role: 'selectAll', label: t('Select All') },
        { type: 'separator' },
        { label: t('Find in Page…'), click: () => run('find.open') },
      ],
    },
    {
      label: t('View'),
      submenu: [
        { label: t('Command Palette'), click: () => run('palette.open') },
        { label: t('Toggle Sidebar'), click: () => run('sidebar.toggle') },
        { label: t('Toggle Bookmarks Bar'), click: () => run('bookmarksBar.toggle') },
        { label: t('Split View'), click: () => run('split.toggle') },
        { type: 'separator' },
        { label: t('Standard Mode'), click: () => run('mode.standard') },
        { label: t('Compact Mode'), click: () => run('mode.compact') },
        { label: t('Immersive Mode'), click: () => run('mode.immersive') },
        { label: t('Pure Mode'), click: () => run('mode.pure') },
        { label: t('Custom Mode'), click: () => run('mode.custom') },
        { label: t('Toggle Full Screen'), click: () => run('fullscreen.window') },
        { type: 'separator' },
        { label: t('Zoom In'), click: () => run('zoom.in') },
        { label: t('Zoom Out'), click: () => run('zoom.out') },
        { label: t('Actual Size'), click: () => run('zoom.reset') },
        { type: 'separator' },
        { label: 'Aether Studio', click: () => run('studio.open') },
        { label: t('AI Chat'), click: () => run('ai.open') },
        { label: t('Math Tutor'), click: () => run('math.open') },
        { label: t('AI Studio (code)'), click: () => run('code.open') },
      ],
    },
    {
      label: t('Go'),
      submenu: [
        { label: t('Back'), click: () => run('nav.back') },
        { label: t('Forward'), click: () => run('nav.forward') },
        { label: t('Reload'), click: () => run('nav.reload') },
        { label: t('Home'), click: () => run('nav.home') },
        { type: 'separator' },
        { label: t('History'), click: () => run('history.open') },
        { label: t('Bookmarks'), click: () => run('bookmarks.open') },
        { label: t('Downloads'), click: () => run('downloads.open') },
      ],
    },
    {
      label: t('Tools'),
      submenu: [
        { label: t('AI Assistant'), click: () => run('ai.toggle') },
        { label: t('Dev Studio'), click: () => run('devmode.toggle') },
        { label: t('Media Center'), click: () => run('media.panel') },
        { label: t('Developer Tools'), click: () => run('devtools.toggle') },
        { label: t('Take Screenshot'), click: () => run('page.screenshot') },
      ],
    },
    {
      role: 'windowMenu',
      label: t('Window'),
      submenu: isMac
        ? [
            { role: 'minimize', label: t('Minimize') },
            { role: 'zoom', label: t('Zoom') },
            { type: 'separator' },
            { role: 'front', label: t('Bring All to Front') },
          ]
        : [
            { role: 'minimize', label: t('Minimize') },
            { role: 'close', label: t('Close') },
          ],
    },
  ];
  return Menu.buildFromTemplate(template);
}
