# Windows and macOS

Aether is built with Electron 45.7.0 (Chromium 156, Node.js 24). The system requirements below
come from Electron's own breaking-changes list, not from testing every system version.

## System requirements

| | Windows | macOS |
| --- | --- | --- |
| Version | Windows 10 or Windows 11 (Electron 23 dropped 7, 8 and 8.1) | macOS 13 Ventura or later (Electron 44 dropped macOS 12) |
| Processor | x64 and ARM64. No 32-bit build: Electron 44 removed ia32 | Apple Silicon (arm64) and Intel (x64) |
| Installers | NSIS installer (`setup.exe`, per user, choice of folder) and a portable `.exe`, both for x64 and ARM64 | DMG for Universal, arm64 and x64, plus a Universal ZIP |

`mac.minimumSystemVersion` is set to 13.0, so macOS refuses to start the app on older versions
instead of crashing.

## What each system gets

**Windows**
- The window has no system title bar. With "Native" window buttons (Aether Studio →
  Window buttons) Windows draws the minimize, maximize and close buttons through `titleBarOverlay`,
  so Snap Layouts work when you hover over maximize. With "Aether" controls the buttons are
  drawn by Aether.
- Mica or Acrylic behind the window when Windows supports it. Electron supports these
  materials on Windows 11 22H2 and later. On Windows 10 the call fails quietly and the window
  uses a solid background.
- The AI Screen Assistant is an always-on-top window. It shows over full-screen browsers, players and
  office programs; games in exclusive full screen can cover it.
- Scaling follows the display's scale setting (Chromium handles per-monitor DPI).

**macOS**
- Traffic lights at the top left (`hiddenInset`), hidden together with the toolbar in
  Immersive and Pure modes and shown again when the toolbar is shown.
- Native vibrancy behind the window (`under-window`).
- The app menu with the usual system shortcuts (⌘Q, ⌘H, ⌘W, Edit menu for copy and paste)
  is built on macOS only; on Windows and Linux Aether shows its own "⋯" menu.
- Native fullscreen in its own Space.
- The AI Screen Assistant is a panel that joins every Space, also those of full-screen programs. It
  needs the Screen Recording permission (System Settings → Privacy & Security); an app that is not
  signed with a certificate may be asked for it again after an update.
- Hardened runtime with the entitlements in `build/entitlements.mac.plist`: JIT for V8, and
  camera and microphone so that sites can ask for them (Aether asks the user first). The
  `NS*UsageDescription` strings macOS shows are set in `electron-builder.yml`.

## Protections in the packaged app (Electron fuses)

`electron-builder.yml` flips these fuses in the packaged binary. Development builds
(`npm run dev`) are not affected.

| Fuse | Setting | Why |
| --- | --- | --- |
| RunAsNode | off | `ELECTRON_RUN_AS_NODE` cannot turn the app into a plain Node.js runtime |
| EnableNodeOptionsEnvironmentVariable | off | `NODE_OPTIONS` cannot inject code into the main process |
| EnableNodeCliInspectArguments | off | `--inspect` cannot attach a debugger to the main process |
| OnlyLoadAppFromAsar | on | The app code is loaded only from `app.asar` |
| EnableEmbeddedAsarIntegrityValidation | on | On macOS and Windows, `app.asar` is checked against a hash stored at build time |
| EnableCookieEncryption | on | Cookies are encrypted at rest with the system keychain, as in Chrome. One-way: once a release ships with this on, it must stay on |
| GrantFileProtocolExtraPrivileges | on (default) | The browser window is loaded from `file://`. Turning this off first needs the UI moved to a custom protocol |

`npm run check:fuses` reads the fuses of every app under `release/` and fails if one differs.
CI and the release workflow run it after packaging.

## Signing and notarization

Nothing in this repository is signed, and no certificates or passwords are stored in it.

- **Windows:** set `CSC_LINK` (a code-signing certificate, `.pfx` as base64 or a path) and
  `CSC_KEY_PASSWORD` as secrets of the `release` environment. Without them the installer is
  unsigned and SmartScreen warns on first start.
- **macOS:** set `CSC_LINK` and `CSC_KEY_PASSWORD` for a "Developer ID Application" certificate.
  electron-builder notarizes only when it also finds `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`
  and `APPLE_TEAM_ID`. Apple recommends an App Store Connect API key instead: `APPLE_API_KEY`
  (path to the `.p8` file), `APPLE_API_KEY_ID` and `APPLE_API_ISSUER`. Without a certificate,
  CI builds are ad-hoc signed so that Apple Silicon Macs can open them, but they are not
  notarized: Gatekeeper blocks the first start until the user allows the app in
  System Settings → Privacy & Security.

The release workflow (`.github/workflows/release.yml`) runs only when started by hand and
creates a draft release that stays hidden until someone publishes it.

## What has been tested where

| What | Linux | Windows | macOS |
| --- | --- | --- | --- |
| Typecheck, unit tests | Yes, on every change | CI job `unit` (added 2026-12-17, not yet run) | CI job `unit` (added 2026-12-17, not yet run) |
| End-to-end tests (Playwright, real Electron) | Yes, on every change | No | No |
| Packaging | Yes: `electron-builder --linux --dir` with fuses, and the packaged app started | CI built x64 + ARM64 installers on 2026-12-16 for the code before this update | CI built DMG/ZIP on 2026-12-16 for the code before this update |
| Fuses checked in the built app | Yes | Runs in CI after packaging (not yet run) | Runs in CI after packaging (not yet run) |
| Run by a person on the system | No | No | No |

The cloud machine used for this update runs Linux only, so nothing Windows- or macOS-specific
(Mica, Acrylic, vibrancy, traffic lights, Snap Layouts, scaling on several monitors, ASAR
integrity checks, signing) has been run on a real Windows or Mac yet. Treat those as
configured but unverified until a CI run and a manual check on each system pass.
