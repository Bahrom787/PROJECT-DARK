# Development

## Requirements

- Node.js 22.12 or later and npm.
- Windows 10 or later (64-bit), macOS 13 Ventura or later, or a Linux desktop to run the app.
  See [docs/PLATFORMS.md](docs/PLATFORMS.md).
- To package for Windows, build on Windows; for macOS (DMG, Universal), build on macOS.

## Everyday commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts Aether with hot reload for the UI and internal pages. |
| `npm run build` | Builds main, preloads and renderer into `out/`. |
| `npm start` | Runs the built app. |
| `npm run typecheck` | TypeScript for both the Node and web sides. |
| `npm run lint` | ESLint, including rules that forbid turning off Chromium protections. |
| `npm test` | Unit tests with Vitest (`tests/unit`). |
| `npm run test:e2e` | Builds, then drives the real app with Playwright (`tests/e2e`). |
| `npm run test:all` | All of the above in order. |
| `npm run dist:win` / `dist:mac` / `dist:linux` | Installers in `release/<version>/`. |
| `npm run dist:dir` | An unpacked app for a quick smoke test. |
| `npm run check:fuses` | After a `dist` build: checks the Electron fuses of every built app in `release/`. |
| `npm run perf` | Builds, then measures start-up, memory, CPU, tab switching and frame rate. See [docs/PERFORMANCE.md](docs/PERFORMANCE.md). |

Set `AETHER_DEBUG=1` to print layout, navigation and console messages from the main process.
It never prints typed keys or API keys.

## Translations

The interface is in English, Russian and Uzbek (Latin script, with ʻ U+02BB and ʼ U+02BC).
Write English text in the code with `t('…')` (or `msg('…')` for text defined outside a
component, translated later) and add the same key to the matching files in
`src/shared/i18n/ru/` and `src/shared/i18n/uz/`. Plurals use `tp(n, one, other)`. Text sent to a
model stays in English. `tests/unit/i18n.test.ts` fails when a translation is missing, loses a placeholder or is
translated differently in different areas.

## End-to-end tests

The tests start the built app with a fresh temporary profile. Keyboard shortcuts are handled
in the main process (`before-input-event`), which synthetic DevTools key events do not reach,
so the palette test sends a real key press with `xdotool` on Linux and falls back to running
the command by id elsewhere. The test records which path it used as an annotation.

On Linux without a display:

```bash
xvfb-run -a -s "-screen 0 1440x900x24" npx playwright test
```

Never add `--no-sandbox` to make a test pass. If Chromium's sandbox cannot start on a CI runner
(Ubuntu 24.04 restricts user namespaces through AppArmor), lift the runner's restriction the
way `.github/workflows/ci.yml` does.

## Continuous integration

- `ci.yml` runs on pushes to `main` and on pull requests: typecheck, lint, unit tests, build
  and end-to-end tests on Ubuntu; typecheck and unit tests on Windows and macOS; then unsigned
  Windows (x64, ARM64) and macOS packages, whose Electron fuses are checked. The packages are
  kept as workflow artifacts only when the workflow is started by hand (Actions → CI → Run
  workflow); installers for testing come from `release.yml`. A commit message with `[skip ci]`
  skips it.
- `release.yml` runs only when started by hand. It builds installers and attaches them to a
  draft GitHub release that stays hidden until someone publishes it. Protect the `release`
  environment with required reviewers so each run needs an approval. The whole process is in
  [docs/RELEASING.md](docs/RELEASING.md).

## Signing and updates

Nothing is signed by default. To sign, add these secrets to the `release` environment:

- Windows: `CSC_LINK` (base64 .pfx) and `CSC_KEY_PASSWORD`.
- macOS: `CSC_LINK`, `CSC_KEY_PASSWORD`, `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`,
  `APPLE_TEAM_ID` for notarisation.

Without them nothing is signed or notarized, and the docs must not say otherwise.

To turn on updates, set a `publish` provider in `electron-builder.yml` (for example GitHub
releases). Installed builds then get an `app-update.yml` and the About page can find updates.
macOS only installs updates for signed apps.

## Project layout

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). Security rules are in
[docs/SECURITY.md](docs/SECURITY.md); how to propose a change is in
[CONTRIBUTING.md](CONTRIBUTING.md); common problems are in
[docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md).
