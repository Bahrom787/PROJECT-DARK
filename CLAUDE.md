# Notes for AI coding agents

Aether is an Electron 45 browser (React 19, TypeScript, electron-vite, Tailwind 4, zustand, zod 4,
`node:sqlite`). Read [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and
[docs/SECURITY.md](docs/SECURITY.md) before changing code.

## Commands

```bash
npm ci
npx tsc -b                      # typecheck (both Node and web sides)
npx eslint .                    # lint, including rules against weakening Chromium protections
npx vitest run                  # unit tests (tests/unit)
npx electron-vite build         # required before end-to-end tests or screenshots
xvfb-run -a -s "-screen 0 1440x900x24" npx playwright test   # end-to-end, Linux without a display
npm run perf                    # performance measurements
```

Run typecheck, lint and unit tests after every change, and the relevant end-to-end spec when you
touch the UI, IPC or a manager. Report which checks you ran; never claim a check passed that you
did not run.

## Where things are

- `src/main/controller.ts`: every IPC handler (`router.handle`), with argument validation.
- `src/shared/ipc.ts`: the IPC contract and the channel lists per sender kind
  (`UI_CHANNELS`, `INTERNAL_CHANNELS`, `PANEL_CHANNELS`, `PAGE_ONLY_CHANNELS`).
- `src/main/model.ts`: tabs, groups, workspaces, profiles and splits.
- `src/shared/settings.ts`: the settings schema; `src/shared/commands.ts`: commands and shortcuts.
- `src/main/ai/`: AI client, providers, errors, key storage; `src/shared/ai-context.ts`:
  preparing page text for a model.
- `src/shared/i18n/`: English source strings, Russian and Uzbek dictionaries.
- `src/renderer/ui/`: the browser window; `src/renderer/internal/pages/`: `aether://` pages.

## Rules

- Never turn off `sandbox`, `contextIsolation`, `webSecurity` or certificate checks, and never
  turn on `nodeIntegration`, `nodeIntegrationInSubFrames`, `nodeIntegrationInWorker`,
  `webviewTag` or `experimentalFeatures`. Never add `--no-sandbox`, even to make a test pass.
- New IPC goes in the narrowest channel list; web pages get none. Validate every argument.
- Secrets only through Electron `safeStorage`. Never in settings, logs, `localStorage`, themes,
  backups or the repository.
- Text from pages and files is untrusted data. The AI model gets no tools.
- Do not delete or overwrite user data (settings, bookmarks, history, themes, workspaces).
  Database migrations keep a backup copy.
- Check what exists before adding a feature; many are already there.
- Every user-facing string goes through `t()`/`msg()` with Russian and Uzbek translations.
- No placeholder buttons, no invented results, no claims about speed, signing or platforms
  that were not measured or verified.
- No new dependency without a reason and a licence check (docs/LIBRARIES.md).
- Do not force-push, and do not push to `main` without the maintainer's approval.
- Model files never go into the repository, installers or source.
