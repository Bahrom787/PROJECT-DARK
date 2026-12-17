# Roadmap

This is a plan, not a promise. Items move when they are tried and found harder or less useful
than expected.

## Next

- **Run on real machines.** Try the Windows and macOS packages on real hardware: installation,
  Mica/Acrylic and Snap Layouts on Windows 11, vibrancy and traffic lights on macOS, and the
  Pure interface mode with the Windows caption buttons.
- **Signing and notarization**, once the maintainers have certificates.
- **Stable end-to-end tests**: the extensions panel test is flaky and needs a fix.

## Later

- More than one window, so tabs can move between windows (today they move between workspaces).
- An update feed (`publish` in `electron-builder.yml`) once releases are signed.
- More interface languages. Translations live in `src/shared/i18n`.
- Optional sync between computers. It would need an account or a server you run yourself, and
  end-to-end encryption. Until then, backups are local files.

## Not planned

- Bundling or downloading AI models. Models stay in LM Studio, Ollama or the provider.
- Giving the AI model tools that control the browser, files or the system.
- Turning off Chromium protections (sandbox, context isolation, web security, certificate
  checks) for any feature.
- Ways around DRM, paywalls or site restrictions, or hiding browser activity from sites.
- Full Chrome Web Store compatibility, which depends on Electron's extension support.
