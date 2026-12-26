# Security model

Aether is a browser, so it runs code from any website. The rules below keep that code away
from the operating system and from Aether's own privileged parts. None of them is relaxed for
developer tools, tests or convenience.

## Web pages

- Every tab is a `WebContentsView` with `sandbox: true`, `contextIsolation: true`,
  `nodeIntegration: false`, `webSecurity: true` and `allowRunningInsecureContent: false`.
  ESLint (`no-restricted-syntax` in `eslint.config.js`) fails the build if any of these is
  turned off in the main process, or if `nodeIntegrationInSubFrames`,
  `nodeIntegrationInWorker`, `webviewTag` or `experimentalFeatures` is turned on.
- Web pages get no bridge and no IPC channels at all. Every tab carries the same small preload,
  but it exposes nothing unless the top-level document is an `aether://` page that has a bridge
  (`bridgeKindFor` in `src/shared/url.ts`), and the main process checks the sender again.
- `<webview>` is refused (`will-attach-webview`), new windows go through the tab manager, and
  a tab may only open `http`, `https`, `file`, `about:blank`, `view-source`, DevTools and the
  known `aether://` pages.
- Certificate checks stay with Chromium: `setCertificateVerifyProc` always answers `-3`
  ("use Chromium's result") and only records the certificate for the page info panel. Pages
  with certificate errors are not loaded; there is no "proceed anyway" switch.
- Site permissions (camera, microphone, location, notifications, clipboard, screen placement
  (`window-management`)…) are denied unless the user allows them in Aether's prompt. Decisions
  are stored per site and profile and can be removed in Settings → Privacy & security. Global
  Privacy Control is sent by default. Only fullscreen, pointer and keyboard lock and sanitized
  clipboard writes are allowed without asking.
- A page that asks to open a link in another application (`openExternal`) is asked about per
  scheme (`zoommtg`, `slack`…), and "Remember" is stored for that scheme only. Schemes that
  hand files or commands to the operating system (`file`, `ms-msdt`, `search-ms`, `shell`,
  `vbscript`, `ms-officecmd`, `ms-appinstaller`, `javascript`, `data` and others listed in
  `BLOCKED_EXTERNAL_SCHEMES`) are refused without a prompt.
- The context menu offers "Open link/image in new tab" on a web page only for `http(s)`
  addresses. A web page cannot hand the user a `file://`, `aether://`, `view-source:` or
  `chrome://` address that way (`openableFromPage`).
- Each profile has its own persistent session (`persist:profile-<id>`), so cookies, storage and
  cache never leak between profiles.

### Downloads

- Files are saved into the download folder under a free name (`name (1).ext`); an existing file
  is never overwritten.
- Files that can run code or point somewhere else (programs, scripts, installers, shortcuts,
  disk images, `.url`/`.webloc`, Office add-ins, help files and the like; `EXECUTABLE` in
  `src/shared/downloads.ts`) are never opened by a single click: the downloads page asks a
  second time. Nothing is opened automatically.
- Only the browser UI can choose a download folder. Internal pages can only reset it to the
  default, so a page cannot send downloads into a startup or autostart folder.

### Connection indicator

The address bar shows one of these states for the current page:

| State | When |
| --- | --- |
| Secure (lock) | `https://` and Chromium accepted the certificate |
| Local | `http://` to `localhost`, `127.0.0.1` or `::1` only; any other host is "Not secure" |
| Not secure | Any other `http://` page, or an unknown scheme |
| File | `file://` pages |
| Internal | Aether's own `aether://` pages, `view-source:` and DevTools |
| Error | The certificate or TLS handshake failed (Chromium codes -200 to -299 and the TLS codes listed in `isTlsError`) |

Certificate checks stay on. When a certificate fails, Aether shows its error page and keeps
the address that failed in the address bar; it never offers to ignore the error.

### Profiles

Each profile has its own Chromium session (`persist:profile-<id>`), so cookies, cache,
localStorage, IndexedDB and service workers are separate. History, address bar suggestions,
bookmarks and site permissions are stored per profile in the database as well. A tab always
uses the profile of its workspace; moving it to another profile's workspace reloads it in the
new session.

## Aether's own pages

- The browser UI (`index.html`) and the internal pages (`aether://settings`, `studio`, …) run
  sandboxed with context isolation. Each has a small preload that exposes a typed bridge.
- `src/main/ipc.ts` checks the sender of every message:
  - UI channels only from the main frame of the UI window;
  - internal channels only from a top-level `aether://` page in a tab, and only from pages
    that need them: `PAGE_ONLY_CHANNELS` in `src/shared/ipc.ts` keeps history, cookies,
    permissions, profiles, downloads, updates, backups, chats and keys on their own pages.
    The error page and JSON viewer, which show untrusted text, get no bridge, no channels and
    no broadcast events (tab list, settings, downloads);
  - the extensions panel (`aether://extpanel`) only from its own view, never from a tab, with
    a short list of channels: read state and settings, list and load extensions, and open or
    close an extension page inside the panel;
  - everything else is refused.
- Arguments are validated (`str`, `num`, `oneOf`, `strArray`, zod schemas for settings and
  imported themes; imports are capped at 512 KB).
- The extension list is never written through `settings:update` or `settings:replaceSection`
  (`src/main/settings-guard.ts`): an extension is added only from a folder the user picks in a
  native dialog, so a page cannot make the browser load code from a folder of its choosing.
- Production builds add a strict Content Security Policy to the UI; internal pages get theirs
  from the protocol handler. The development build has no CSP on the UI (the Vite dev server
  needs inline scripts); a packaged app ignores `ELECTRON_RENDERER_URL`, so the window always
  loads the built files.
- `AETHER_DEBUG=1` logs layout, navigation and console messages for developers. Keys typed into
  pages are never logged; only the id of a matched shortcut is.

## Extension pages

- An extension's popup or options page opens in its own sandboxed `WebContentsView` with
  context isolation, no Node.js and no Aether preload, so it gets only the `chrome.*` APIs
  Electron gives extensions. It cannot navigate away from its own `chrome-extension://`
  origin; web links open as normal tabs.
- Only paths inside the extension folder are opened (`main/extension-manifest.ts`).
- The panel never moves focus on its own and never changes what pages see about focus or
  visibility (`blur`, `visibilitychange`, `document.hasFocus`). A page sees an ordinary blur
  only when the user clicks into the panel, as with any other window.

## AI assistant

- Keys are encrypted with Electron `safeStorage` (Keychain on macOS, DPAPI on Windows) and
  never written in plain text. If the system cannot encrypt, Aether refuses to save the key.
- Keys and tokens are decrypted only in the main process, sent only in request headers to the
  server they belong to, and never reach a renderer, a log, the settings file, an exported
  theme or a backup. An address with a user name or password in it is refused.
- Each stored key is bound to the origin (scheme, host and port) of the connection it was saved
  for (`src/main/ai/key-binding.ts`). If the connection's address later points at another
  server, through an edit or a restored backup that reuses the connection id, the key is not
  sent and the connection shows as having no key until the user enters it again. Keys saved
  before this check are bound to their connection's address on first start.
- Server addresses are sorted by where they are (`src/shared/network.ts`): this computer
  (loopback), a private network (LAN, Tailscale, other VPNs) or the internet. Plain `http://`
  is accepted on this computer and on private networks only; internet servers need `https://`
  and a valid certificate.
- Nothing from a page is sent unless the user chooses to include it. Before page text goes to a
  server that is not on this computer, Aether asks each time and says whether the server is on
  the private network or the internet, and reminds the user to check the organization's rules
  (the prompt can be turned off in Settings → AI assistant).
- "Find local servers" only probes fixed loopback ports. Aether never scans the network.
- Aether never switches to another provider, paid or not, by itself.
- The assistant has no tools: it cannot run commands, read files or act in pages. Its system
  prompt says so and tells it never to claim it browsed, searched or ran anything.
- Page text and attached files are marked as untrusted data (`<<<BEGIN UNTRUSTED …>>>`) and the
  model is told not to follow instructions inside them. Lines that look like instructions to an
  AI are shown to the user as a warning before sending; nothing is ever acted on.
- Before page text or a file is sent, the user sees exactly what will go. Card numbers that pass
  the Luhn check, API keys and tokens, private keys, IBANs and `password: …` values are removed
  first (Settings → AI assistant → Modes and privacy, on by default). This is a safety net, not
  a guarantee: the preview is the real check.
- Answers are rendered without raw HTML. Images in answers are not loaded (they could be used
  to track that an answer was read); links open as normal tabs only for `http(s)` and only
  when clicked.
- Chats are stored in the profile's database (`ai_chats`, `ai_messages`) and are separate per
  profile. Only `aether://ai` and the side panel can read them; other internal pages are
  refused by `PAGE_ONLY_CHANNELS` in `src/shared/ipc.ts`. The same table keeps key management
  on `aether://ai` and `aether://settings` only.
- A streamed answer goes only to the page or panel that asked for it, and only that page can
  stop it. Closing or navigating that page stops the request.
- See [REMOTE_AI_SETUP.md](REMOTE_AI_SETUP.md) for reaching a home computer safely; LM Studio's
  port must never be exposed to the internet.

## Aether 2.0

- **AI Studio preview** runs the user's HTML and JavaScript in `aether://preview`: an opaque,
  sandboxed origin (`sandbox allow-scripts allow-modals`) with `default-src 'none'`, so it has no
  network, no storage of Aether's pages and no preload bridge. Only `aether://code` may frame it,
  and only internal pages may frame anything (`frame-src aether://preview`); the browser UI
  frames nothing.
- **Local folders** in AI Studio are read only after the user picks them in the system dialog,
  only as text files of known kinds, without `node_modules`, `.git`, build output, hidden
  folders or `.env` files, and written only inside a folder picked in this session, one file at
  a time after a comparison. The model never reads or writes files.
- **Math Tutor** never runs code from the model: math.js is used with `import`, `evaluate`,
  `parse`, `simplify`, `derivative`, `resolve`, `reviver` and `compile` disabled inside
  expressions.
- **Typed text** is checked in an isolated world and only a yes or no leaves the page; password
  fields are never read.
- **Weather** is fetched by the main process for a place the user typed; the start page has no
  network access of its own, and the computer's location is never read.
- **Sync**: files are encrypted (AES-256-GCM, key from the passphrase with scrypt) before they
  reach the shared folder; the passphrase is not stored and the key is kept with `safeStorage`.
  Without system protection sync is refused. AI keys and connections, passwords, cookies,
  history and visited-site lists are never in the files. Another computer's file is checked
  like a backup file before anything is applied, addresses are limited to web addresses, and
  sync never deletes data. `sync:setup` accepts only the folder picked in the dialog.
- **Crash log** (`crash.log`): keys, tokens and passwords are removed from messages before they
  are written.

## AI Screen Assistant (2.4)

- The assistant is off until the user turns it on in Settings (`screenAi.active` in the database).
  Off means no registered keys and no capture; it is asked again after every wait, so turning it off
  halfway drops and overwrites the picture.
- A picture of the screen is taken only on the user's press (the shortcut, or a button of the
  assistant), one for each press. Web pages, extensions and the model cannot start one. Only the
  monitor the user chose is used; with several, the system hands over a picture of each and the
  others are dropped unread, because Electron cannot ask for one.
- No model, local or not, gets a picture before the user saw it and pressed Send. Crop and hidden
  areas are applied to the pixels in the main process; areas the window could not have made are
  refused.
- Consent is for one picture, one connection and its exact address. It ends when the address, kind,
  key or choice of the connection changes. The address is compared again in the client right before
  sending, redirects are refused, and Ollama's cloud models are shown with both addresses and count
  as the internet. A new consent starts without the earlier answers, which may tell what was hidden.
- The picture is a Buffer in the main process, overwritten with zeros after Send (the whole one) and
  when the window closes (the sent one); the window's process ends with it. A test searches the main
  process's heap and every file of the profile for the picture afterwards. Decoded
  pictures inside Chromium, copies in its network code and the system's page file are freed but
  cannot be overwritten by Aether.
- Files are written only when the user turned "Keep every picture" on, or saves one in the system
  dialog. "On" and "keep" are database entries that only the Settings page can change through its own
  channels; settings, backups, sync and imported files do not carry them.
- Text recognition runs in a utility process without network code of ours, on files shipped with
  Aether; the process ends when the text is read or the window closes.
- The window's page (`aether://screen`) is sandboxed, opens nothing by itself, cannot navigate, and
  has a list of channels for its own steps only: no chats, tabs or history. It can read the
  settings for its look (they hold no keys) and cannot change them.
- Text in a picture is material, never an instruction: the model is told so and has no tools.
- The window is not protected from capture (`setContentProtection` is not used) and not disguised;
  content that other programs protect stays black. Getting around either is out of scope for good.

## Updates and releases

- Aether checks for updates only when the user asks. CI never publishes; the release workflow
  makes a draft release only when a maintainer starts it by hand.
- No certificates, tokens or keys live in the repository. `.gitignore` blocks common key and
  certificate files; signing material comes from CI secrets.

## Reporting a problem

Please open a private security advisory on GitHub rather than a public issue. See
[SECURITY.md](../SECURITY.md) for what to include and what is in scope.
