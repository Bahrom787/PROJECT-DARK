# Performance

How Aether keeps its own cost down, how to measure it, and what was measured. The figures
here come from one machine and one run per scenario. They are not a comparison with Chrome
or any other browser: no such comparison has been run, so Aether makes no claim to be faster.

## What Aether does

- **Modes** (Performance Center, `aether://performance`): *Performance* never puts tabs to
  sleep; *Balanced* puts unused tabs to sleep after 30 minutes; *Eco* after 10 minutes, and it
  also stops taking tab pictures for the command palette. "Sleep tabs after" overrides the mode.
- **Tabs that never sleep**: the visible tab(s), tabs playing audio or video, tabs with a
  running download, and tabs with DevTools open. A sleeping tab keeps its place, title and
  back/forward history and loads again when opened. Sites are not told anything false about
  focus or visibility.
- **Visual effects quality**: Auto, High, Medium, Low, Off (Performance Center and Aether
  Studio). Auto resolves as follows, first match wins:
  1. the older "heavy effects" switch was turned off → Low;
  2. the system asks for less transparency → Low;
  3. WebGL has no graphics acceleration (blocked driver, virtual machine, acceleration turned
     off) → Low;
  4. Eco → Low; Performance → High;
  5. on battery → Medium; otherwise High.
  High runs the animated background at 30 fps and half resolution, Medium at 15 fps and 35%
  resolution, Low shows a still gradient and caps blur, Off removes blur and glass. The
  background animation stops completely (no animation frames) when paused, when the window is
  hidden, or when the quality has no animation; a single still frame stays on screen.
- **Performance Center tools**: memory and CPU of every process, start-up time, awake and
  sleeping tabs, playing media and downloads, the most demanding tabs with a per-tab Sleep
  button, "Sleep inactive tabs now", and pages that stopped responding (Close page) or crashed
  (Reload). Close page only acts on a page that Electron reported as unresponsive.

## Bug found and fixed in stage 7

The animated background created its WebGL context in an effect that depended on an inline
callback, so every re-render of the browser UI (every tab update) released the context and
built a new one. The released context stayed lost, the shader stopped and the gradient
fallback was shown. The context is now made once per canvas and props are read through refs;
`tests/e2e/performance.spec.ts` checks that the canvas and its context survive state updates.

A side effect worth knowing: with the shader actually running, a machine without graphics
acceleration paid for it in processor time (see "High effects" below). That is why Auto now
looks at `app.getGPUFeatureStatus().webgl` and keeps a still background when WebGL is drawn
in software.

## How to measure

```
npm run perf
```

This builds Aether and runs `tests/perf/scenarios.spec.ts` (`playwright.perf.config.ts`):
start-up time over three launches, then 1, 5, 10, 20 and 50 tabs of a local test article
(about 30 KB of text, an SVG and a small CSS animation; no network), and 10 tabs with the
assistant panel and split view open. Tabs are kept awake during the run. For each scenario it
records memory by process type, process count, CPU while idle (5 s), UI renderer CPU, state
updates sent while opening tabs, median tab switch time and UI frame rate while idle.

Environment variables: `AETHER_PERF_SIZES` (e.g. `1,10`), `AETHER_PERF_IDLE_MS`,
`AETHER_PERF_EFFECTS` (`auto`, `high`, `medium`, `low`, `off`), `AETHER_PERF_LABEL`,
`AETHER_PERF_OUT` (JSON file, default `perf-results.json`).

To compare two versions, check out the older commit in a separate worktree, build it, copy the
perf spec and config into it, and run both with the same settings on an otherwise idle machine.

## Results (2026-12-17)

Machine: Linux, 4 cores, 16 GB, virtual X display (Xvfb), **no graphics card: WebGL is drawn
in software** (`webgl: unavailable_software`). One run per scenario, so differences of a few
percent are within noise. CPU is the sum over Aether's processes; 100% is one core.

Before = commit 427da81 (end of stage 6). After = stage 7, effects on Auto (which resolves to
Low on this machine).

| Scenario | Memory before → after | Idle CPU before → after | Tab switch (median) before → after |
|---|---|---|---|
| 1 tab | 594 → 575 MB | 5.3 → 5.8% | – |
| 5 tabs | 996 → 991 MB | 7.4 → 7.9% | 20.7 → 23.3 ms |
| 10 tabs | 1470 → 1466 MB | 10.1 → 10.4% | 22.1 → 26.1 ms |
| 20 tabs | 2414 → 2424 MB | 14.3 → 14.3% | 24.7 → 26.4 ms |
| 50 tabs | 5321 → 5351 MB | 26.2 → 27.4% | 26.5 → 32.2 ms |
| 10 tabs + assistant + split | 1486 → 1480 MB | 10.3 → 8.0% | 27.3 → 24.4 ms |

Start-up (launch until the window was ready), three launches: before 723, 680, 601 ms; after
867, 693, 621 ms. The first launch of each run is the slowest (cold disk cache).

Reading: on this machine the default experience costs the same before and after, because
before the fix the shader was silently broken and showed the gradient, and after the fix Auto
chooses the still gradient on purpose. Most of the memory is the pages themselves (about
94 MB per tab of the test article); Aether's own processes (main, UI, GPU, network) stay
around 500 MB. Idle CPU grows by roughly 0.4% per awake tab, which is Chromium's per-process
overhead; sleeping tabs remove it.

### After the later stages (languages, backups, security fixes)

The same measurement on the same machine at commit d77895b (2026-12-17), effects on Auto. It
checks that the later work did not make things slower; it is not a comparison with other
browsers.

| Scenario | Memory | Idle CPU | Tab switch (median) |
|---|---|---|---|
| 1 tab | 576 MB | 3.6% | – |
| 5 tabs | 981 MB | 4.7% | 22.1 ms |
| 10 tabs | 1462 MB | 7.5% | 22.5 ms |
| 20 tabs | 2413 MB | 9.3% | 24.3 ms |
| 50 tabs | 5294 MB | 17.0% | 26.7 ms |
| 10 tabs + assistant + split | 1469 MB | 6.9% | 21.4 ms |

Start-up, three launches: 958, 654, 594 ms. The UI drew 61 frames per second at rest in every
scenario. Memory and tab switching match stage 7. Idle CPU came out lower, but this is one run
on a shared virtual machine, so take it as "no worse", not as an improvement.

### High effects on a machine without graphics acceleration

Same machine, effects forced to High (`AETHER_PERF_EFFECTS=high`):

| Scenario | Idle CPU | UI frames per second |
|---|---|---|
| 1 tab | 72.6% | 52 |
| 10 tabs | 80.4% | 51 |
| 10 tabs + assistant + split | 73.1% | 57 |

Almost all of it is the GPU process drawing the shader in software (about 71% at High, 43% at
Medium, 5% at Low in a separate check). On a computer with working graphics acceleration this
cost is expected to be far lower, but it has not been measured here: there is no GPU in this
environment. Run `npm run perf` on the target computer to get real numbers.

## Aether 2.0 (2026-12-19)

Same machine type as above (Linux, 4 cores, 15 GB, Xvfb, no graphics card), effects on Auto,
5-second idle samples, one run per scenario. Before = commit efe9753 (the code 2.0 started
from), built with the same `node_modules`, so only Aether's own code differs. After = the end of
stage 9.

| Scenario | Memory before → after | Aether's main process | Idle CPU before → after | Tab switch (median) |
|---|---|---|---|---|
| 1 tab | 590 → 591 MB | 190 → 189 MB | 4.9 → 5.2% | – |
| 10 tabs | 1463 → 1475 MB | 201 → 202 MB | 8.5 → 8.9% | 22.7 → 21.6 ms |
| 50 tabs | 5404 → 5393 MB | 245 → 246 MB | 22.0 → 21.5% | 29.2 → 28.6 ms |
| 10 tabs + assistant + split | 1488 → 1489 MB | 202 → 201 MB | 9.0 → 9.3% | 24.0 → 23.6 ms |

Start-up, three launches: before 983, 616, 713 ms; after 1136, 683, 591 ms (the first launch is
the cold one). The UI drew 61 frames per second at rest before and after.

**Found and fixed while measuring:** the first 2.0 run showed the main process 37–40 MB larger
in every scenario. PDF.js (bundled for the assistant's PDF text) was loaded at start. It now
loads with the first PDF the assistant reads, and the main process is back to its size before
2.0. The heavy parts of 2.0 (Monaco, about 7.5 MB; JSXGraph and math.js) were already in
chunks that load only with AI Studio and the Math Tutor.

Reading: within the noise of one run, 2.0 costs the same as before for browsing. Memory Saver
and Energy Saver lower these numbers when tabs sleep; they were not on during the run.

### Memory Saver and Energy Saver

- **Memory Saver** is the tab-sleeping setting under its own name: Automatic (the mode's value),
  5 and 15 minutes, 1 and 4 hours, or Never.
- **Energy Saver** (Off, Battery Saver = only on battery, Always on): effects Low, so the
  background is still and blur is capped; no tab pictures for the palette; inactive tabs sleep
  after 10 minutes at most, unless Memory Saver is set to Never. Battery Saver follows "on
  battery", not a battery percentage, which the main process cannot read.

## Aether 2.1: Benchmark Center (2026-12-20)

`aether://performance` now has a **Benchmark Center** that measures the browser in the app, on
the user's own computer, and keeps the last 20 runs there. It opens tabs with Aether's start
page (no network), so the numbers are about Aether and not about a website. Each figure is the
median of several samples; a step that could not be measured is shown as a dash with the reason.

| Step | How it is measured |
| --- | --- |
| Start-up | Process start until the window finished loading |
| Opening a tab | New tab created until its page finished loading (median of 5) |
| New tab first paint | The start page's own `first-contentful-paint` |
| Memory with 5, 10, 20 tabs | All Aether processes (Electron's working set) with the tabs open, and the increase per tab |
| Switching workspaces | Switch until the window drew two frames (needs a second workspace with a tab) |
| Animation smoothness | `requestAnimationFrame` times in the window for 3 seconds: frames per second, 95th percentile, frames over 33 ms |
| Applying a theme | Theme saved until the window changed its colours and drew two frames |
| Long-run stability (optional) | 40 tabs opened and closed: memory before and after, tab open time at the start and at the end |
| Mode comparison (optional) | The short set again in Standard, Gaming and Lite Mode; the settings are put back afterwards |

One run on the Linux test machine (Xeon 2.3 GHz, 4 cores, 16 GB, Xvfb, software graphics, so
effects are Low in every mode):

| Step | Result |
| --- | --- |
| Start-up | 327 ms |
| Opening a tab | 83 ms |
| New tab first paint | 480 ms |
| Memory with 5 / 10 / 20 tabs | 1,658 / 2,302 / 3,607 MB in all; 123–128 MB more per start-page tab |
| Switching workspaces | 62 ms |
| Animation smoothness | 59 fps, 95% of frames within 16.7 ms, 1 long frame |
| Applying a theme | 31 ms |

| Mode | Opening a tab | First paint | Frames per second | Long frames | Per tab |
| --- | --- | --- | --- | --- | --- |
| Standard | 91 ms | 512 ms | 59.5 | 0 | 124.9 MB |
| Gaming | 71 ms | 488 ms | 59 | 1 | 126.2 MB |
| Lite Mode | 84 ms | 488 ms | 59.5 | 0 | 126.7 MB |

Reading: on this machine the three modes are within the noise of each other, because software
graphics already forces Low effects everywhere. On a computer with a graphics card, Gaming and
Lite Mode switch off the animated background and blur, which is where they save the most; that
has not been measured here. Gaming also sleeps background tabs sooner and limits live tabs,
which the per-tab memory above does not show (the test tabs are opened and closed within
seconds). The start page paints about 0.4 s after it has loaded: it draws once its settings
and widgets arrive. That is worth a closer look in a later version.

The AI Benchmark below it sends every connection the same tasks with the same settings and
leaves out the connection's own system prompt and sampling values, so Magnitude and LM Studio
running the same model are compared on equal terms.

## Aether 2.3 (2026-12-23)

Same kind of machine (Linux VM, Xvfb, no graphics card), `npm run perf`, one run each. Before =
`main` at 5c71464 (2.2.0-beta.1), after = the 2.3 branch, both built with the same
`node_modules`. Raw results: `perf-before.json` and `perf-after.json` in the 2.3 report folder.

| Scenario | Memory before → after | Main process | Idle CPU | Tab switch (median) | UI frames/s at rest |
|---|---|---|---|---|---|
| 1 tab | 601 → 602 MB | 194 → 196 MB | 1.5 → 1.6% | – | 61 → 61 |
| 5 tabs | 1001 → 1005 MB | 201 → 201 MB | 2.9 → 2.5% | 19.7 → 18.9 ms | 61 → 61 |
| 10 tabs | 1503 → 1490 MB | 208 → 207 MB | 3.4 → 3.4% | 19.0 → 19.5 ms | 61 → 61 |
| 20 tabs | 2459 → 2456 MB | 218 → 217 MB | 4.7 → 4.7% | 20.0 → 19.8 ms | 61 → 61 |
| 50 tabs | 5434 → 5451 MB | 254 → 250 MB | 8.6 → 9.4% | 21.9 → 21.4 ms | 61 → 61 |
| 10 tabs + assistant + split | 1485 → 1494 MB | 207 → 207 MB | 3.8 → 4.0% | 19.7 → 20.3 ms | 61 → 61 |

Start-up, three launches: before 608, 392, 377 ms; after 611, 407, 399 ms.

Reading: browsing costs the same as 2.2 within the noise of one run. The 2.3 changes that
save work happen in situations these scenarios do not cover, and were checked by tests, not
measured:

- A slider dragged in Studio: changes made while one is on its way to the main process are
  merged, so fewer saves happen (in the unit test, four quick changes became two saves).
- Liquid Glass in the HUD: one capture at a time instead of one every 450 ms whatever happened,
  none while the window is in the background or effects are Low or Off (Lite, Battery Saver).
- Tabs in a call or a screen share are never put to sleep (protects them; it saves nothing).

Not measured: Windows or macOS, a real graphics card, the HUD on a heavy page, 125–200 % scaling.

## Aether 2.4.0-beta.2 (2026-12-26)

Same kind of machine (Linux VM with 4 processors, Xvfb, no graphics card). Before = `main` at
81b86f1 (2.4.0-beta.1), after = the beta.2 branch, both with the same `node_modules`. Three runs
each, taken in turns; every run is shown.

| Scenario | Memory before → after (MB) | Main process (MB) | Idle CPU (%) | Tab switch (ms) |
|---|---|---|---|---|
| 1 tab | 600, 603, 595 → 598, 593, 596 | 192–195 → 190–193 | 3.3, 3.5, 3.6 → 2.8, 3.5, 3.8 | – |
| 20 tabs | 2523, 2498, 2464 → 2505, 2474, 2457 | 214–217 → 215–217 | 8.7, 9.4, 9.3 → 9.3, 9.6, 9.3 | 24.5, 22.9, 22.4 → 23.8, 24.2, 23.8 |
| 10 tabs + assistant + split | 1495, 1485, 1489 → 1508, 1485, 1486 | 203–207 → 203–206 | 6.3, 6.9, 8.1 → 7.6, 7.6, 7.4 | 22.4, 23.0, 23.7 → 23.2, 23.0, 23.4 |

Start-up, nine launches: 570–606 ms before with one of 1088 (median 587), 561–672 ms after (median 621). Browsing
costs the same within the spread between runs: the screen assistant does nothing until it is used,
and it is off by default.

The screen assistant itself (`tests/perf/screen-assistant.spec.ts`, 15 pictures in a row, a stand-in
server that answers at once, so none of this is the model's time):

| Screen | Press → picture on show | Send → server has all of it | Request | Reading the text (on request) |
|---|---|---|---|---|
| 1440 × 900 | 766 ms (longest 809) | 194 ms (longest 223) | 327 KB | 5.3 s |
| 3840 × 2160 | 709 ms (longest 758) | 350 ms (longest 421) | 375 KB | 7.9 s |

The window is made anew for each press and destroyed afterwards, which is part of the 0.7 s; in
beta.1 it stayed for five minutes with the picture in it. After 15 pictures the main process took 223
and 285 MB (239 and 260 MB after the third), with the same number of processes, so pictures do not
pile up. The installer grows by about 12 MB for text recognition.

Not measured: Windows, macOS, a real graphics card, a real model.

## Limits

- No comparison with Chrome, Edge or other browsers has been run.
- Windows and macOS have not been measured.
- The test article is local and simple; real sites with heavy scripts, ads and video use far
  more memory and CPU.
