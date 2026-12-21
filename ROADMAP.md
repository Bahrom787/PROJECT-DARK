# Roadmap

This is a plan, not a promise. Items move when they are tried and found harder or less useful
than expected.

## Next

- **Run on real machines.** Try the Windows and macOS packages on real hardware: installation,
  Mica/Acrylic and Snap Layouts on Windows 11, vibrancy and traffic lights on macOS, and the
  Pure interface mode with the Windows caption buttons.
- **Signing and notarization**, once the maintainers have certificates.
- **Check Aether 2.0 with real models** on the home PC (LM Studio with Qwen3 30B, Magnitude) as
  docs/AI_SETUP.md describes, and quote only speeds measured that way.
- **Check sync on real computers** (docs/SYNC.md), on Windows and macOS with their system keychains.
- **Stable end-to-end tests**: some tests can time out on a loaded machine.
- Move to `safeStorage`'s asynchronous API: Electron 45.8 warns that
  `safeStorage.isEncryptionAvailable` is deprecated (it still works).

## Later

- More than one window, so tabs can move between windows (today they move between workspaces).
- An update feed (`publish` in `electron-builder.yml`) once releases are signed.
- More interface languages. Translations live in `src/shared/i18n`.
- Sync: deleting a bookmark, workspace or chat on every computer at once (today deletions stay
  local on purpose), and per-workspace bookmarks without a separate profile.
- Detecting silent WebRTC calls and uploads, so such tabs never sleep.
- Battery Saver by battery level, once the level is available to the main process.

## Not planned

- Bundling or downloading AI models. Models stay in LM Studio, Ollama or the provider.
- Giving the AI model tools that control the browser, files or the system.
- Turning off Chromium protections (sandbox, context isolation, web security, certificate
  checks) for any feature.
- Ways around DRM, paywalls or site restrictions, or hiding browser activity from sites.
- Full Chrome Web Store compatibility, which depends on Electron's extension support.
