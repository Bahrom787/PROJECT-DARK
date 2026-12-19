# Aether 2.0 audit (stage 1)

Date: 2026-12-19. Base: `feature/global-update` at `efe9753` in PROJECT-DARK (the newest code;
AETHER-BROWSER `main` is `aad6248`, the commit this branch started from). A bundle of both
branches was saved before any change.

Checks before the changes: `tsc -b`, `eslint .`, 262 unit tests passed.
Checks after: `tsc -b`, `eslint .`, 269 unit tests (7 new, 6 of them fail on the old code),
48/48 end-to-end tests (Linux, Xvfb).

## Bugs found and fixed

| # | Priority | Where | What went wrong | Fix |
|---|---|---|---|---|
| F1 | High | `main/index.ts`, `controller.ts` | Closing the main window while a site popup (sign-in, payment) was open left the app running with no window; tab pages kept playing audio, and a second launch crashed in the main process. | When the main window closes, tab pages and popups are closed and the app quits. |
| F2 | High | `controller.ts` `views:overlay` | Opening and quickly closing a menu or the palette could leave every page hidden (the slow "open" finished after the "close"). | A request counter: an open that finishes after a later close is dropped. |
| F3 | High | `tab-manager.ts` `close` | Closing a crashed tab left its view and WebContents behind (leak). | The view is removed and closed before the tab is finalized. |
| F4 | Medium | `fullscreen-manager.ts` | In Pure mode, leaving fullscreen with F11 or the macOS green button put the window back into fullscreen. | The mode from before the change is remembered; restoring never goes into a mode that forces fullscreen. |
| F5 | Medium | `model.ts`, `tab-manager.ts` | Moving the active tab to another workspace left the current one blank (the next tab stayed asleep, or there was none). | The most recently used tab is shown and woken; a new tab opens if none is left. |
| F6 | Medium | `controller.ts` `workspace:update` | Changing a workspace's profile kept its open tabs in the old profile (mixed cookies), then logged them out at the next start. | Open tabs move to the new profile at once. |
| F7 | Medium | `tab-manager.ts` `will-navigate` | `mailto:`, `tel:` and app links (Zoom, Teams) did nothing. | They go through the existing per-scheme permission prompt and open in the system app; dangerous schemes stay blocked. |
| F8 | Medium | `main/index.ts` | A second launch opened and migrated the database before finding out that Aether was already running. | The single-instance lock is taken first. |
| F9 | Medium | `download-manager.ts` | Two downloads with the same name started together could write to the same file. | Paths of running downloads count as taken. |
| F10 | Medium | `controller.ts` workspace remove/archive | Sleeping tabs of a removed workspace kept their state (history, thumbnails, page-tool images) for the whole session. | `TabManager.disposeRemoved` clears every map and reports each tab closed. |
| F11 | Medium | `fullscreen-manager.ts` `exitEverything` | The "always available" exit did not leave a page's own fullscreen (video), so the interface could stay hidden. | It also leaves page fullscreen in every tab (in an isolated world, so a page cannot block it). |
| F12 | Medium | `model.ts` `createGroup` | Grouping tabs could put an ungrouped tab inside the group and leave empty groups behind. | Members are placed together in the given order; empty groups are removed. |
| F13 | Low | `permission-manager.ts` | A site allowed only the microphone (or only the camera) was reported as not allowed. | The check accepts the separate and the combined decision. |
| F14 | Low | `main/index.ts` | A web address given at the first launch ("Open with") was ignored. | It opens in a new tab. |
| F15 | Low | `download-manager.ts` | "Retry" did nothing for downloads from an earlier run. | It uses the active profile's session. |
| F16 | Low | `controller.ts`, `index.ts` | Quitting with downloads running gave no warning. | Aether asks first ("Quit and cancel downloads" / "Keep downloading"). |
| F17 | Low | `model.ts` | A tab restored from an error page reloaded the error page, so the address was lost. | The failed address is saved instead. |
| F18 | Low | `controller.ts` | A thumbnail could be stored for a tab that had just closed. | Stored only while the tab exists. |
| F19 | Low | `tab-manager.ts` `forceClose` | A tab id could stay in the "closing" set forever. | Cleared on close; added only for a live page. |
| F20 | Low | `extension-panel.ts` | Each profile switch left a dead panel view in the window. | The view is removed from the window. |
| F21 | Low | `controller.ts` `tab:create` | `afterTabId` from the UI was not validated; the comment did not match the code. | Validated; comment corrected. |

## Checked and found in order

Every `BrowserWindow` and `WebContentsView` is sandboxed and context-isolated with no Node and no
`<webview>`; the UI refuses navigation and new windows; IPC checks the sender kind and narrows
sensitive channels to one page; settings written by pages are filtered; AI keys are stored with
`safeStorage` and bound to their server; database migrations keep a backup and roll back on
error; history search escapes `LIKE` patterns; permission prompts time out after 60 seconds.

## What Aether 2.0 asks for that is not there yet

| Area (ТЗ section) | Priority | Status before 2.0 |
|---|---|---|
| Magnitude provider (2) | High | Missing. Its API is OpenAI-compatible at `http://127.0.0.1:10100/inference/v1`, `GET /health`, models report context length, input modalities and reasoning efforts, stream chunks carry llama.cpp-style `timings`, load failures use code `memory_shortage`. |
| DeepSeek provider (3) | Medium | Missing (OpenAI-compatible). |
| Per-mode provider and model: Fast, Balanced, Deep thinking, Math, Coding, Vision (4) | High | Modes exist but only set a prompt and temperature; they use the chat's provider. |
| Top K, reasoning effort, context length per request (4) | Medium | Missing (temperature, top P, max tokens, stop, seed, repeat penalty exist). |
| Prompt speed vs generation speed, benchmark with answer checks (5) | High | Stats show time to first token and tokens/s of generation only; no benchmark. |
| RAM/VRAM of the AI server (5) | Medium | Not measured. VRAM is not available through these APIs; only what the OS reports can be shown. |
| AI Math Tutor (6) | High | Missing. KaTeX is already bundled; no graphs, no exact checker. |
| Code editor with Monaco, AI code help, preview, diff, project import (7) | Medium | Missing: "Studio" is the appearance editor and Dev Studio inspects pages; there is no code editor. |
| Images (Vision) in chat (4, 6, 8) | Medium | Missing. |
| Page assistant: translate selection, flashcards, compare pages, PDF (8) | Medium | Summaries, explain and translate modes exist; selection menu and compare/flashcards missing. |
| Memory/Energy/Battery saver as named controls (15) | Low | Eco mode and tab sleeping exist; battery is handled by "auto" effects. |
| Start page weather (13) | Low | Greeting, clock, search, quick links, favourites, recent, notes, to-do, calendar, focus timer, system, AI and workspaces widgets exist; weather is missing. |
| Sync between devices (14) | Medium | Missing; backup files and remote AI over a private network exist. |
| macOS build and real-device runs (17) | Medium | Windows installer built in CI; macOS not built on this branch; neither run on a real desktop. |
