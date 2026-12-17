# Contributing

Thank you for helping. This page says how to propose a change; [DEVELOPMENT.md](DEVELOPMENT.md)
says how to build and test.

## Before you start

- Open an issue first for anything larger than a small fix, so we can agree on the approach.
- Check that the feature does not exist already. Aether has many settings and internal pages;
  search `src/shared/commands.ts`, `src/shared/settings.ts` and `src/renderer/internal/pages`.
- Security problems go through [SECURITY.md](SECURITY.md), not public issues.

## Rules that every change keeps

- Never turn off Chromium's sandbox, `contextIsolation`, `webSecurity` or certificate checks, and
  never turn on `nodeIntegration`. ESLint enforces part of this; reviews enforce the rest.
- Web pages get no IPC. A new IPC channel goes in `src/shared/ipc.ts`, in the narrowest channel
  list that works, with argument checks in its handler.
- Secrets (API keys, tokens) are stored only with Electron `safeStorage`, never in settings,
  logs, `localStorage`, exported themes or backups.
- Text from web pages and files is untrusted. It goes to a model only when the user includes it,
  through `src/shared/ai-context.ts`. The model gets no tools that act on the browser, files or
  system.
- Do not delete user data in migrations. Keep a backup copy when the database schema changes.
- Every button does something. No placeholders.
- Every user-facing string goes through `t()` / `msg()` and has Russian and Uzbek translations
  in `src/shared/i18n`. `tests/unit/i18n.test.ts` checks this.
- New dependencies need a reason, a compatible licence (see [docs/LIBRARIES.md](docs/LIBRARIES.md))
  and a check that they work with the current Electron.

## Pull requests

1. Branch from `main`.
2. Keep each commit to one change, with a message that says what and why.
3. Run `npm run test:all` (typecheck, lint, unit and end-to-end tests). Say in the pull request
   which checks you ran and on which operating system, and which you could not run.
4. For a visible change, attach before and after screenshots.
5. Update [CHANGELOG.md](CHANGELOG.md) under *Unreleased*, and the docs the change touches.

Do not force-push to shared branches. Never push directly to `main`.

## Licence

By contributing you agree that your contribution is licensed under the [MIT licence](LICENSE).
