# Aether Browser

A desktop browser for Windows and macOS built on Electron and Chromium, with a Liquid Glass
interface you can reshape: themes, tab layouts, interface modes, a Bento start page, split view,
workspaces, a command palette, developer tools, reader mode, a media center and an AI assistant
that works with a local model in LM Studio or with your own keys for hosted services.

> **Русский.** Aether — настольный браузер на Electron (Chromium) для Windows и macOS. Интерфейс
> переведён на русский и узбекский (Настройки → Общие → Язык интерфейса). Подключение локальной
> модели через LM Studio описано в [docs/LM_STUDIO_SETUP.md](docs/LM_STUDIO_SETUP.md), доступ к
> домашнему компьютеру с рабочего ноутбука — в [docs/REMOTE_AI_SETUP.md](docs/REMOTE_AI_SETUP.md).
> Что проверено, а что нет, перечислено в разделе «Status».

![Start page](docs/images/new-tab-en.png)

## Status

Version 0.1.0, early development. What has been verified, and how:

| Area | Linux (where development happens) | Windows / macOS |
| --- | --- | --- |
| Typecheck, ESLint, 257 unit tests (26 files) | Passing | CI runs the unit tests on Windows and macOS too; that job has not run yet |
| 48 end-to-end tests in a real Electron window (Playwright + Xvfb) | Passing; one panel test is known to be flaky | Not run |
| Packaged app starts (`electron-builder --dir`), Electron fuses checked | Yes | Not run on a real machine |
| NSIS / portable EXE (x64, ARM64), DMG (x64, ARM64, Universal) | — | Built in GitHub Actions for an earlier version (2026-12-16), unsigned; not opened on a real machine |
| Mica / Acrylic, Snap Layouts, macOS vibrancy and traffic lights | Written against Electron's documented APIs | Not checked on real machines |
| Code signing, notarisation, update feed | Not configured on purpose | Needs certificates and a feed from the maintainers |

Electron 45 (Chromium 156) supports Windows 10 and later (64-bit) and macOS 13 Ventura and
later. Aether does not pin an older, unsupported Electron to reach older systems. Details are
in [docs/PLATFORMS.md](docs/PLATFORMS.md).

## Features

- **Browsing:** tabs (pin, mute, duplicate, coloured groups, drag to reorder, reopen closed,
  sleep), an address bar with suggestions from history, bookmarks and open tabs, find in page,
  zoom, print, save page, screenshots, Chromium's PDF viewer, downloads with pause and resume and
  a warning for files that can run programs, per-site permissions, session restore and DevTools.
- **Languages:** English, Russian and Uzbek (Latin script) for every browser page, menu, dialog
  and message, or "Match the system". Dates and numbers follow the chosen language. Websites are
  not translated.
- **Interface modes:** Standard, Compact, Immersive, Pure and Custom (auto-hide, edge
  sensitivity, delay, opacity, animation, remembered per site). There is always a way out: Esc
  twice, Ctrl+Shift+F (⌘⇧F on macOS) or the edge of the screen.
- **Aether Studio** (`aether://studio`): 20 built-in themes plus your own, colours, glass blur
  and transparency, fonts, sizes, animation, backgrounds, six tab layouts, toolbar order, window
  buttons, saved looks, JSON import and export. Changes show live.
- **Start page:** a Bento grid of movable, resizable widgets (greeting, clock, search, quick
  links, focus timer, recent sites, to-do, notes, recently closed tabs and more).
- **Workspaces and profiles:** each workspace has its own tabs, groups, colour, icon and theme,
  can start from a template, and its tabs can be saved, archived, exported and imported as a
  tab set. Each profile has its own cookies, storage, cache, history and bookmarks. Moving a tab
  to a workspace with another profile reopens the page in that profile's session, so data does
  not mix.
- **Split view, command palette** (Ctrl+K / ⌘K, fuzzy search over commands, tabs, bookmarks and
  history, and on request the text of open tabs) and changeable keyboard shortcuts.
- **Reader mode** with an offline reading list, notes and search; **Media Center** for play,
  pause, position, volume and picture-in-picture in every tab; **Dev Studio** with a console,
  speed checks, viewport sizes, a colour picker, contrast and accessibility checks, visual
  comparison and a JSON viewer.
- **Bookmarks and history:** favorites, tags, HTML import and export, a duplicate finder;
  history filtered by date and grouped by site.
- **Extensions:** unpacked Chrome extensions through Electron's extension support, with a
  manager (permissions, on/off, pinning) and a panel that opens their popups in every interface
  mode. Electron covers only part of the Chrome extension APIs, so most Chrome Web Store
  extensions will not work.
- **AI assistant** in a side panel, on its own page (`aether://ai`) and beside a page in split
  view: LM Studio, Ollama, any OpenAI-compatible server, OpenRouter, OpenAI, Anthropic and
  Gemini. Saved chats, modes, Markdown with formulas and code, live connection status, timings
  and tokens per second. See [docs/AI_SETUP.md](docs/AI_SETUP.md).
- **Backup and restore:** settings, themes, shortcuts, AI modes and connections, workspaces and
  bookmarks in one file. API keys never go into the file. Restoring merges and adds; it does
  not delete anything, and the previous settings can be put back.
- **Performance:** sleeping tabs (never while media plays), Performance / Balanced / Eco modes,
  visual effects quality (Auto picks Low on software graphics), crash recovery, and a
  Performance Center (`aether://performance`). Measurements are in
  [docs/PERFORMANCE.md](docs/PERFORMANCE.md); no claim is made that Aether is faster than other
  browsers.
- **Updates:** built on electron-updater, and only when you press *Check for updates* in
  `aether://about`. Nothing downloads or installs on its own.

| | |
| --- | --- |
| ![AI assistant with a local test server](docs/images/ai-panel-en.png) | ![Aether Studio themes](docs/images/studio-en.png) |
| The AI assistant, here talking to a local test server (not a real model) | Aether Studio |
| ![Performance Center](docs/images/performance-en.png) | ![Settings in Russian](docs/images/settings-language-ru.png) |
| Performance Center | Settings in Russian |

The screenshots were taken on Linux under Xvfb from the current code, with a fresh profile.
More, in Russian, in [docs/images/studio-ru.png](docs/images/studio-ru.png).

## Security

Web pages run with Chromium's sandbox, context isolation, no Node.js integration and web
security on. Aether never turns these off, its developer tools included, and ESLint rules block
code that would. IPC is checked by sender: the browser UI and each internal `aether://` page get
a fixed list of channels, and web pages get none. API keys are encrypted with Electron
`safeStorage` and bound to the server they were saved for. Page text and files are sent to a
model only when you include them, sensitive values are removed first, and the text is marked as
untrusted data. The model has no tools: it cannot browse, search the web, run commands or touch
files.

See [docs/SECURITY.md](docs/SECURITY.md), the audit in
[docs/SECURITY_AUDIT.md](docs/SECURITY_AUDIT.md), and [SECURITY.md](SECURITY.md) to report a
problem.

## Getting started

Requires Node.js 22.12 or later.

```bash
npm ci
npm run dev        # starts the browser with hot reload
```

Checks and builds:

```bash
npm run typecheck
npm run lint
npm test             # unit tests (Vitest)
npm run test:e2e     # builds, then runs Playwright against the real app
npm run perf         # reproducible performance measurements
npm run dist:win     # NSIS + portable, x64 and ARM64 (run on Windows)
npm run dist:mac     # DMG for x64, ARM64 and Universal (run on macOS)
npm run check:fuses  # after a dist build: checks the Electron fuses of the built apps
```

## Documentation

| Document | What it covers |
| --- | --- |
| [DEVELOPMENT.md](DEVELOPMENT.md) | Commands, tests, CI, signing |
| [CONTRIBUTING.md](CONTRIBUTING.md) | How to propose a change |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Processes, tabs, storage, IPC, AI |
| [docs/AI_SETUP.md](docs/AI_SETUP.md) | Connecting a model, keys, privacy |
| [docs/LM_STUDIO_SETUP.md](docs/LM_STUDIO_SETUP.md) | A local model in LM Studio, for example Qwen 30B |
| [docs/REMOTE_AI_SETUP.md](docs/REMOTE_AI_SETUP.md) | Using the home computer's model from a work laptop |
| [docs/PLATFORMS.md](docs/PLATFORMS.md) | Windows and macOS requirements, fuses, signing |
| [docs/PERFORMANCE.md](docs/PERFORMANCE.md) | How performance is measured, and the numbers |
| [docs/SECURITY.md](docs/SECURITY.md) | Security model |
| [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) | Common problems and fixes |
| [docs/RELEASING.md](docs/RELEASING.md) | How a release is built and published |
| [docs/LIBRARIES.md](docs/LIBRARIES.md) | Third-party libraries and their licences |
| [ROADMAP.md](ROADMAP.md) | What is planned and what is not |
| [CHANGELOG.md](CHANGELOG.md) | What changed |

## Known limitations

- Aether has one window. Tabs move between workspaces, not between windows.
- Most Chrome Web Store extensions do not work; only unpacked extensions load.
- Nothing has been run on a real Windows or Mac yet (see Status).
- Installers are unsigned, so Windows SmartScreen and macOS Gatekeeper will warn.
- There is no sync between computers. Backups are local files you move yourself.

## License

[MIT](LICENSE)
