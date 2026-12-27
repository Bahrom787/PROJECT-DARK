# Troubleshooting

## Installing and starting

| What you see | Why, and what to do |
| --- | --- |
| Windows: "Windows protected your PC" (SmartScreen) | The installer is not signed. Choose **More info → Run anyway** only if you got it from this project's releases. |
| macOS: "Aether can't be opened because Apple cannot check it" | The app is not notarized. Right-click the app, choose **Open**, then **Open** again; or allow it in System Settings → Privacy & Security. |
| macOS: the app does not start on an older Mac | Electron 45 needs macOS 13 Ventura or later. |
| Windows: the installer refuses a 32-bit system | Electron 45 builds only 64-bit (x64, ARM64) for Windows 10 and later. |
| Linux: "Running as root without --no-sandbox is not supported" | Run Aether as a normal user. Aether never turns the sandbox off. |
| Linux: the sandbox fails to start (Ubuntu 24.04 and later) | AppArmor restricts unprivileged user namespaces, which Chromium's sandbox uses. Give the app an AppArmor profile that allows them (the usual fix on these systems), or ask your administrator. The CI test runner lifts the restriction for the whole machine with `sysctl`, which is fine on a throwaway runner but not on your own computer. Do not use `--no-sandbox`. |
| The window opens without glass effects or with blank areas | Graphics acceleration is off or software-only. In the Performance Center set **Visual effects** to Low or Off. Auto already picks Low on software graphics. |

## The interface

| What you see | What to do |
| --- | --- |
| The toolbar and tabs disappeared | You are in Immersive or Pure mode. Press Esc twice, or Ctrl+Shift+F (⌘⇧F), or move the pointer to the edge of the screen. |
| The interface is in the wrong language | Settings → General → Language. "Match the system" follows the operating system. |
| A shortcut does nothing | Settings → Keyboard shortcuts shows the current key and any conflict. |
| A theme or layout looks wrong after an import | Aether Studio → **Reset appearance to the defaults**. Your own themes and saved looks are kept. |
| An extension does not work | Only unpacked extensions load, and Electron supports only part of the Chrome extension APIs. `aether://extensions` names the permissions an extension asks for that Electron does not provide. |

## The AI assistant

| What you see | What to do |
| --- | --- |
| "LM Studio is not answering at 127.0.0.1:1234" | Start the server in LM Studio's Developer tab or with `lms server start`. |
| "No model is loaded in LM Studio" | Load a model (`lms load`) or turn on just-in-time loading. |
| "The model did not start answering within 300 s" | A large model may still be loading. Wait, or raise the first-token limit in Settings → AI assistant. |
| "The model ran out of memory" | Load the model with a shorter context, fewer GPU layers or a smaller quantization. |
| "The conversation is longer than the context…" | Start a new chat or send less page text. |
| "… has no chat API at …" or "… has no model API at …" | The address points somewhere other than the server's API. For LM Studio use `http://127.0.0.1:1234/v1`. An address with no path at all (`http://127.0.0.1:1234`) is fine: Aether adds `/v1` itself. |
| "… sent back an empty answer" | The server answered, but the model wrote nothing. Try again, then check the model in LM Studio. |
| "The system keychain is not available, so the key cannot be stored securely" | Linux without a keyring: install and unlock GNOME Keyring or KWallet. Aether will not store keys in plain text. |
| "The model … cannot read pictures" | Choose a model with vision. The screen assistant lists those of the same server. |
| The screen assistant's shortcut does nothing | It is off until you turn it on in Settings → AI Screen Assistant, also after an update from 2.4.0-beta.1. The same page says when the keys are taken by another program or the browser is closed without "Keep running…". Choose other keys. |
| "The chosen monitor is not connected" | Pick a monitor in the window for this time, or choose another one in Settings. Aether does not capture another monitor by itself. |
| The picture of a program is black | The program protects its window from capture. Aether does not get around that. |
| The assistant is not visible over a game | The game uses exclusive full screen. Choose "borderless window" in the game. |
| The key stopped working after changing the server address | Keys are bound to their server. Enter the key again for the new address. |
| The home computer's model is not reachable from the laptop | See [REMOTE_AI_SETUP.md](REMOTE_AI_SETUP.md#troubleshooting). Check your organization's rules first. |

More AI messages and their fixes are in [LM_STUDIO_SETUP.md](LM_STUDIO_SETUP.md#troubleshooting).

## Data

| What you see | What to do |
| --- | --- |
| Settings were lost after a restore | Settings → Backup, import & reset → **Undo restore** puts back the settings as they were before the last restore. |
| A backup has connections without keys | Keys are never put in backups. Enter them again in Settings → AI assistant. |
| History or bookmarks are missing after switching workspace | History and bookmarks belong to a profile. Check which profile the workspace uses (Settings → Workspaces & profiles). |
| After an update, the database was upgraded | Aether keeps a copy of the old database next to it (`aether.db.backup-v<N>`) in the user data folder. |

## Collecting details for a bug report

- `aether://about` shows the Aether, Electron and Chromium versions.
- Start Aether with the environment variable `AETHER_DEBUG=1` to print layout, navigation and
  console messages from the main process. It does not print what you type or your keys.
- For a crash, note what you did just before; the Performance Center lists crashed tabs.
- Crashes are also written to `crash.log` in the user data folder (Windows:
  `%APPDATA%\Aether Browser`, macOS: `~/Library/Application Support/Aether Browser`). It holds the
  time, the kind of process and the error, with web addresses cut to the site name and long
  tokens removed. Nothing is sent anywhere; attach it to a bug report only if you want to.
