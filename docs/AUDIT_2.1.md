# Aether 2.1 — study of Klever Browser and audit of what Aether already has

Date: 2026-12-20. Base: `feature/aether-2` (bddb7ca, version 2.0.0).

## Klever Browser: licence

Klever (github.com/dlsi13/klever-browser, version 1.0.0) is a C# / WinForms browser on
Microsoft Edge WebView2. Its `THIRD_PARTY.md` says plainly that **no licence was chosen for
Klever's own code** ("Для собственного кода Клевера отдельная лицензия в этой версии не
выбрана"). Code without a licence may be read but not copied. So Aether takes **no code, no
interface, no images, no logo and no texts** from Klever. What follows are ideas, written down in
our own words and implemented from scratch in TypeScript for Electron.

Third-party parts Klever lists, with their own licences:

| Part | Licence | Used by Aether? |
| --- | --- | --- |
| .NET 10, WebView2 SDK | MIT-style Microsoft licences | No: Aether is Electron/Chromium |
| Manrope font | SIL OFL 1.1 | No: Aether uses Inter (already bundled) |
| EasyList snapshot | CC BY-SA 3.0 (EasyList is dual GPLv3 / CC BY-SA 3.0) | Yes, downloaded from easylist.to ourselves, not from Klever's repository |
| RU AdList snapshot | CC BY 3.0 (as Klever's notice states) | Not bundled: see Shield below |
| Seven landscape wallpapers ("ImageGen") | not stated | No |

## Klever: what each file does, and the idea Aether takes

| File | What it does | Idea for Aether |
| --- | --- | --- |
| `Browser.cs` | Main window, tab views, IPC with the HTML shell, preferences | Nothing new: Aether's controller/model already cover this |
| `Tabs.cs` | Tab list, double click / middle click / Ctrl+W close, reopen stack of 30 URLs, switching to icons when a tab is narrower than 109 px | Configurable mouse actions on tabs (Advanced Tab Control) |
| `Memory.cs` | Background tabs: **sleep** (WebView2 `TrySuspend`, page stays in memory) after 5 min; **unload** (view destroyed, URL kept) when more than a soft limit of loaded pages (4) and the tab is a minute old, or after 15 min. Before unloading it runs a probe in the page that refuses when there is a form changed by the user, an iframe, canvas, contenteditable, file input, playing media or a media stream; it only unloads pages loaded by GET with no back/forward history; it never unloads during downloads or when "keep this tab in memory" is set | A **limit of live background tabs** on top of Aether's time-based sleeping; protection list extended with media streams (calls) and a per-tab "keep awake" |
| `Shield.cs` | Ad blocking as an MV3 extension with `declarativeNetRequest` rules generated from EasyList + RU AdList, a cosmetic `hide.css`, per-domain exceptions as `allowAllRequests` rules | Network blocking with per-site exceptions. Electron does not implement `declarativeNetRequest`, so Aether matches requests itself in `session.webRequest.onBeforeRequest` |
| `filters/build.cjs` | Converts filter lists to a subset of rules Klever can enforce (full-domain blocks grouped) | Same principle, our own converter: only rules Aether can apply exactly are kept, everything else is skipped and counted |
| `Downloads.cs` | List of 150 last downloads, pause/resume when the engine allows, cancel, show in Explorer, notification on start | Aether already has more (speed, time left, retry, warnings); adds categories and a finished-download notification |
| `Startup.cs` | Startup log with milliseconds per stage, retries if the shell page fails, a `--startup-check` self-test | Startup time is shown in Benchmark Center from Aether's own measurement |
| `Benchmark.cs` | Real memory (resident and private) and CPU time of all browser processes at stages: home, 1 tab, 12 tabs, after sleeping, after unloading | Benchmark Center measures Aether the same way: real process memory with 5, 10, 20 tabs, before and after sleeping |
| `FrameTest.cs` | `requestAnimationFrame` deltas for 3 s, p95 and frames longer than 20 ms, for each outline style | Animation smoothness test (frame deltas, p95, long frames) per mode: Standard, Gaming, Lite |
| `Smoke.cs` | End-to-end self-test: filter blocks a test request, pages load, contrast of the UI | Aether's Playwright end-to-end tests do this already; new specs cover each new feature |
| `ui/` | HTML/CSS/JS shell: themes, outlines ("Contour" with solid, gradient and a moving highlight), six clock faces, focus timer, week calendar, 120-character note, sidebar of up to 40 pinned sites | Contour Engine, clock faces, widget panel, Quick Access sidebar — all designed and written for Aether, no Klever markup or styles |
| `docs/` | Guide: Game mode (Ctrl+Shift+G) changes only the browser's look, not the sites; outlines per mode; light interface turns off glow, blur and animations; honest limits (blocking misses some ads, unloaded pages can lose state) | Same honesty in Aether's texts |
| `THIRD_PARTY.md` | Licences | See above |

## What Aether 2.0 already has (so it is extended, not duplicated)

| Requested | Already in Aether 2.0 | Missing |
| --- | --- | --- |
| Modes with own settings | Performance modes (Performance/Balanced/Eco), Energy Saver, effects quality, interface modes (Standard/Compact/Immersive/Pure/Custom, about bars) | Browser modes Standard / Gaming / Productivity / Study / Coding / Battery Saver, each with its own performance and look; Ctrl+Shift+G |
| Game Mode | Effects quality low/off, background animation pause, sleeping tabs, process metrics | The mode itself, own colours and outlines, RAM/CPU badge, live-tab limit, offer to stop local AI generation |
| Lite Mode | Effects "off", Energy Saver | One switch that also limits widgets and tabs |
| Contours | Theme border colour, radius, button style "outline" | Per-element width, colour, glow, shadow, gradient, presets |
| Clock & widgets | 16 new-tab widgets with drag and resize, one clock face, pomodoro, calendar, notes, todo, weather, system | Eight clock faces with settings, a widget panel opened with one click, stopwatch, VRAM (only when known), AI status and speed |
| Quick Access | Quick links on new tab, bookmarks, workspaces | Pinned sites in the sidebar with groups, icons, split view, workspace |
| Tab mouse actions | Middle click closes, keyboard editor with conflicts between Aether commands | Choice of actions for double click / middle click / empty space; warnings for system shortcuts of Windows and macOS |
| Shield | Nothing (only Global Privacy Control header) | All of it |
| Memory Manager | Sleep after N minutes, protections (visible, audio/video, downloads, DevTools, typed text, beforeunload), Performance page with processes | Presets Disabled/Balanced/Aggressive/Custom, live-tab limit, site exceptions, low-memory behaviour, call and AI protection |
| Download Center | Speed, progress, time left, size, history, search, pause/resume, retry, show in folder, folder choice, executable and http warnings, never opens files by itself | Categories, notification when finished |
| Benchmark Center | AI Performance Center and AI Benchmark across several connections, Playwright perf scenarios for developers | Browser diagnostics inside the app, mode comparison |
| Portable | electron-builder `portable` target (x64, ARM64) | Data folder next to the program, settings export/import already exists (backup) |

## Shortcut conflict found

`Ctrl+Shift+G` is Aether's "Find previous" on Windows and Linux. The task asks for Ctrl+Shift+G for
Game Mode, so "Find previous" moves to `Shift+F3`, the Windows convention (it keeps
`Cmd+Shift+G` on macOS, where Game Mode is `Ctrl+Shift+G`, a different key).

## Result (2026-12-20)

Every section of the 2.1 specification was built on top of what 2.0 had, without a second copy
of an existing system: browser modes extend the performance settings, the Memory Manager extends
tab sleeping, the Benchmark Center sits beside the AI Performance Center on the same page, and
the portable build uses the existing electron-builder target.

Bugs found on the way and fixed:

- `.rim { position: relative }` is unlayered CSS and beat Tailwind's `fixed` and `absolute`, so
  floating glass panels (start page Customize, History menu) were laid out in the page flow.
- The AI Benchmark sent each connection's own system prompt, top P, top K, repeat penalty, stop
  words, seed and reasoning effort, so two connections were not compared on equal terms.
- Opening a workspace whose tabs were all opened in the background added an empty tab.
- A saved API key that this computer cannot decrypt was reported as saved.

Checks at the end: TypeScript and ESLint clean, 385 unit tests in 40 files and 74 end-to-end
tests in a real Electron window pass, all on Linux.

Limits that stay: Shield blocks whole domains only and does not use the Public Suffix List;
VRAM is shown only when the system reports it (it does not on this machine); shortcut conflict
warnings know the systems' default shortcuts only; a sleeping page can lose its state; the
portable build and every Windows and macOS path were not run on those systems; easylist.to
could not be reached from the build machine, so the bundled lists were taken from the EasyList
GitHub repository.
