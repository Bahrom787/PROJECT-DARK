# Security policy

## Reporting a problem

Please do not open a public issue for a security problem. Use GitHub's private vulnerability
reporting instead: in this repository, open **Security → Report a vulnerability**. If that
button is missing, ask a maintainer to turn on private vulnerability reporting in the
repository settings (Settings → Code security).

Include what you did, what happened, what you expected, the Aether version (`aether://about`)
and your operating system. A small page or extension that shows the problem helps most.

## Supported versions

Aether 2.0 is not released yet and is unsigned. Only the latest code on `main` gets fixes.

## Scope

In scope: anything that lets a web page, an extension, a downloaded file or text sent to the AI
assistant get more access than the security model in [docs/SECURITY.md](docs/SECURITY.md)
allows, for example reaching IPC channels, reading API keys, bypassing permission prompts,
escaping Chromium's sandbox through Aether's code, script in AI Studio's preview reaching
Aether, or a sync file from another computer changing more than docs/SYNC.md describes.

Out of scope: bugs in Chromium or Electron themselves (report those upstream), and problems that
need someone who already controls your computer or your user account.

## How Aether is protected

Aether 2.1 notes:

- **Aether Shield** only cancels requests to listed ad and tracker domains through Electron's
  `webRequest`. It never blocks the page you open, never changes `sandbox`, `contextIsolation`,
  `webSecurity` or certificate checks, and does not get around parental controls or company
  policies. Filter updates are checked (size, header, rule count) before they replace the lists.
- **Portable Edition:** API keys stay encrypted with Electron `safeStorage`, which on Windows is
  tied to the Windows account. A key that cannot be decrypted on another computer counts as
  missing and is asked for again; it is never stored in plain text to make the copy travel.
  The portable build does not update itself and changes no Windows security setting.
- **Benchmark Center** runs only fixed timing scripts of its own and opens only Aether's start
  page.

See [docs/SECURITY.md](docs/SECURITY.md) for the security model and
[docs/SECURITY_AUDIT.md](docs/SECURITY_AUDIT.md) for the latest audit and what was fixed.
