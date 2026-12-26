# Architecture

Aether has three kinds of code, each in its own process type, plus shared code used by all.

```
src/
  main/        Electron main process: windows, tabs, sessions, storage, IPC, AI, updates
  preload/     Small preloads for the browser UI and the internal pages (typed bridges)
  renderer/
    ui/        The browser chrome (tabs, address bar, sidebars, palette), React
    internal/  aether:// pages (new tab, settings, studio, history, bookmarks…), React
    common/    Shared React pieces, theme engine, store, glass and shader effects
  shared/      Pure TypeScript used everywhere: types, settings schema, themes, commands,
               URL rules, fuzzy search, fullscreen presets, dashboard grid, IPC contract
```

## Windows and tabs

- One `BrowserWindow` per window shows the UI (`renderer/index.html`).
- Each tab is a `WebContentsView` added to the window's content view. The UI does not draw web
  pages; it measures where they belong and sends `views:layout` with a rectangle per visible
  tab. The main process applies `setBounds` and `setVisible` (`TabManager.applyLayout`).
- Split view sends several rectangles at once. Panels and dialogs that must sit above the page
  (palette, menus) ask the main process for a screenshot of the visible tabs, show it, and hide
  the real views until they close, because native views always draw above HTML.
- The extensions panel is the exception: it stays live over the page. It is a native view of
  its own (`aether://extpanel`, `main/managers/extension-panel.ts`). The UI places an invisible
  anchor in the page area and sends its rectangle with `ext:panel`; the main process puts the
  panel there and raises it above the tabs after each layout. An extension's popup or options
  page is a second native view inside the panel, placed with `ext:pageBounds`. Electron does
  not show extension action popups by itself, so this is where they appear.
- `BrowserModel` (`main/model.ts`) is the single source of truth for tabs, groups, workspaces,
  profiles and splits. Every change produces a `BrowserSnapshot` that is broadcast to the UI
  and the internal pages, and persisted for session restore.

## Profiles and sessions

`SessionManager` creates one persistent session per profile (`persist:profile-<id>`) and
installs permission handling, downloads, certificate recording, the `aether://` protocol and
the user agent on each. Workspaces point to a profile; tabs live in their workspace.

## Storage

`AppDatabase` wraps `node:sqlite` (built into Electron 45's Node 24) with WAL mode and
migrations. It holds history, bookmarks, permissions, downloads and the settings. Settings are
stored as JSON and read with a lenient zod parse, so a damaged value falls back to its default
instead of crashing the app.

## Commands and shortcuts

`shared/commands.ts` lists every command with a default accelerator. Shortcuts are matched in
the main process in `before-input-event`, so they work while a web page has focus and a page
cannot intercept them. Main-process commands run there; UI commands are forwarded as a
`command` event. The palette, menus and context menus call the same command ids.

## Interface modes

`FullscreenManager` keeps three separate states: the window's full screen, a page's HTML5 full
screen and the interface mode (Standard, Compact, Immersive, Pure, Custom). Auto-hide modes
watch the cursor near the screen edges from the main process, because the page view covers the
UI. Esc twice and the exit shortcut always restore the interface.

## IPC

`shared/ipc.ts` is the contract: request channels with their argument and return types, and
event channels. `main/ipc.ts` routes requests and checks each sender (see SECURITY.md): the
browser UI gets `UI_CHANNELS`, internal pages `INTERNAL_CHANNELS`, the extensions panel
`PANEL_CHANNELS`, and `PAGE_ONLY_CHANNELS` narrows sensitive channels to the one internal page
that needs them (for example backups to Settings, chats to `aether://ai`). Web pages and
extension pages get nothing. The preloads expose only the allowed channels for that kind of
page. Handlers in `main/controller.ts` validate every argument (`str`, `num`, `bool`, `oneOf`),
and `main/settings-guard.ts` stops pages from writing settings only the browser itself should
change, such as the extension list or the downloads folder.

## AI

`AiManager` builds requests for each provider (`ai/providers.ts`), streams server-sent events
back to the UI, and keeps keys encrypted with `safeStorage`. Requests go from the main process,
so keys never reach a renderer. Each stored key records the server origin it was saved for
(`ai/key-binding.ts`) and is only sent there. Requests to the same server are queued, one at a
time; connection status is checked on a back-off schedule and shown only after a real answer.
Errors are turned into one message per cause (`ai/errors.ts`).

Page text and attached files go through `shared/ai-context.ts` before they are sent: sensitive
values are replaced with placeholders, text that looks like instructions to the model is
reported to the user, and the whole is wrapped as untrusted data. The model gets no tools; its
answer is rendered as Markdown (`renderer/common/chat/Markdown.tsx`): raw HTML is shown as
text, images are not loaded, and only http(s) links open, after a click.

Saved chats live in the profile's database (`ai/chat-store.ts`); assistant modes are in
`shared/ai-modes.ts`.

### Aether 2.0 additions

- **Providers** (`ai/providers.ts`): Magnitude adds `/inference/v1` and reads model details
  (context length, input modalities, reasoning efforts) and llama.cpp-style `timings` from
  stream chunks; `ai/errors.ts` maps its error codes (`memory_shortage`, `device_lost`,
  `model_not_installed`). `AiClient` reports prompt and generation speed separately.
- **Modes** (`shared/ai-modes.ts`): `resolveModeRequest` picks a mode's own connection, model and
  values; `ai.modeSettings` stores them.
- **Benchmark** (`shared/ai-benchmark.ts`, `AiManager.runBenchmark`): 12 tasks with checked
  answers; results and the answer history are kept in the database (`ai.benchmarks`, `ai.history`).
- **Math Tutor** (`shared/math/engine.ts`, `shared/math/tutor.ts`, `pages/Math.tsx`): the model
  explains; the engine (math.js with `import`, `evaluate`, `parse`, `compile` and similar
  disabled inside expressions) checks. Nothing the model writes is run as code.
- **AI Studio** (`pages/Code.tsx`, `pages/code/*`, `main/code-projects.ts`): Monaco with its
  workers; the preview is `aether://preview`, a document with its own CSP (`sandbox
  allow-scripts`, no network, `frame-ancestors aether://code`) that receives the HTML by
  `postMessage`. Folders are read only after the system dialog and written only inside them.
- **PDF text** (`main/pdf-text.ts`): pdf.js in the main process, text only.

### Aether 2.1 additions

- **Browser modes** (`shared/browser-modes.ts`): `switchBrowserMode` saves the look and
  performance settings of the mode being left in `browserModes.saved` and loads the next one;
  `toggleGaming` goes back to the previous mode. The controller only shows a notice.
- **Memory Manager** (`shared/memory.ts`): `memoryPolicy` and `planSleep` decide which tabs
  sleep by time, by the live-tab limit and when the system is low on memory;
  `PerformanceManager.tick` asks `TabManager.sleep`, which refuses tabs in a call
  (`TabManager.inCall`), playing, downloading or holding typed text.
- **Contours** (`shared/contours.ts`): presets resolve to CSS variables per element; elements
  carry `data-contour` attributes.
- **Clock and widgets** (`shared/clock.ts`, `shared/widget-panel.ts`, `common/Clock.tsx`,
  `ui/components/WidgetPanel.tsx`); **Quick Access** (`shared/quick-access.ts`,
  `ui/components/QuickAccess.tsx`, `quick:open`, http and https addresses only).
- **Shield** (`main/shield/shield-manager.ts`, `shared/shield-rules.ts`): one
  `webRequest.onBeforeRequest` per session; whole-domain rules only; main-frame requests and
  non-internet hosts are never blocked. Counts reach the UI as `shield:counts`.
- **Benchmark Center** (`main/benchmark.ts`, `shared/browser-benchmark.ts`): runs real steps
  through `TabManager` and timing scripts of its own in the window (`executeJavaScript` with
  fixed code, never page text); results in the database (`browser.benchmarks`).
- **Portable** (`main/portable.ts`): reads `PORTABLE_EXECUTABLE_DIR` (set only by the packaged
  Windows portable build) before the single-instance lock and moves `userData` to
  `Aether Data` beside the `.exe`, or keeps AppData when that folder cannot be written.

### Aether 2.2 additions

- **AI HUD** (`main/managers/ai-hud.ts`, `pages/Hud.tsx`, `shared/hud.ts`): a native view of its
  own (`aether://hud`, session of the browser UI) above the tabs, like the extensions panel. It
  is shown with `setVisible` and never focused by Aether unless the user clicked it (the page
  reports `hud:interacted`) or used its shortcut; if Chromium gives it the keyboard otherwise,
  it goes back to the page. Hidden, not closed, so a streaming answer continues. Its sender kind
  is `hud` with `HUD_CHANNELS` and `HUD_EVENTS`; `hud:context` reads the selection or page text
  in an isolated world only when asked; `hud:capture` and `hud:backdrop` use `capturePage` on
  the tab under it.
- **Chat handoff** (`AiManager.follow`, `ai:handoff`, `ai:takeHandoff`): each stream event has a
  `seq`; the main process keeps what a running answer has written so far, so another surface
  takes it over (`useChat.adopt`) and gets the later events instead of the first page.
- **Reasoning effort**: `listedEfforts` and `effortToSend` (`shared/ai.ts`); the client drops an
  effort the model does not list. `parseParamsPatch` keeps only the values a request sets.

### Aether 2.4 additions

- **AI Screen Assistant**: `main/screen/screen-flow.ts` holds the steps (picture, permission,
  looking it over, model check, request, answers) without Electron; every request goes through its `send()`.
  `main/managers/screen-assistant.ts` owns the system-wide shortcut, the window and what the user
  allowed (database keys `screenAi.active` and `screenAi.keepScreenshots`, not settings). Pictures
  are Buffers that are overwritten when they are not needed any more. Text is read by Tesseract in a
  utility process (`main/screen/ocr-process.ts`; its files are in `out/main/ocr`).
  The window is a `BrowserWindow` of its own on `aether://screen`, always on top, shown with
  `showInactive`, a panel on macOS, made for each press and destroyed when it closes. Its sender kind is `screen` with
  `SCREEN_CHANNELS` and `SCREEN_EVENTS`; it receives the state and sends steps: which areas to leave
  out, never a picture, and the address it showed only to be compared. `AiManager.ask` runs its requests outside the chats.
- **Background mode** (`main/managers/background-mode.ts`): with the setting on, closing the browser
  window hides it and a tray icon stays.

## Tabs: typed text and sleeping

`TabManager.unsavedInput` asks the page, in an isolated world, whether a text field or text area
holds text that differs from what the page put there (password fields are never read), or
whether something editable was typed into. Only true or false leaves the page. `sleepBlocker`
lists the reasons a tab stays awake (visible, playing, downloading, DevTools); `sleep` resolves
only when the page really closed. Closing a tab, the window, quitting and removing a workspace
ask first when such text is there (`confirmDiscard`, `AetherController.confirmCloseUnsaved`).

## Workspaces

A `Workspace` may carry its own `aiProviderId`, `aiMode`, `startPage` and `tabLayout`
(`cleanWorkspace` checks them on restore). Internal pages learn their own tab with
`page:ownTab`, so a background tab uses its own workspace's theme and AI choice.

## Sync

`shared/sync.ts` holds the rules (pure functions), `main/sync/crypto.ts` the encryption (scrypt,
AES-256-GCM with the device id as authenticated data) and `main/sync/sync-manager.ts` the
exchange through the folder, with everything outside the folder behind a `SyncHost` interface.
Settings, themes, AI modes, shortcuts and bookmarks reuse the backup format and its checks
(`createBackup`, `parseBackup`, `applySettingsParts`). See [SYNC.md](SYNC.md).

## Translations

`shared/i18n` holds the dictionaries (`ru/`, `uz/`, split by area: common, settings, ui, ai,
pages, studio, main) and the `t`/`tp`/`msg` helpers. The main process (`main/i18n.ts`), the
browser UI and the internal pages all read the language from settings, so a change applies
everywhere at once. `shared/i18n/format.ts` formats dates and numbers, with built-in Uzbek
month names because Chromium has no Uzbek locale data.

## Backups

`shared/backup.ts` builds and parses the backup file (`aether-backup`, version 1): it strips any
field that looks like a secret, limits size and depth, and merges by id so a restore only adds
or updates. The main process keeps the parsed file until the user confirms which parts to
restore, saves the settings as they were (`backup.beforeRestore`) so a restore can be undone,
and adds workspaces and bookmarks without removing existing ones.

## Updates

`UpdateManager` wraps electron-updater with automatic download and install turned off. It only
runs from the About page. A feed must be configured through electron-builder's `publish`
setting before installed builds can find updates.

## Build

electron-vite builds the main process (ESM), the preloads (CommonJS, required for sandboxed
preloads) and two renderer entries. electron-builder packages the result (`electron-builder.yml`)
and sets the Electron fuses; `scripts/check-fuses.mjs` reads them back from the built apps. See
[PLATFORMS.md](PLATFORMS.md).
