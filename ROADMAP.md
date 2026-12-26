# Roadmap

This is a plan, not a promise. Items move when they are tried and found harder or less useful
than expected.

## Next

- **Check the AI Screen Assistant on Windows and macOS** (docs/WHATS_NEW_2.4.ru.md, last section):
  over other programs' full screen, several monitors, scaling 125–200 %, the macOS permission, and
  real models with vision.

- **Check 2.3 on the Windows PC with Magnitude** (docs/WHATS_NEW_2.3.ru.md, last section):
  the HUD sizes and model menu, the AI Control Center, scaling 100–200 % and a second monitor.
- **Rest of the 2.3 task, not done yet:** several windows and moving tabs between them; Web
  Panels; an AI PDF assistant (PDF text is already read for the assistant); a Research mode that
  cites its sources (needs a search source the user chooses); our own Picture-in-Picture
  controls; per-mode looks edited side by side in Studio; video and shader backgrounds beyond
  the current ones; an import/export format for single saved looks.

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

- An update feed (`publish` in `electron-builder.yml`) once releases are signed.
- More interface languages. Translations live in `src/shared/i18n`.
- Sync: deleting a bookmark, workspace or chat on every computer at once (today deletions stay
  local on purpose), and per-workspace bookmarks without a separate profile.
- Detecting uploads, so such tabs never sleep (calls and screen shares are covered since 2.3).
- Battery Saver by battery level, once the level is available to the main process.

## Not planned

- Bundling or downloading AI models. Models stay in LM Studio, Ollama or the provider.
- Giving the AI model tools that control the browser, files or the system.
- Turning off Chromium protections (sandbox, context isolation, web security, certificate
  checks) for any feature.
- Ways around DRM, paywalls or site restrictions, or hiding browser activity from sites.
- Full Chrome Web Store compatibility, which depends on Electron's extension support.
