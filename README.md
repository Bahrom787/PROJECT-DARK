# Aether Browser 2.1

A desktop browser for Windows and macOS built on Electron and Chromium, with a Liquid Glass
interface you can reshape and a built-in AI that works with models on your own computer
(LM Studio, Magnitude, Ollama) or with your own keys for hosted services. Besides browsing it
has a math tutor with its own answer checker, a code studio, workspaces for study, coding and
work, and sync between your computers through a folder you already share.

> **Русский.** Aether 2.0 — браузер на Electron (Chromium) для Windows и macOS. Интерфейс на
> русском, узбекском и английском. Что нового во 2.0: Magnitude и DeepSeek среди AI-провайдеров,
> режимы AI со своей моделью (Fast, Balanced, Deep thinking, Math, Coding, Vision), центр
> производительности AI с тестом скорости и правильности, AI Math Tutor с проверкой ответов
> математическим движком, AI Studio с редактором Monaco, защита набранного текста, Energy и
> Memory Saver, погода на стартовой странице, синхронизация через общую папку с шифрованием.
> Как подключить LM Studio: [docs/LM_STUDIO_SETUP.md](docs/LM_STUDIO_SETUP.md), Magnitude:
> [docs/MAGNITUDE_SETUP.md](docs/MAGNITUDE_SETUP.md), синхронизация: [docs/SYNC.md](docs/SYNC.md).
> Что проверено, а что нет, — в разделе «Status».
>
> **Что нового в 2.1:** режимы браузера (Стандартный, Игровой по Ctrl+Shift+G, Продуктивность,
> Учёба, Код, Экономия батареи) и Lite Mode; менеджер памяти; контуры интерфейса; восемь
> циферблатов и панель виджетов; закреплённые сайты; блокировщик рекламы и трекеров Aether
> Shield на списках EasyList; категории загрузок; действия мыши для вкладок; Benchmark Center;
> портативная версия для Windows. Изучен Klever Browser: у его кода нет лицензии, поэтому взяты
> только идеи ([docs/AUDIT_2.1.md](docs/AUDIT_2.1.md)).

![Start page](docs/images/new-tab-en.png)

## Status

Version 2.4.0-beta.2, not released yet (what is new: [CHANGELOG.md](CHANGELOG.md), in Russian
with how to use it: [docs/WHATS_NEW_2.4.ru.md](docs/WHATS_NEW_2.4.ru.md)). What has been
verified, and how:

| Area | Linux (where development happens) | Windows / macOS |
| --- | --- | --- |
| Typecheck, ESLint, unit tests (Vitest) | Passing: 551 tests in 49 files | CI runs the unit tests on Windows and macOS for every pull request |
| End-to-end tests in a real Electron window (Playwright + Xvfb) | Passing: 97 tests; on a loaded machine a test can time out now and then | Not run |
| AI features (providers, Magnitude, HUD, AI Control Center, routing, benchmark) | Tested against stand-in servers that speak each provider's protocol | The Magnitude integration of 2.1 was checked by the maintainer on a Windows PC with a real model; the 2.3 additions were not |
| AI Screen Assistant | End-to-end with a real system-wide key press, a real picture of the virtual screen, looking over and editing it, full screen and a minimised browser window; one virtual monitor and a stand-in model server | Not run: other programs' full screen, the macOS permission and real models still need a person |
| Several monitors, display scaling 125–200 % | Not available here | Not run |
| Packaged app (`electron-builder --dir`), Electron fuses | Checked for 2.0 | Installers are built in GitHub Actions into an unpublished draft release; unsigned; not tried on real machines for 2.3 |
| Code signing, notarisation, update feed | Not configured on purpose | Needs certificates and a feed from the maintainers |

The audits of the screen assistant are in [docs/AUDIT_2.4.md](docs/AUDIT_2.4.md). The 2.3 audit is in [docs/AUDIT_2.3.md](docs/AUDIT_2.3.md);
before/after measurements in [docs/PERFORMANCE.md](docs/PERFORMANCE.md#aether-240-beta2-2026-12-26).

Electron 45.8 (Chromium 156) supports Windows 10 and later (64-bit) and macOS 13 Ventura and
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
- **Start page:** a Bento grid of movable, resizable widgets (greeting, clock, weather for a
  place you type, search, quick links, focus timer, recent sites, to-do, notes, recently closed
  tabs and more).
- **Workspaces and profiles:** each workspace has its own tabs, groups, colour, icon, theme, AI
  connection and mode, new-tab page and tab layout, can start from a template (Personal, Study,
  Coding, Work, Research...), and its tabs can be saved, archived, exported and imported as a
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
  view: Magnitude, LM Studio, Ollama, OpenAI, Anthropic, Google Gemini, DeepSeek, OpenRouter
  and any OpenAI-compatible server, switched inside the chat. Modes with their own connection,
  model and values (Fast, Balanced, Deep thinking, Math, Coding, Vision and more), pictures for
  Vision models, saved chats, Markdown with formulas and code, prompt and generation speed
  measured separately. Local requests never move to a cloud service by themselves. See
  [docs/AI_SETUP.md](docs/AI_SETUP.md) and [docs/AI_PROVIDERS.md](docs/AI_PROVIDERS.md).
- **AI Screen Assistant (2.4, off until you turn it on):** a shortcut that works in every program
  takes one picture of the screen and shows it to you; you can send only a part and hide personal
  details. After Send, a model with vision explains the tasks step by step or gives short answers
  with their numbers, in a small window on top, also over full screen. Pictures are not kept, and
  text can be read from them on this computer. See
  [docs/AI_SCREEN_ASSISTANT.md](docs/AI_SCREEN_ASSISTANT.md).
- **AI Performance Center and AI Benchmark** (`aether://performance`): measured speed, time to
  first token, tokens and context of every answer, a history, and a benchmark of 12 tasks
  (algebra, geometry, logic, code, reading, pictures) whose answers are checked, saved locally.
  Values the system or the server does not report, such as VRAM, are shown as unavailable.
- **AI Math Tutor** (`aether://math`): grades 10–11 and SAT topics, hints, explanations,
  step-by-step solutions, checking your own solution, similar problems, photos of a problem
  for Vision models, and graphs. Roots, domains, intervals and derivatives are checked by
  Aether's math engine (math.js in a restricted form), not taken on the model's word; no code
  from the model is ever run.
- **AI Studio** (`aether://code`): Monaco editor for HTML, CSS, JavaScript, TypeScript, React,
  Python, SQL, JSON and Markdown, a sandboxed live preview, an assistant that explains, finds
  bugs, refactors and generates code; every change is shown side by side before it goes in and
  can be undone. A local folder opens only when you pick it.
- **Page assistant:** summaries, terms, translation of a selection, notes, key ideas, tables,
  comparing pages, questions about the page, flashcards and PDF text, from the page's context
  menu. You see what will be sent and to which server before it goes.
- **Sync between computers** through a folder they share (OneDrive, iCloud Drive, Syncthing...):
  settings, themes, shortcuts, AI modes, bookmarks, workspaces and open tabs, encrypted with your
  passphrase; AI chats only if you turn that on. No account, no Aether server, no keys or
  passwords in the files. See [docs/SYNC.md](docs/SYNC.md).
- **Backup and restore:** settings, themes, shortcuts, AI modes and connections, workspaces and
  bookmarks in one file. API keys never go into the file. Restoring merges and adds; it does
  not delete anything, and the previous settings can be put back.
- **Typed text is not lost silently:** closing a tab, the window or a workspace asks first when a
  page holds text you typed and did not send, and such a tab is never put to sleep.
- **Performance:** Memory Saver (sleeping tabs, never while media plays or a download runs),
  Energy Saver (always or on battery only), Performance / Balanced / Eco modes,
  visual effects quality (Auto picks Low on software graphics), crash recovery, and a
  Performance Center (`aether://performance`). Measurements are in
  [docs/PERFORMANCE.md](docs/PERFORMANCE.md); no claim is made that Aether is faster than other
  browsers.
- **Browser modes (2.1):** Standard, Gaming (`Ctrl+Shift+G`), Productivity, Study, Coding and
  Battery Saver, each keeping its own look and performance settings, plus a Lite Mode switch.
  Gaming lowers Aether's own load and shows its RAM and CPU; it never closes other programs.
- **Memory Manager (2.1):** Balanced, Aggressive or Custom sleeping, a live-tab limit, site
  exceptions and "keep awake". Tabs in a call, playing, downloading, writing an AI answer or
  holding typed text never sleep.
- **Look (2.1):** a Contour Engine in Aether Studio (presets and per-element outlines), eight
  clock faces, a widget panel (`Ctrl+Alt+W`) and Quick Access, sites pinned in the sidebar.
- **Aether Shield (2.1):** blocks ad and tracker domains from EasyList and EasyPrivacy, with
  per-site modes and your own rules. It never blocks the page you open or weakens Chromium's
  protections, and it does not catch every ad.
- **Downloads and tabs (2.1):** download categories and a notice that shows the finished file in
  its folder; double, middle and empty-space clicks on tabs, with warnings for system shortcuts.
- **Benchmark Center (2.1):** start-up, tab open, memory with 5/10/20 tabs, workspace switch,
  frame smoothness, theme apply and a long run, measured in the app and compared across
  Standard, Gaming and Lite Mode.
- **Portable Edition for Windows (2.1):** the portable `.exe` keeps its profile in
  `Aether Data` beside it. API keys are tied to the Windows account and are asked for again on
  another computer; no keys or models are included.
- **Updates:** built on electron-updater, and only when you press *Check for updates* in
  `aether://about`. Nothing downloads or installs on its own.

| | |
| --- | --- |
| ![AI assistant with a local test server](docs/images/ai-panel-en.png) | ![Aether Studio themes](docs/images/studio-en.png) |
| The AI assistant, here talking to a local test server (not a real model) | Aether Studio |
| ![Performance Center](docs/images/performance-en.png) | ![Settings in Russian](docs/images/settings-language-ru.png) |
| Performance Center | Settings in Russian |
| ![Gaming mode with the widget panel](docs/images/gaming-widgets-en.png) | ![Benchmark Center](docs/images/benchmark-en.png) |
| Gaming mode with the widget panel (2.1) | Benchmark Center with figures from this Linux test machine (2.1) |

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
| [docs/IPHONE.ru.md](docs/IPHONE.ru.md) | Aether on an iPhone: what is different, how to install it (in Russian) |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Processes, tabs, storage, IPC, AI |
| [docs/AI_SETUP.md](docs/AI_SETUP.md) | Connecting a model, keys, privacy |
| [docs/AI_PROVIDERS.md](docs/AI_PROVIDERS.md) | Every AI provider, modes, the benchmark |
| [docs/AI_SCREEN_ASSISTANT.md](docs/AI_SCREEN_ASSISTANT.md) | The screen assistant: use, privacy, limits |
| [docs/TEST_SCREEN_ASSISTANT.ru.md](docs/TEST_SCREEN_ASSISTANT.ru.md) | Trying the screen assistant by hand on Windows, in Russian |
| [docs/LM_STUDIO_SETUP.md](docs/LM_STUDIO_SETUP.md) | A local model in LM Studio, for example Qwen 30B |
| [docs/MAGNITUDE_SETUP.md](docs/MAGNITUDE_SETUP.md) | A local model in Magnitude |
| [docs/SYNC.md](docs/SYNC.md) | Sync between your computers |
| [docs/AUDIT_2.0.md](docs/AUDIT_2.0.md) | The 2.0 audit: problems found and fixed |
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

- Aether has one browser window (the screen assistant's small window is separate). Tabs move between workspaces, not between windows.
- Most Chrome Web Store extensions do not work; only unpacked extensions load.
- Nothing has been run on a real Windows or Mac yet (see Status).
- Installers are unsigned, so Windows SmartScreen and macOS Gatekeeper will warn.
- Sync goes through a folder you share; deleting something is not synced (see docs/SYNC.md).
- Aether Shield blocks whole domains only: no element hiding, no rules for parts of a page, and
  third-party detection does not use the Public Suffix List, so some ads and trackers get through.
- The lists of Windows, macOS and Linux shortcuts used for conflict warnings are the systems'
  defaults; shortcuts added by other programs are not known.
- A page put to sleep loads again when opened, and some sites lose what was on the page.
- The portable edition has not been run on Windows.
- No real AI model was run while building 2.0: everything AI was tested against stand-in
  servers. Check it with your own models as docs/AI_SETUP.md describes.

## License

[MIT](LICENSE)
