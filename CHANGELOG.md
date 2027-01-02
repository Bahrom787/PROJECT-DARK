# Changelog

All notable changes to Aether Browser are listed here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses semantic versioning.

## [Unreleased]

### Added
- **Aether for iPhone** (`ios/`, docs/IPHONE.ru.md): the same logic, AI, themes, languages, backup and
  sync with an interface made for a phone, over WebKit. Checked on the iPhone simulator only; it has
  not run on a real iPhone yet. Nothing changes in the desktop app.

### Fixed
- **Split view right after opening a tab** could leave the new tab out, and "Close split view" then did
  nothing.
- **Aether Shield** could let an advert or a tracker through when a page asked for it in the moment
  the page was opened.

## [2.4.0-beta.2] - not released yet

Fixes from a second audit of the AI Screen Assistant (docs/AUDIT_2.4.md has each point with its
test). Connections, keys, and the Magnitude and LM Studio integrations work as before. Checked on
Linux with one virtual monitor and stand-in servers; the unit tests run on Windows and macOS in CI
and the installers are built there. It has not been tried on a Windows or Mac desktop, with several
monitors, with a real model or with a real Magnitude.

### Changed
- **The screen assistant is off until you turn it on** in Settings → AI Screen Assistant, also after
  an update from beta.1. While it is off the keys are free and nothing is captured.
- **Every picture is shown before any model gets it**, also a model on this computer. You can send
  only a part of it and hide areas; hidden areas are painted black in the picture itself. An answer
  now takes one more press: Send.
- **Consent is for one picture and one exact address** (it was the server's origin). It ends when
  the address, the kind of connection, its key or the choice of connection changes, also while the
  picture waits behind another request. "Always send" is gone, and permissions given for it in
  beta.1 are deleted.
- **Explanations step by step come first**, with the answer after the steps. Short answers are one
  press away, and Settings can put them first.

### Added
- **Find text and personal details:** Aether reads the picture on this computer (Tesseract; Russian,
  English and Uzbek), suggests hiding addresses, phone and card numbers, passwords and keys, and
  shows the text for people who cannot see the picture. It works without the internet and adds about
  12 MB. It does not find everything, and formulas and tables are beyond it.
- **A line that says where the picture is:** taken at what time, not sent, waiting, being sent, sent
  to which address and when, broken off (the server may have it), or not delivered.
- Areas can be marked with the keyboard.

### Fixed
- **A monitor that is not connected** is no longer replaced by another one: nothing is captured until
  you pick a monitor in the window.
- **Turning the assistant off while a picture was being taken** no longer opens the window with it.
- **A monitor that took over the number of the chosen one** is not captured instead of it.
- **Ollama's cloud models** on another computer of the network are shown as going to the internet.
- **Stopping a request that waits behind another one** works at once, also in AI Chat and the HUD.
- **Pictures are overwritten in memory** when the window closes, and the window is destroyed; it used
  to stay hidden with the picture for up to five minutes.

## [2.4.0-beta.1] - not released yet

AI Screen Assistant. Built on 2.3.0-beta.1; connections, keys, the Magnitude and LM Studio
integrations and the AI HUD work as before. Checked on Linux with one virtual monitor and a
stand-in server; the unit tests run on Windows and macOS in CI and the installers are built there.
It has not been tried on a Windows or Mac desktop, with several monitors or with a real model.

### Added
- **AI Screen Assistant** (docs/AI_SCREEN_ASSISTANT.md): a system-wide shortcut (`Ctrl+Alt+Space`,
  `Ctrl+Shift+Space` on macOS) takes one picture of the screen, a model with vision reads it, and
  short answers with the numbers of the tasks appear in a small window of its own above every
  program, also above full screen. The same shortcut closes it. A second mode explains the answers
  for studying; questions about the same picture are possible.
- Choice of the captured monitor and of the monitor for the window; place, size, opacity, font and
  text size; a connection and model only for pictures of the screen.
- Pictures stay in memory and go to another computer only after the window has shown the picture
  and the server and the user agreed, once or always for that address. Keeping pictures on disk is
  off by default and set apart from the settings files.
- The macOS Screen Recording permission is checked, explained and linked.
- "Keep running when the browser window is closed" (off by default), with an icon in the
  notification area or the menu bar.

### Fixed
- **LM Studio models with vision** are recognised from the type LM Studio reports, also in AI Chat
  and the AI HUD.
- A server that refuses a picture because the model cannot read one now gives a clear message
  instead of its raw error.

### On purpose
The window is visible in screen sharing and recordings, and content a program protects from capture
stays black: Aether does not get around proctoring or capture restrictions.

## [2.3.0-beta.1] - not released yet

Intelligence & personalization. Built on 2.2.0-beta.1; the Magnitude and LM Studio integrations,
connection settings, addresses and keys work as before. Checked on Linux (typecheck, lint, unit
and end-to-end tests, before/after performance runs); the unit tests run on Windows and macOS in
CI and the installers are built there. Nothing in 2.3 has been tried on a Windows or Mac desktop,
with several monitors or at 125–200 % display scaling.

### Fixed
- **Studio background kinds:** switching from a picture to Solid now gives a colour (it kept the
  picture's file id, so Studio and the window showed different colours).
- **Quick appearance changes are no longer lost:** every page sends settings changes through one
  ordered queue that shows them at once and merges them while one is on its way; Studio and the
  other settings pages build changes from the current settings, not from what they rendered.
- **Liquid Glass captures** run one at a time and stop when effects are Low/Off or the window is
  in the background.
- **HUD drag:** a move cut off before the pointer is let go goes back and saves nothing.
- **Reasoning efforts and picture support** are read from the connection a mode really sends to.
- **Tabs in a call** (camera, microphone or screen given to the page) are never put to sleep.
- Found in the 2.3 review, all with tests where possible (docs/AUDIT_2.3.md): screen sharing is
  asked every time; prompts end when the tab goes to another page; the HUD may change only the
  AI section; the AI page reads only tabs of its own profile; page text can no longer forge the
  untrusted marker; per-page AI watches; older connection checks no longer overwrite newer ones;
  sync setup and disconnect wait for a running sync; AI Studio does not save through links out of
  the folder; chats opened meanwhile are not overwritten; bounded certificate cache; PDF
  downloads stop at the size limit; a failed benchmark ends.

### Added
- **AI HUD 2.0:** compact, standard and expanded sizes (and your own by the corner), a model menu
  for the connection the request goes to, copy for each answer, retry, export of the conversation
  as Markdown, and formulas written as `\( \)` and `\[ \]` rendered with KaTeX (everywhere
  Markdown is shown). The HUD keeps the page's keyboard as in 2.2; its shortcut is in Settings →
  Mouse & keyboard.
- **AI Control Center** (Settings): every connection with its state and where it runs (this
  computer, your network, the internet), the models each server lists with memory, pictures,
  reasoning efforts and context, the model for each task, Smart Model Routing, and this computer's
  memory and graphics card, with a link to the AI benchmark. Local and home-network servers are
  checked when it opens; internet servers only when you press Check. VRAM use is not shown: it is
  not reported reliably.
- **Smart Model Routing** (off by default): while a chat is on its default mode, math, code,
  "translate…" and pictures go to the fitting mode and the model chosen for it. A mode you pick
  wins; routing never sends a message to an internet server the chat was not using; the answer
  names the mode used.
- **Aether Studio 2.0:** Undo / Redo (Ctrl/Cmd+Z, Ctrl/Cmd+Shift+Z), the list of changes made
  while Studio is open, "Reset to default" under changed sliders, an AI HUD tab. The address bar
  and the menu always stay in the toolbar, whatever is saved, imported or changed.
- **AI Tab Organizer** (command palette → Organize tabs): groups by topic with the AI connection,
  or by site without it. The proposal is shown first, with names you can edit and groups you can
  leave out; groups are made only on Apply. Titles go to a connection off this computer only after
  you agree.

### Not in this version
Several windows and moving tabs between them, Web Panels, Picture-in-Picture controls of our own,
an AI PDF assistant and a Research mode with sources were in the 2.3 task but are not done; see
ROADMAP.md.

## [2.2.0-beta.1] - not released yet

Ambient AI HUD, built on the AI core and the Magnitude integration of 2.1.0, which are not
changed (connection settings, addresses, keys and the model list work as before). Checked on
Linux: typecheck, lint, unit tests and the end-to-end tests, including a test that types on a
page while the HUD streams an answer. On Windows and macOS the unit tests run in CI and the
installers are built there; the HUD has not been tried on a Windows or Mac desktop yet.

### Added
- **AI HUD over the page** (`Ctrl+Shift+A`, `Cmd+Shift+A` on macOS; the toolbar's sparkle
  button; the page context menu → AI HUD). A small window in the top right corner of the page,
  in its own native view: the page keeps its size and its tab, and keeps the keyboard, its
  focused field, its selection and its scroll position while the HUD shows and streams an
  answer. The HUD's input gets the keyboard only after a click or the shortcut, and after
  sending, the keyboard goes back to the page. Pin (stays when the tab changes), drag by the top
  bar, resize by the corner, full screen over the page area, Esc to close.
- **Quick actions:** explain the selection, translate it into the interface language, summarize
  the page, analyze code, explain study material (it explains the method and does not solve
  graded test questions), ask about the page; and your own request templates (Settings → AI
  HUD). Selected or page text is cleaned and wrapped as untrusted data exactly as in the side
  panel; for a server that is not on this computer, Aether asks before sending it.
- **Pictures (Vision):** attach part of the page (drag a frame over a formula, chart, picture or
  table), the visible page, an image file or a pasted image. Only when you press the button;
  nothing is recorded in the background. A model the server reports as text-only gets no
  picture buttons.
- **Reasoning effort in the HUD:** shows only the efforts the server lists for the selected model
  (Magnitude's `reasoning.supported_efforts`). `none`, `minimal` and `xhigh` appear only when the
  server lists them. An effort the model does not list is not sent.
- **Short answers** for the HUD and an optional token limit for HUD answers; time to first token
  and total time while the answer is written, then the server's own speed figures.
- **One chat across the HUD, the side panel and AI Chat:** "Continue in the side panel",
  "Continue in AI Chat" and "Continue in the AI HUD" move the chat, its mode and the answer
  being written. The answer goes on streaming without a second request. HUD chats are saved
  in the chat history like the others; connections and models are shared.
- **Look:** Liquid Glass (a blurred picture of the page under the HUD, refreshed about twice a
  second) and Minimal presets, or your own opacity, blur, corner radius, font, text size and
  colours; corner, size and place.

### Fixed
- A request with values of its own (an assistant mode with a temperature, for example) replaced
  the connection's other values with empty ones: its system prompt, token limit and reasoning
  effort were not sent. Now only the values the request sets replace the connection's.

## [2.1.0] - not released yet

Built in six stages from the Aether 2.1 specification, after studying Klever Browser. Klever's
own code has no licence, so only ideas were taken; no code, logo, graphics or layout was copied
(see [docs/AUDIT_2.1.md](docs/AUDIT_2.1.md)). The app was run and the end-to-end tests pass on
Linux. On Windows and macOS the unit tests pass in CI and the installers build there with the
Electron fuses checked, but the app has not been run on a Windows or Mac desktop yet.

### Added
- **Browser modes:** Standard, Gaming, Productivity, Study, Coding and Battery Saver, each with
  its own look and performance settings that it keeps. `Ctrl+Shift+G` turns Gaming on and off.
  Gaming lowers effects, puts background tabs to sleep sooner, limits live tabs, shows Aether's
  own RAM and CPU in the toolbar and offers to stop a local AI answer. It never closes other
  programs and changes nothing on the sites you open.
- **Lite Mode:** one switch for no animations, low effects, fewer live tabs and widgets that
  refresh five times less often.
- **Memory Manager:** Disabled, Balanced, Aggressive or Custom; a limit on live tabs; site
  exceptions; "keep awake" per tab; low-memory behaviour. Tabs in a call, playing media,
  downloading, writing an AI answer or holding typed text are never put to sleep.
- **Contour Engine** in Aether Studio: presets (None, Soft, Neon, Gradient, Glass, Minimal,
  Floating, Custom) and settings per element (window, sidebar, address bar, active tab, other
  tabs, buttons, AI panel, start page, widgets, menus).
- **Clock & Widget Center:** eight clock faces (analogue, digital, flip, OLED, glass, neon,
  world, focus) with time zones and 12/24 h; a widget panel (`Ctrl+Alt+W`) with clock,
  calendar, pomodoro, stopwatch, note, to-do, weather, Aether's RAM and CPU, system memory, AI
  status and speed. VRAM shows only when the system reports it.
- **Quick Access:** sites pinned in the sidebar or above the tabs, with groups; open in a tab,
  a new tab, split view or a workspace. Sites keep their own embedding rules.
- **Aether Shield:** blocks ad and tracker domains from EasyList and EasyPrivacy (CC BY-SA 3.0,
  bundled with attribution, updated on request), per-site modes, your own rules, a counter in
  the address bar. Never blocks the page you open, never changes Chromium's security settings,
  and does not catch every ad.
- **Download Center:** categories, a folder picker, a notice when a download finishes that shows
  the file in its folder and never opens it.
- **Mouse actions for tabs:** double click, middle click and double click on empty space, with
  warnings when a shortcut is one Windows, macOS or Linux already uses.
- **Benchmark Center** (`aether://performance`): start-up, tab open, new tab first paint,
  memory with 5/10/20 tabs, workspace switch, frame smoothness, theme apply, an optional long
  run, and a comparison of Standard, Gaming and Lite Mode. Settings it changes are put back.
- **Portable Edition for Windows:** the portable `.exe` keeps its profile in `Aether Data` next
  to it. Nothing is built in: no API keys, no models.
- New built-in theme "Arena (Gaming)".

### Changed
- "Find previous" is `Shift+F3` on Windows and Linux, because `Ctrl+Shift+G` is now Gaming.
- The AI Benchmark leaves out each connection's own system prompt and sampling settings (top P,
  top K, repeat penalty, stop words, seed, reasoning effort), so two connections such as
  Magnitude and LM Studio get exactly the same requests.
- "Keyboard shortcuts" in Settings is now "Mouse & keyboard".
- Version 2.1.0.

### Fixed
- Floating panels styled with the glass rim (the start page's Customize panel, the History
  menu, the Shield panel) were pulled into the page flow, because `.rim` set
  `position: relative` after Tailwind's `fixed` and `absolute`.
- Opening a workspace whose tabs were all opened in the background added an empty tab.
- A saved API key that cannot be decrypted (for example in a portable copy on another PC) was
  shown as saved; it now counts as missing and is asked for again.

### Development
- The portable data folder is joined with Windows path rules, so its unit test gives the same
  result on Linux, macOS and Windows (it failed on the Windows CI runner).
- The AI Studio end-to-end test clicks the preview's button only after the frame has finished
  loading; before, a click could land before `app.js` had attached its listener.
- CI keeps the built apps for 7 days instead of 14. Pull requests still build the apps and check
  their fuses but no longer upload them, because the same code is built again on `main` after
  the merge. Changes to Markdown and `docs/` only start no CI run.
- The Release workflow attaches the installers straight to a draft pre-release instead of
  passing them through Actions artifacts, writes their SHA-256, checks that the macOS disk
  images open, then downloads every file again and checks it against `SHA256SUMS.txt`.
- New guides in Russian: code signing for Windows and macOS (`docs/CODE_SIGNING.ru.md`) and a
  manual test checklist (`docs/MANUAL_TEST_CHECKLIST.ru.md`).

## [2.0.0] - not released yet

Built in nine stages from the Aether 2.0 specification. Problems found on the way are listed in
[docs/AUDIT_2.0.md](docs/AUDIT_2.0.md). No real AI model was run: every AI feature was tested
against stand-in servers (Mock API).

### Added
- **AI providers:** Magnitude (`http://127.0.0.1:10100/inference/v1`, model details, its own
  speed measurements, its error codes) and DeepSeek, beside LM Studio, Ollama, OpenAI,
  Anthropic, Gemini, OpenRouter and OpenAI-compatible servers. Provider icons. Top K and
  reasoning effort where the server accepts them; streaming can be turned off.
- **AI modes with their own connection and model:** Fast, Balanced, Deep thinking, Math, Coding,
  Vision and more; pictures in chat for Vision models.
- **AI Performance Center:** prompt and generation speed measured separately, time to first
  token, tokens, context used, a history, the computer's RAM and GPU name (VRAM shown as not
  available), and the **AI Benchmark** with 12 checked tasks, saved locally.
- **AI Math Tutor** (`aether://math`) with a restricted math.js engine that checks roots,
  domains, intervals, periodic solutions and derivatives, and JSXGraph graphs.
- **AI Studio** (`aether://code`) with Monaco, a sandboxed preview (`aether://preview`), an
  assistant for explaining, finding bugs, refactoring and generating, side-by-side review and
  undo of every change, local folders opened only when picked, export.
- **Page assistant:** PDF text, terms, flashcards, tables, comparing pages, questions about a page.
- **Typed-text protection:** closing a tab, the window, quitting or removing a workspace asks
  first when a page holds text you typed; such tabs never sleep.
- **Workspaces:** templates Personal, Study, Coding, Work, Research, Reading, Projects; each
  workspace's own AI connection and mode, new-tab page and tab layout. Group colours.
- **Fullscreen:** an Exit fullscreen button and hint in window fullscreen; preset hotkeys work.
- **Energy Saver** (always, or on battery only = Battery Saver) and the Memory Saver label.
- **Weather** on the start page (Open-Meteo, for a place you type).
- **Sync between computers** through a shared folder, encrypted with a passphrase
  (AES-256-GCM, scrypt), without an account ([docs/SYNC.md](docs/SYNC.md)).
- A crash log with secrets removed (`crash.log` in the profile folder).
- Docs: AI_PROVIDERS.md, MAGNITUDE_SETUP.md, SYNC.md, AUDIT_2.0.md.

### Fixed
- 21 problems from the first audit, among them: closing the main window with a site popup open
  left the app running; a crashed tab's view stayed behind; Pure mode came back after F11;
  moving the active tab left an empty workspace; changing a workspace's profile mixed cookies;
  `mailto:` and app links did nothing; downloads could overwrite each other's file name; a
  second launch opened the database before taking the single-instance lock.
- 16 problems from the stage 7 review, among them: sleeping a tab by hand skipped the download
  check; pausing the focus timer reset it; the shareable theme file listed visited sites; a
  theme's own blur and corners were ignored.

### Changed
- Electron 45.7.0 → 45.8.2. Build tools: `tar` and `semver` forced to fixed versions;
  `dompurify` (pulled in by Monaco) forced to 3.5.1.
- Version 2.0.0.

## Before 2.0 (unreleased work on 0.1.0)

### Added
- Interface languages: Russian and Uzbek (Latin script) besides English, or "Match the system"
  (Settings → General → Language). Every browser page, menu, dialog, notice and AI message is
  translated; dates and numbers follow the language without needing Chromium's locale data.
- Backup and restore (Settings → Backup, import & reset): pick settings, themes, shortcuts, AI
  modes and connections, workspaces and bookmarks, save them to one file, preview a file before
  restoring and choose which parts to restore. API keys and tokens are never written to the file
  and are stripped from files on import. A restore merges and adds; it removes nothing, and
  "Undo restore" puts back the settings as they were before.
- Electron fuses for packaged builds: no `ELECTRON_RUN_AS_NODE`, no `NODE_OPTIONS`, no
  `--inspect`, the app loads only from its own ASAR archive with integrity checks, and cookies
  are encrypted. `npm run check:fuses` checks the built apps, in CI and in the release workflow.
- CI runs the unit tests on Windows and macOS as well as Linux.
- Documentation: docs/AI_SETUP.md, docs/PLATFORMS.md, docs/TROUBLESHOOTING.md, docs/RELEASING.md,
  docs/SECURITY_AUDIT.md, CONTRIBUTING.md, SECURITY.md, ROADMAP.md, LICENSE, CLAUDE.md, and real
  screenshots in the README.
- Extensions panel (Ctrl+Shift+X / ⌘⇧X and the command palette): a floating panel over the
  page that opens extension popups and options pages in every interface mode, Immersive, Pure
  and Custom included, without leaving full screen. It does not move focus from the page.
- Extensions now show their localized name, description and icon.
- A sample MV3 extension in `tests/fixtures` and an end-to-end test that records which
  `chrome.*` APIs its popup can use.
- A "Local" connection badge for plain `http://` pages on this computer (`localhost`,
  `127.0.0.1`, `::1`), which are neither secure nor a risk on the network.
- History search can be limited to a date range.
- LM Studio and other local servers: a live connection status in the assistant and in
  Settings, which re-checks and reconnects by itself while the assistant is open; the model
  list comes from the server, with LM Studio's quantization and load state when available, and
  the loaded model is selected when none is chosen; "Find LM Studio or Ollama on this computer"
  checks the usual local ports only; an optional encrypted API token for local servers.
- Per-provider sampling parameters (temperature, top P, max tokens, stop sequences, seed,
  repeat penalty, extra system prompt), a context length used to keep long conversations within
  the model's context, and connect, first-token and pause time limits.
- Reasoning from models such as Qwen3 is folded under "Reasoning" and left out of later turns.
- Under each answer: time to first token, total time and, when the server reports them, tokens
  and tokens per second.
- docs/LM_STUDIO_SETUP.md.
- Remote AI servers on a private network: plain `http://` is accepted for LAN and VPN addresses
  (Tailscale `100.64.0.0/10` and `*.ts.net`, RFC 1918, IPv6 unique-local, `.local`, `.lan`),
  and the assistant shows whether a server is on this computer, a private network or the
  internet. docs/REMOTE_AI_SETUP.md explains Tailscale Serve, which keeps LM Studio off the
  network and the internet.
- AI chat (stage 4), in the side panel, on its own page `aether://ai` (View → AI Chat, or
  "Open in a tab" in the panel) and beside a page in split view:
  - saved chats per profile with search, rename, pin, folders, delete, and export to Markdown
    or plain text;
  - answers rendered as Markdown with tables, formulas (KaTeX) and highlighted code with
    "Copy code"; copy, edit and resend, regenerate and delete for each message; a timer while
    an answer is generated, and Stop;
  - modes: General, Coding, Study, Research, Summarize, and Translate to Russian, English or
    Uzbek, plus your own modes (from scratch or from a preset) and a default mode;
  - the current page or another open tab, and up to five text files (button, paste or
    drag and drop), attached with a preview of exactly what will be sent, with card numbers,
    keys and passwords removed and a warning for text that tries to instruct the AI;
  - connection templates: this computer, home computer over a private network, LM Studio,
    Ollama, llama.cpp, OpenRouter, OpenAI, Anthropic, Gemini and a custom server;
  - model parameters in Settings → Connections, with suggested values for a local 30B model
    (context 8192, temperature 0.3) and "Reset to server defaults";
  - an AI performance view: active and waiting requests, server latency, average time to
    first token and speed, errors, and the last requests. It does not show GPU or memory use,
    which the server API does not report.
  - "AETHER Intelligence" in the page menu: explain, explain code, summarize or translate
    (Russian, English, Uzbek) the selection, and explain, summarize, list key ideas, make study
    notes or analyze documentation for the whole page. The prompt and the selection or page are
    put in the assistant with the usual preview; nothing is sent until you press Send. On
    `aether://ai` several tabs can be attached to one message to compare them;
  - each connection shows when it last worked, also after a restart, and when it is down the
    assistant offers your other connections (paid services marked) without switching by itself.
- The side panel can be resized by dragging its edge or with the arrow keys; double-click
  resets it.
- Dev Studio (the developer panel, renamed from Developer Mode): a Console section with the
  page's errors and warnings since it loaded; a Speed section with LCP, FCP, CLS, DOM size,
  JavaScript memory and transfer by resource type; visual comparison of the visible area before
  and after a change, with changed pixels in red; responsive design mode that shrinks a large
  emulated screen to fit the window; phone, tablet and desktop sizes side by side in split
  view; the page's colour palette; a WCAG contrast checker; Open Graph, Twitter card, canonical,
  robots, manifest and icon tags with a link preview. "Explain with AI" on console messages,
  speed figures and accessibility findings opens the assistant with them attached; nothing is
  sent until you press Send. Network requests stay in the standard DevTools.
- Reader mode (Ctrl+Alt+R / ⌘⌥R, the book button in the toolbar, or "Open in reader mode" in the
  page menu): the article without navigation and ads, with text size, font, line height, width
  and light, dark or sepia colours; contents from the headings; search in the article;
  notes; "Save offline" into a reading list at `aether://reader/`; a bookmark of the original
  page; Focus, which hides the interface with Immersive mode and brings it back; and Summarize,
  Key ideas or Translate (Russian, English, Uzbek) with your AI connection, which attach the
  article to the assistant and wait for you to press Send. The reader reads only what the page
  already shows you; pages that ask not to be archived (robots `noarchive`) are not saved.
- Media Center (Ctrl+Alt+M / ⌘⌥M, Tools menu, or the music button that shows in the toolbar
  while a tab plays): every tab that played audio or video, with the title and artist the page
  gives through the Media Session API, play and pause, position, volume, tab mute,
  picture-in-picture and a button to go to the tab. The controls act on the page's own player
  in the main frame, the way its own buttons would; pages that turn picture-in-picture off keep
  it off, and protected (DRM) streams are not touched beyond play, pause and volume. Artwork is
  shown only from https addresses. Players inside frames from other sites are not listed.
- Bookmarks: Favorites, tags (shown in the side list and found by search), sorting by name,
  date or address, import from a bookmarks.html file exported by Chrome, Edge, Firefox or
  Safari (into a new "Imported" folder, web addresses only), export to bookmarks.html, and
  "Find duplicates", which keeps the oldest bookmark of each page with the tags of the others.
- History: a date filter (today, yesterday, last 7 or 30 days, or chosen dates), "Group by
  site", and the number of visits of each page.
- Downloads: time left next to the speed; a warning on files that can run programs (installers,
  scripts, apps), which open only after a second confirmation; a note when a file came over
  plain http from another computer, and when it was saved under a new name because the name
  was taken; a button that opens the downloads folder.
- Spaces: new workspaces from templates (Development, Study, Work, Reading, Projects, Personal);
  save a workspace's tabs as a set, or archive the workspace (its tabs are kept as a set and it
  closes); search saved sets by name, page title or address; open a set again as a workspace in
  the profile it was saved from (only its first tab loads, the rest wait asleep); export all
  spaces and saved sets to a JSON file and import them back as saved sets. Only addresses,
  titles and pins are kept: cookies and logins stay in the profile's own session.
- Tabs: the command palette can search the text of the open tabs when you ask for it (pages
  that are asleep are not woken or searched); picking a result opens the tab with the words
  highlighted. The palette shows a preview of the selected tab, taken when you last left it;
  previews stay in memory and are dropped when the tab navigates or closes.
- Themes: eight new presets (Ocean, Graphite, Emerald, Frost, Sunset, Monochrome, Paper, Liquid
  Crystal) next to the twelve that were there; the gallery in Aether Studio filters by dark,
  light, both or your own themes and finds a theme by name. A test checks that body text has at
  least 7:1 contrast on every built-in theme.
- Start page: four new widgets (Continue: recently closed tabs, which come back with their
  history, and archived workspaces; Workspaces; AI server, showing the state Aether last saw
  for the active connection with "Check now"; Local projects from Dev Studio) and a minimal
  mode with only the search box. The widget layout is kept while minimal mode is on.
- Extensions page: each extension shows its icon, version, author, API permissions and site
  access (host permissions and content script matches), and lists, in plain words, the
  permissions and manifest keys that Electron does not provide (for example context menus,
  notifications or a side panel) or does not document. Extensions can be turned off and on
  without removing them, pinned to the toolbar (the button opens the popup in the extensions
  panel), opened on their options page, searched, and removed (the folder stays on disk).
  A folder that no longer loads stays in the list with the reason. An "Extensions" toolbar
  button can be added in Aether Studio.
- Visual effects quality: Auto, High, Medium, Low and Off, in the Performance Center and Aether
  Studio. Auto follows the performance mode, battery power, the system's reduced transparency
  and motion settings, and whether WebGL has graphics acceleration; without it the background
  stays still, because the animated shader would otherwise be drawn by the processor.
- Performance Center: start-up time, awake and sleeping tabs, playing media and downloads,
  the most demanding tabs with a Sleep button, "Sleep inactive tabs now", and pages that stopped
  responding (Close page) or crashed (Reload). Tab pictures for the command palette are not
  taken in Eco mode.
- `npm run perf`: reproducible measurements of start-up, memory, CPU, tab switching and UI frame
  rate with 1, 5, 10, 20 and 50 tabs and with the assistant and split view open; method and
  results in docs/PERFORMANCE.md.
- Database schema v4: a table for saved articles, per profile. The database is copied to
  `aether.db.backup-v3` before the upgrade.
- Database schema v5: bookmark tags and favorites, and a table for saved tab sets. The database
  is copied to `aether.db.backup-v4` before the upgrade; existing bookmarks keep everything they
  had and start with no tags.

### Security
- A security audit found ten problems, all fixed (details in docs/SECURITY_AUDIT.md):
  - AI keys are bound to the server they were saved for and are not sent to a new address;
    existing keys are bound to their current server at start-up, and none are deleted.
  - Links to dangerous external schemes (for example `ms-msdt:`, `search-ms:`, `file:`) are
    refused; other external apps are asked about per scheme.
  - More file types count as able to run programs and get a download warning.
  - The error page and the JSON viewer get no bridge to the browser.
  - `AETHER_DEBUG` no longer logs typed keys.
  - Pages cannot change the extension list or move the downloads folder.
  - Fewer internal pages can reach each sensitive channel.
  - The context menu opens only http(s) links from web pages.
  - Packaged builds ignore `ELECTRON_RENDERER_URL`.
  - Websites must ask before reading the layout of all screens (`window-management`).

### Changed
- macOS 13 Ventura is now the minimum (Electron 44 dropped macOS 12), and electron-builder
  writes it into the app.
- History, address bar suggestions, top sites, bookmarks and site permissions now belong to a
  profile, like cookies and cache already did. The database moves to schema version 2 on first
  start: everything already saved goes to the Default profile, and a copy of the old database is
  kept next to it as `aether.db.backup-v1`. A database from a newer Aether is refused instead
  of being changed.
- Moving a tab to a workspace with another profile reopens the page in that profile's session,
  with its back and forward history, instead of keeping the old profile's cookies.

- Requests to the same AI server now run one after another instead of in parallel.
- Only loopback addresses count as "this computer": `.local` names used to skip the question
  before page text was sent, though they are other computers on the network. Aether now asks
  before page text goes to any server that is not on this computer.
- An AI server address with a user name or password in it is refused.
- The database moves to schema version 3 for saved chats (copy kept as `aether.db.backup-v2`).
- "Providers" in Settings is now "Connections".
- Only `aether://ai` can use the chat channels; key management is limited to `aether://ai` and
  `aether://settings`. A streamed answer goes only to the page that asked for it.
- LM Studio and Ollama default to `127.0.0.1` instead of `localhost`, which could resolve to
  IPv6 and look like a stopped server.
- AI errors name the cause and the next step: server not running, no model loaded, model not
  found, out of memory, context too long, token needed, time limit reached.

### Fixed
- AI with LM Studio: an address typed without `/v1` (as LM Studio shows it, `http://127.0.0.1:1234`) made every answer come back blank while the panel said "Connected". Aether now adds `/v1` once to an OpenAI-style address that has no path, counts a server as connected only when it returns a real model list, and shows a clear error instead of a blank answer when a server answers without a reply.
- A profile database from a newer version of Aether is now left byte for byte as it was and released at once; before, it was switched to WAL mode and kept open, which on Windows left the file locked.
- Unit tests that compared file paths with forward slashes now pass on Windows (found by the first Windows build).
- The options button on the Extensions page did nothing: its request was refused. It now opens
  the extension's options page in the extensions panel.
- The old "Export all settings" and "Import settings" buttons only covered appearance; they are
  now called "Export appearance to a file" and "Import appearance from a file".
- An AI error message had a stray capital letter ("or Pick another model").
- "Remove duplicates" in Bookmarks could keep the newer copy when both were imported at the same
  moment; it now always keeps the one added first.
- The profile picked for a workspace in Settings was not saved.
- A tab playing a video with the sound off could be put to sleep in the background, which
  stopped the video.
- A reopened closed tab lost its back and forward history.
- A muted tab played sound again after it slept and woke.
- A tab whose page crashed and was reloaded went back to sleep at once, because the event from
  the old, destroyed page was applied to the new one.
- A tab that went to sleep twice before waking lost its history.
- Look-alike hosts such as `localhost.evil.example` were shown as safe local pages.
- The address bar showed the internal error page instead of the address that failed, and a
  failed load replaced the connection state with "internal".
- More certificate and TLS failures (for example a revoked or mismatched certificate) are shown
  as certificate errors instead of a generic load error.
- A page that stops responding shows one dialog, not one per hang event.
- The animated background released and rebuilt its WebGL context on every browser update, which
  stopped the shader and left the gradient fallback. Its animation loop now also stops fully
  while paused or hidden instead of scheduling frames.

## [0.1.0] - 2026-12-16

First development version. Nothing has been released yet.

### Added
- Electron 45 browser shell with tabs as `WebContentsView`s, an address bar with suggestions,
  history, bookmarks with folders, downloads, find in page, zoom, printing, PDF viewing,
  context menus, per-site permissions, cookies and cache, session restore and DevTools.
- Interface modes: Standard, Compact, Immersive, Pure and Custom presets, separate from window
  and page full screen, with a guaranteed way out.
- Aether Studio with 12 built-in themes, custom themes, layouts, toolbar editing, backgrounds,
  saved looks and JSON import/export.
- Bento start page with movable, resizable widgets.
- Workspaces, profiles with isolated sessions, tab groups, split view and the command palette
  with rebindable shortcuts.
- Developer mode tools and an AI sidebar for OpenRouter, OpenAI, Anthropic, Gemini, Ollama,
  LM Studio and OpenAI-compatible servers, with keys kept in the system keychain.
- Sleeping tabs, performance modes, tab crash recovery and a performance page.
- Opt-in update checks through electron-updater.
- Unit tests (Vitest), end-to-end tests (Playwright for Electron), ESLint rules that block
  turning off Chromium's protections, packaging config for Windows and macOS, and CI.
