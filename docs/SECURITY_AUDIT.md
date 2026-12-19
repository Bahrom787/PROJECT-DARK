# Security audit

Date: 2026-12-17
Code audited: branch `feature/global-update`, starting at commit `30642ba` (Electron 45.7.0,
React 19, TypeScript, electron-vite, zod 4).

## Scope

Main process, browser UI renderer, internal pages, preload scripts, IPC, sessions and
profiles, `WebContentsView` tabs, extension management and the extensions panel, the
`aether://` protocol, file access, permissions, downloads, the AI API client and key storage,
HTML rendering (AI answers in Markdown, reader mode, internal pages, error page, JSON viewer,
Dev Studio), backups (`src/shared/backup.ts`), translations, and app updates. The model this
was checked against is [SECURITY.md](SECURITY.md).

## Method

- Read every main-process handler registered with `router.handle` in `src/main/controller.ts`
  and checked its sender class (`src/main/ipc.ts`), its channel lists (`src/shared/ipc.ts`:
  `UI_CHANNELS`, `INTERNAL_CHANNELS`, `PANEL_CHANNELS`, `PAGE_ONLY_CHANNELS`) and its argument
  validation.
- Built a map of which internal page calls which channel by following each page's imports
  (`src/renderer/internal/pages/*`, `src/renderer/common/*`) and compared it with what the main
  process allows.
- Searched the renderer for `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`,
  `insertAdjacentHTML`, `document.write` and `eval`, and read every component that renders
  page-derived or model-derived content.
- Read the `webPreferences` of every `BrowserWindow`/`WebContentsView`, every navigation,
  redirect and window-open handler, the protocol handler, the permission handlers, the download
  handler and the extension loader.
- Wrote a failing unit or end-to-end test for each finding before fixing it where practical,
  then kept it as a regression test.
- Ran `npm audit` and `npm audit --omit=dev`.

## Checklist

| Item | Result | Files checked |
| --- | --- | --- |
| Sandbox on every renderer | Verified: tabs, popups, UI window, extensions panel and extension pages all use `sandbox: true` | `managers/tab-manager.ts`, `managers/window-manager.ts`, `managers/extension-panel.ts` |
| `contextIsolation` / `nodeIntegration` / `webSecurity` | Verified on, off, on everywhere; e2e "web content runs sandboxed, without Node.js" checks `require`/`process` are absent. ESLint now also refuses `nodeIntegrationInSubFrames`, `nodeIntegrationInWorker`, `webviewTag`, `experimentalFeatures` set to `true` | same, `eslint.config.js` |
| CSP of the UI | Verified for production builds (meta tag injected by the `aether-csp` Vite plugin). Limitation: the development build has no CSP | `electron.vite.config.ts` |
| CSP of internal pages | Verified: `default-src 'none'`, `script-src 'self'`, `frame-ancestors 'none'`, `object-src 'none'`, `form-action 'none'`. `img-src` allows `https:`/`http:` for reader-mode images (see limitations) | `main/protocol.ts` |
| XSS: `dangerouslySetInnerHTML` / `innerHTML` | Verified: none in `src/` | whole renderer |
| XSS: Markdown answers | Verified: no raw HTML, links only `http(s)` and opened through `tab:create`, images replaced by placeholders, KaTeX with `trust: false` | `renderer/common/chat/Markdown.tsx` |
| XSS: reader mode | Verified: extracted article is rebuilt from an allow-list of nodes and attributes, `href`/`src` only `http(s)` | `shared/reader.ts`, `main/reader-extract.ts`, `pages/Reader.tsx` |
| XSS: JSON viewer, error page | Verified: render text only. **Fixed** (F4): they still received the bridge and broadcast events | `pages/JsonViewer.tsx`, `pages/ErrorPage.tsx`, `preload/internal.ts`, `main/broadcaster.ts` |
| XSS: Dev Studio | Verified: CSS/JS insertion and page tools are UI-only channels and run in isolated world 1001 | `main/page-tools.ts`, `shared/ipc.ts` |
| IPC sender checks | Verified: main frame only; UI only from the UI window; internal only from a top-level served `aether://` page in a tab; panel only from its own view | `main/ipc.ts`, `tests/unit/security.test.ts` |
| IPC channel allow-lists | **Fixed** (F7): many internal channels (history, cookies, permissions, profiles, downloads, updates, file import/export) were open to every internal page; now limited to the pages that use them | `shared/ipc.ts` |
| IPC input validation | Verified for every handler (`str`, `num`, `oneOf`, `strArray`, zod). **Fixed** (F6): settings writes could set the extension list and download folder | `main/controller.ts`, `main/settings-guard.ts` |
| Navigation allow-list, `will-navigate`, `will-redirect` | Verified: web → `aether://` blocked on navigation and redirect; tabs only open allowed schemes | `managers/tab-manager.ts`, `shared/url.ts` |
| `window.open` | Verified: `aether://` and disallowed schemes denied; popups are sandboxed windows without a preload. A probe from an `http` page (`window.open` and `target=_blank` links to `file:///etc/hostname`, `view-source:`, `chrome://gpu`, and a `file:` popup with features) opened nothing, while a same-site `http` link opened a tab | `managers/tab-manager.ts`, `main/index.ts` |
| `<webview>` | Verified: refused in `will-attach-webview` for every `WebContents` | `main/index.ts` |
| External links / `shell.openExternal` | Aether's own call only passes `http(s)`/`mailto`. **Fixed** (F2): pages could ask to hand dangerous schemes to the OS, and "Remember" never applied | `main/controller.ts`, `managers/permission-manager.ts` |
| `file://` | Verified: Chromium refuses web → `file:` navigation and popups (see probe above); `file:` pages cannot read other files. **Fixed** (F8): the context menu let web pages open `file://`/`aether://` links in a new tab | `main/context-menu.ts`, `shared/url.ts` |
| Site / profile isolation | Verified: `persist:profile-<id>` with a sanitized id; history, bookmarks, permissions and chats are per-profile tables | `managers/session-manager.ts`, `main/db/*` |
| API key storage | Verified: `safeStorage` only, refused when encryption is unavailable, never in settings, exports, backups (`stripSecretFields`) or renderer. **Fixed** (F1): key was not bound to its server | `main/ai/ai-manager.ts`, `main/ai/key-binding.ts`, `shared/backup.ts` |
| Logs | **Fixed** (F5): `AETHER_DEBUG=1` logged every key typed into pages | `main/controller.ts` |
| Camera / microphone / geolocation | Verified: asked per site and profile, insecure `http` origins refused, decisions removable. **Fixed** (F10): `window-management` was granted without asking | `managers/permission-manager.ts`, `managers/permission-store.ts` |
| Protocol handler path traversal | Verified: `safeJoin` refuses `..`, absolute paths and encoded escapes; only served page names are answered | `main/protocol.ts`, `tests/unit/security.test.ts` |
| Downloads: no auto-open, warnings, name conflicts | Verified: nothing opens automatically, risky files need a second confirmation, `uniquePath` never overwrites. **Fixed** (F3): risky-type list incomplete | `managers/download-manager.ts`, `shared/downloads.ts` |
| Extension loading | Verified: only folders picked in a native dialog are added; extension pages only open paths inside their extension (`safeExtensionPath`); `allowFileAccess: false`. **Fixed** (F6): a page could add any folder through settings | `managers/extension-manager.ts`, `main/extension-manifest.ts`, `managers/extension-panel.ts` |
| Certificates | Verified: `setCertificateVerifyProc` always answers `-3` (Chromium decides); no "proceed anyway" | `managers/session-manager.ts` |
| AI client | Verified: `validateBaseUrl` refuses user info, `http` only to loopback/private networks; streamed answers go only to the requesting page | `main/ai/providers.ts`, `main/ai/client.ts` |
| Backups | Verified: secrets stripped on export, settings validated on restore, folder paths left out. F1 was reachable through restore | `shared/backup.ts`, `main/controller.ts` |
| i18n | Verified: translations are plain strings rendered as text; new strings added in ru and uz | `shared/i18n/*` |
| App updates | Verified: only when the user asks; uses `electron-updater` (signature checks are electron-updater's, not re-verified here) | `managers/update-manager.ts`, `electron-builder.yml` |
| Development server override | **Fixed** (F9): `ELECTRON_RENDERER_URL` was honored by packaged builds | `main/paths.ts`, `main/protocol.ts`, `managers/window-manager.ts` |
| Dependencies | See npm audit below | `package.json`, `package-lock.json` |

## Findings

| ID | Severity | Finding | Status | Test |
| --- | --- | --- | --- | --- |
| F1 | Medium | AI keys were stored per connection id, not per server. Restoring a backup whose `aiConnections` reuse an id with another address (or editing the address) sent the saved key to that other server on the next request. Reproduced end to end: the crafted server received `Authorization: Bearer sk-e2e-MOVED-1c0ffee`. | Fixed: keys are stored with the origin they were saved for and only used when the connection still points at it; legacy keys bound on first start | `tests/unit/ai-keys.test.ts`, `tests/e2e/backup.spec.ts` ("a restored connection that points at another server does not get the saved key") |
| F2 | Medium | `openExternal` from pages: any scheme could be offered to the OS after one "Allow", including `ms-msdt`, `search-ms`, `file`, `shell`, `ms-officecmd`, `ms-appinstaller` (known Windows code-execution vectors). "Remember" was saved under `openExternal:<scheme>` but looked up as `openExternal`, so it never applied. | Fixed: dangerous and unknown schemes refused without a prompt; prompt and memory per scheme; prompt text names the scheme | `tests/unit/permissions.test.ts` |
| F3 | Low | The "asks twice before opening" list missed types that run code or mount (`iso`, `img`, `vhd(x)`, `url`, `scf`, `library-ms`, `settingcontent-ms`, `search-ms`, `webloc`, `inetloc`, `fileloc`, `terminal`, `chm`, `hlp`, `msp`, `mst`, `ps1xml`, `wsc`, `ws`, `xll`, `xbap`, `diagcab`, `appinstaller`, `jnlp`, `mht(ml)` and others). | Fixed | `tests/unit/library.test.ts` |
| F4 | Low | The error page and JSON viewer, which display untrusted text, still got `window.aether` from the preload and received broadcast events (all tab URLs and titles, settings, downloads). The main process already refused their calls. | Fixed: no bridge (`bridgeKindFor`) and no events (`receivesEvent`) | `tests/unit/security.test.ts`, `tests/e2e/browser.spec.ts` ("the error page and the JSON viewer get no bridge…"; failed before: `Received: "object"`) |
| F5 | Low | With `AETHER_DEBUG=1`, every key press in every tab (passwords, card numbers, API keys typed into pages) was written to stdout. | Fixed: only the id of a matched shortcut is logged | None automated (the controller cannot be built in a unit test); verified by reading |
| F6 | Low | `settings:update`/`settings:replaceSection` from any internal page could add an extension folder (loaded at next start, bypassing the native folder picker) or point the download folder anywhere (e.g. a startup folder). | Fixed: no renderer writes the extension list; internal pages can only reset the download folder; the UI can still choose one | `tests/unit/settings-guard.test.ts`, `tests/e2e/browser.spec.ts` ("an internal page cannot add an extension folder…"; failed before: all three writes `accepted`) |
| F7 | Low | Least privilege: history, cookies, permissions, profiles, downloads (including `openAnyway`), updates and file import/export channels were open to every internal page. | Fixed: limited to the pages that call them (map built from imports) | `tests/unit/security.test.ts` |
| F8 | Low | The context menu offered "Open link/image/video in new tab" for `file://`, `aether://`, `view-source:` and `chrome://` addresses on web pages, which Chromium itself refuses for clicks. | Fixed: from web pages only `http(s)` | `tests/unit/url.test.ts` |
| F9 | Info | `ELECTRON_RENDERER_URL` was honored in packaged builds, so an environment variable could load any site into the UI window, which has the full UI channel set. | Fixed: ignored when `app.isPackaged` | `tests/unit/security.test.ts` |
| F10 | Low | `window-management` (all screens and their layout, a fingerprinting surface) was granted without asking. | Fixed: asked like other permissions, with its own prompt text | `tests/unit/permissions.test.ts` |

Not a security issue, noticed during the audit: `pages/Extensions.tsx` called `ext:requestPage`,
which was a UI-only channel, so the options button on the Extensions page was always refused.
Fixed after the audit: the Extensions page (and no other internal page) may call it, only for an
extension's options page, and the main process then asks the browser window to show the panel.
Popups still open only from the browser window. Covered in `tests/e2e/extensions.spec.ts`.

## npm audit

`npm audit --omit=dev` printed:

```
found 0 vulnerabilities
```

`npm audit` printed `13 vulnerabilities (12 moderate, 1 high)`. All of them are in the
`electron-builder` packaging tool chain, which runs on the build machine and is not shipped in
the app (the app's runtime dependencies are `electron-updater` and `zod`; React, Markdown and
KaTeX are bundled into the renderer at build time and have no advisories).

| Package (installed) | Severity | Advisory | Shipped? | Non-breaking fix? | Recommendation |
| --- | --- | --- | --- | --- | --- |
| tar 7.5.24 (via app-builder-lib, node-gyp) | High | GHSA-25mm-r35j-6hgm, -mhqm-9wj8-w7r4, -jmj2-9c5q-vw73, -hqgx-p3r3-2cfg, -gvrf-jx37-rjv5, -6wwr-g865-f46r, -4pf9-5fpx-xmr6, -3wwj-8j6r-q339, -98v3-7xjr-fg83, -wpwg-r92p-fjjh, -rgjp-p5j7-w36x, -qv2w-fc3h-pm27, -p96f-8xj2-g85p, -mpg7-vg3p-wc3m, -ffhw-4r4q-5cwv, -7c32-79xj-j3jp, -72fp-85cc-g945, -xm6h-2993-3ch9, -9hmx-4f52-v64x, -9239-v992-p74f, -5qxq-cgm8-6j7r, -343g-5v7x-x325 (symlink escapes, PAX header forgery, DoS) | No, build only | Yes, `npm audit fix` | Apply `npm audit fix` (lock-file only) on a branch and rebuild; only extracts archives the build itself downloads |
| glob 7.2.3 (via @electron/asar, rimraf) | Moderate | GHSA-c6wh-w8c3-cv3g | No | No: npm offers only `--force` to electron-builder 26.0.20, a downgrade from 26.18.1 | Do not force; wait for an electron-builder release with newer `@electron/asar` |
| minimatch 3.1.5 / 9.0.9 | Moderate | GHSA-g3hv-75wg-m249, GHSA-c859-jr93-m5j4 | No | No (same `--force` downgrade) | Same as glob |
| semver 7.7.4 (under app-builder-lib) | Moderate | GHSA-rfgr-cjwv-66j6 (ReDoS) | No (shipped `electron-updater` already resolves to 7.8.6 through the `overrides` entry) | No (same `--force` downgrade) | Same as glob; optionally extend the existing `semver` override |
| @electron/asar, @electron/universal, app-builder-lib, dmg-builder, electron-builder | Moderate | Depend on the glob/minimatch/semver versions above | No | No | Same as glob |
| electron-builder-squirrel-windows, electron-winstaller, rimraf, temp | Moderate | Depend on the glob/rimraf versions above | No | Yes, `npm audit fix` | Include in the same `npm audit fix` |

Electron itself: 45.7.0 is installed, `npm view electron version` reports 45.8.1. A patch
upgrade within the same major is recommended; it was not done here (no package changes in this
audit).

## Test results after the fixes

- `npx tsc -b`: exit 0, no output.
- `npx eslint src tests`: exit 0, no output.
- `npx vitest run`: `Test Files  26 passed (26)`, `Tests  257 passed (257)`.
- `npx electron-vite build`: three bundles, `✓ built in …` each, no errors.
- `xvfb-run -a npx playwright test --reporter=line`: `48 passed (50.8s)`. In an earlier full run
  of the same code, two tests failed: the known flaky "the extensions panel opens over the page
  in immersive mode without leaving it", and "bookmarks import from HTML… lose duplicates",
  which kept `https://react.dev/#learn` instead of `https://react.dev/`. The second passed three
  times in a row alone and in the next full run; `removeDuplicates` keeps the oldest bookmark
  by `createdAt`, and imported bookmarks can share a timestamp, so the order is not stable. Not
  a security issue; not changed.
- Proxy errors for wikipedia, youtube, developer.mozilla.org and gvt1 appeared and are expected
  in this environment.

## Remaining limitations

- **Electron extension support.** Electron implements only part of the Chrome extension APIs.
  Whether content scripts or `webRequest` listeners of a loaded extension can reach `aether://`
  pages was not verified. Loaded extensions run with the user's trust; the folder must be
  picked by the user, but a malicious extension the user loads is not contained beyond what
  Electron provides. How Electron treats symbolic links inside an extension folder was not checked.
- **Electron fuses are not configured** (`electron-builder.yml` has no `electronFuses`).
  Recommended for release builds: `runAsNode: false`, `enableNodeOptionsEnvironmentVariable:
  false`, `enableNodeCliInspectArguments: false`, `onlyLoadAppFromAsar: true`,
  `enableEmbeddedAsarIntegrityValidation: true`. Packaging could not be tested here.
- **Development build has no UI CSP**, by design of the Vite dev server.
- **Internal-page CSP allows remote images** (`img-src https: http:`) so reader mode can show
  article images. Those requests go to the article's site; the AI chat does not load images.
- **Mark of the Web / quarantine** on downloaded files was not verified on Windows or macOS
  (tests run on Linux).
- **Restoring someone else's backup** adopts their settings (search engine template, home page,
  connections). After F1 it no longer hands them a saved key, but the user should only restore
  backups they made.
- **Permissions from iframes** are attributed to the iframe's origin, as Chromium does; the
  prompt names that origin.
- **Update signatures** rely on `electron-updater` and platform code signing; not re-verified.
- `AETHER_DEBUG=1` still logs page console messages and URLs; it is a developer switch and
  should not be set in normal use.

## Aether 2.0 review (2026-12-19)

Re-checked on `feature/aether-2` against the 2.0 requirements:

| Requirement | Where | Result |
| --- | --- | --- |
| `contextIsolation: true`, `sandbox: true`, `nodeIntegration: false` for every window and view | window-manager, tab-manager (tabs and site popups), extension-panel | Yes; lint rules refuse code that turns them off |
| `webSecurity` and insecure-content blocking never disabled | eslint.config.js rules | Yes |
| Minimal IPC with argument checks; sites isolated from the browser UI | shared/ipc.ts channel lists, main/ipc.ts sender check, controller.ts validators | Yes; web pages get no channels. `tab:create` now also validates `afterTabId` |
| Camera and microphone | permission-manager.ts | Asked per site and per device; a grant for one device now passes Chromium's check (it did not before) |
| External links | tab-manager `will-navigate`, permission-manager | `mailto:`, `tel:` and app links are asked about per scheme; schemes such as `ms-msdt:`, `search-ms:`, `file:` are never opened |
| XSS in the privileged UI | electron.vite.config.ts | Strict CSP in production builds of the UI; `aether://` pages get their own CSP header; model answers render raw HTML as text |
| Downloads | download-manager.ts | Executables flagged; names cleaned; paths of running downloads reserved (two downloads can no longer write one file); quitting with running downloads asks first |
| API keys | ai/key-store, key-binding | `safeStorage` only, bound to the server origin, never in settings, backups or logs |
| Electron and Chromium up to date | package.json | Updated 45.7.0 → 45.8.2 (the newest 45.x on npm on 2026-12-19) |
| Crash diagnostics | main/crash-log.ts | New local `crash.log` with addresses cut to the site and tokens removed; nothing is sent |
| Insecure connections | address bar security state, `privacy.httpsWarning` | Shown, unchanged |
| OS restrictions and parental controls | Chromium network stack | Aether uses the system proxy and certificate store and adds no way around them |

Build tooling advisories, 2026-12-19, after the maintainer's go-ahead: `npm audit fix` (without
`--force`) changed nothing, because the fixed `tar` is a new major version outside
app-builder-lib's range. Two `overrides` in package.json do it instead: `tar` ^8.1.10 (fixes the
one high advisory and its 21 entries) and `semver` ^7.8.6 everywhere (same major). An unpacked
Linux build (`electron-builder --dir`) and the fuse check ran with them, and all tests passed.
`npm audit` now reports 11 moderate, 0 high: `glob` 7 and `minimatch` 9 under `@electron/asar`,
`rimraf`, `temp` and the Squirrel packages. Their fixes are new major versions with a different
API, so they wait for an electron-builder release; npm offers only `--force`, which would
downgrade electron-builder to 26.0.20. None of them is shipped in the app.
