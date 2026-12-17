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

## Limits

- No comparison with Chrome, Edge or other browsers has been run.
- Windows and macOS have not been measured.
- The test article is local and simple; real sites with heavy scripts, ads and video use far
  more memory and CPU.
