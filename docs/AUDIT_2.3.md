# Aether 2.3 audit (2026-12-23)

Start: `main` at 5c71464 (2.2.0-beta.1). Every problem below has a regression test that was
written together with the fix. "Unit" tests run in `npx vitest run`, "E2E" in the real app
under Playwright (Linux, Xvfb). Nothing here was tried on a Windows or Mac desktop.

## Problems named in the task

| # | Problem | What went wrong | Fix | Test |
|---|---|---|---|---|
| A1 | Background kinds in Studio | Switching from a picture to Solid kept the file id as the "colour": Studio showed `#101318`, the window showed the theme colour. The new tab page had the same switch. | `switchBackground()` (shared/studio.ts) gives every kind a fitting value; used by Studio and the new tab page. | Unit `audit-2.3 › background kinds`, E2E `look-widgets › 2.3 Studio` |
| A2 | Quick appearance changes overwrote each other | Studio built changes from what it had rendered (`{...bg, ...patch}`, `replace('appearance', {...a, ...})`): a change made before the page re-rendered was sent back with the older value. Each slider step also went to the main process and to disk on its own, and the slider jumped back between steps. | One ordered queue for every page's settings changes (shared/settings-queue.ts): changes are shown at once, sent one at a time in order, merged while one is on its way, and shown on top of settings that arrive from elsewhere. Studio, Contours, the HUD settings, AI modes, Quick Access and the widget panel now send only what changed, or build from the settings at the moment of the change. | Unit `audit-2.3 › settings queue` (5 cases), E2E `look-widgets › 2.3 Studio` |
| A3 | Liquid Glass captures overlapped | `Hud.tsx` asked for a new capture every 450 ms whether the last one had come back or not; on a slow page they piled up, and an older picture could replace a newer one. | `backdropLoop()` asks for the next capture only after the last arrived and shows nothing after it stops; the main process also runs one capture at a time. Since 2.3 no captures at all with effects Low/Off or while the window is in the background. | Unit `audit-2.3 › Liquid Glass captures` |
| A4 | Interrupted HUD move | No `pointercancel`/`lostpointercapture`; `hide()` dropped the drag but kept the temporary place, so the HUD stayed where a cut-off drag left it and that place could be saved later. | `HudDragSession` (shared/hud.ts): a new `cancel` phase, sent when the pointer is lost; hiding, full screen, closing and a new drag drop the temporary place; only a normal "let go" saves. | Unit `audit-2.3 › moving the HUD` (4), E2E `hud › 2.3 size buttons…` |
| A5 | Model abilities with a mode on another connection | The HUD and the chat read reasoning efforts and picture support only from the active connection; with a mode sending to another one, the effort menu vanished and pictures were never refused up front. | `useTargetStatus()` reads the status of the connection the request goes to (a one-time check for servers on this computer or the private network; only what is already known for internet servers). | Unit `audit-2.3 › model abilities` |
| A6 | Tabs in a call could sleep | The call check only looked for a `<video>`/`<audio>` with a live stream in the top frame: a call with the camera off, in an embedded frame, or a screen share without preview was missed; `capturing` was never set. | `CaptureTracker`: a page given the camera, microphone or screen counts as in a call until it loads another page or closes; used by the sleep planner and `sleepBlocker` ('call'). Downloads already blocked sleep and still do. | Unit `audit-2.3 › tabs in a call…`, `permissions › screen sharing` |

## Found in the review of the other modules

| # | Problem | Fix | Test |
|---|---|---|---|
| B1 | Ticking "remember" on a screen-share prompt let the site start a whole-screen capture on any later click with no question (Windows, Linux). | Screen sharing is asked every time; the bar shows no "remember" for it. | Unit `permissions › screen sharing` |
| B2 | A permission prompt stayed after its tab went to another site, so "Allow" could be given to the wrong site. | Prompts are cancelled when the tab navigates. | covered by the existing prompt tests and B1's handler test |
| B3 | The HUD (model output over any page) could replace any settings section. | The HUD may replace only the AI section. | E2E `hud › 2.3 …` |
| B4 | `ai:pageContent` read tabs of other profiles. | An internal page reads only tabs of its own profile. | — (code review; one-line check) |
| B5 | Page text could forge the untrusted fence's end marker with two spaces, a tab, a no-break space or a zero-width character; titles and file names with new lines sat outside it. | `neutralizeMarkers()`; header values on one line. | Unit `audit-2.3 › untrusted page text` |
| B6 | One AI watch for the whole browser: closing the assistant in one place stopped the checks everywhere. | Watches per page. | Unit `ai-client › watching from several pages` |
| B7 | An older, slower connection check could overwrite a newer one; after switching connections the old status could show and its model be saved into the new connection. | Per-provider check sequence; the page ignores answers for a connection it no longer shows. | — (logic in client.ts and useConnection.ts) |
| B8 | Sync: disconnecting or setting up during a sync let that sync write the device file and settings back. | Setup and disconnect wait for a running sync. | — |
| B9 | AI Studio saves followed symbolic links out of the project folder. | `staysInside()` resolves links. | Unit `code-studio › saving through a link` |
| B10 | Opening a saved chat, or attaching a page, could land in a chat opened or started meanwhile. | Both check that the chat is still the same. | — |
| B11 | Certificate summaries kept for every host forever, across profiles. | Per profile, at most 400. | — |
| B12 | A PDF without a length was read whole into memory before the size check. | `readLimited()` stops at the limit. | Unit `audit-2.3 › reading a PDF` |
| B13 | A benchmark that failed midway stayed "running" for good; removed connections were re-checked every minute. | Fixed in ai-manager.ts and client.ts. | — |

Not changed (noted for later): `ai:follow` lets the AI page or the HUD take over any running
request id without an owner check (both are browser surfaces, not web pages).
