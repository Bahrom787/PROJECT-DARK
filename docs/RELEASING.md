# Releasing

Nothing in this repository publishes a release by itself. A release needs a maintainer to start
it, a reviewer to approve it (if the `release` environment is protected) and someone to press
**Publish** on GitHub.

## 1. Prepare

1. Make sure `main` is green in CI (`ci.yml`: typecheck, lint, unit tests on Linux, Windows and
   macOS, end-to-end tests on Linux, packages and fuse checks for Windows and macOS).
2. Update the version in `package.json` (semantic versioning).
3. Move the *Unreleased* section of [CHANGELOG.md](../CHANGELOG.md) under the new version with
   today's date.
4. Run `npm run test:all` locally and, if you can, try the packages from the last CI run on a
   real Windows and macOS machine. Write down what was and was not tried in the release notes.

## 2. Build

In GitHub: **Actions → Release → Run workflow**, with a tag such as `v0.2.0`.

The workflow (`.github/workflows/release.yml`):

1. runs typecheck, lint and unit tests on Windows and macOS;
2. builds NSIS and portable installers (x64, ARM64) on Windows and DMG (x64, ARM64,
   Universal; ZIP Universal) on macOS, with `--publish never`;
3. checks the Electron fuses of the built apps (`npm run check:fuses`);
4. attaches the files to a **draft** release, which nobody outside the repository can see.

## 3. Signing and notarization (optional)

Without the secrets below the installers are unsigned (Windows) or ad-hoc signed and not
notarized (macOS). Users then see SmartScreen and Gatekeeper warnings. Add these as secrets of
the `release` environment:

- Windows: `CSC_LINK` (base64 .pfx) and `CSC_KEY_PASSWORD`.
- macOS: `CSC_LINK` and `CSC_KEY_PASSWORD` for a Developer ID Application certificate, and for
  notarization `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD` and `APPLE_TEAM_ID`.

Do not claim a release is signed or notarized unless these were set and the build log shows it.
Details: [PLATFORMS.md](PLATFORMS.md).

## 4. Publish

Open the draft release, check the files and notes, and press **Publish release**. Only then can
people download it.

## Updates

`electron-builder.yml` has `publish: null`, so installed builds do not look for updates. To turn
updates on, set a `publish` provider (for example GitHub releases) before building. Aether still
only checks when the user presses *Check for updates* in `aether://about`, and never installs
by itself. macOS installs updates only for signed apps.
