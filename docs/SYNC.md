# Sync between your computers

Aether 2.0 keeps your home PC and your laptops alike through a **folder they share**. There is
no Aether account and no Aether server. Each computer writes one encrypted file into the folder
and reads the others' files.

## What is synced

| Data | How |
|---|---|
| Interface settings: language, appearance, interface modes, layout, search, start-up, start page, reader | The newest change wins, per section |
| Keyboard shortcuts | The newest change wins |
| Your themes and AI modes | New ones are added from every computer; a change to one follows the newest change |
| Bookmarks | Added from every computer, into folders with the same names |
| Workspaces (name, icon, colour, theme, AI mode, new-tab page, tab layout) | Added from every computer; details follow the newest change |
| Open tabs | Listed in Settings → Sync → Tabs on other computers; opened only when you choose one |
| AI chats | Only when **Also sync AI chats** is on, on both computers. Page or file text attached to messages is left out |

**Never synced:** AI connections and their keys, passwords, cookies, history, downloads, the
download folder, per-site interface modes (a list of sites you visited), wallpaper pictures and
videos (files on one computer), performance and privacy settings.

**Deleting is not synced.** A bookmark, workspace, theme or chat that you delete on one computer
stays on the others. This is on purpose: sync never removes your data.

When the same section is changed on two computers before they sync, the later change wins for
that section.

## How it is protected

- The files are encrypted with **AES-256-GCM** with a key made from your passphrase
  (**scrypt**, N = 32768, r = 8, p = 1, with a random salt kept in the folder). Each file is tied
  to its computer, so a file changed or swapped by someone else is not read.
- The folder holds `aether-sync.json` (the salt and a value that checks the passphrase, nothing
  secret) and `devices/<id>.aesync` (one file per computer). Whoever can read the folder sees
  how many computers there are and the file sizes, nothing else.
- The passphrase is not stored. Each computer keeps only the key, protected by the system
  (Windows DPAPI, macOS Keychain, the keyring on Linux). Where the system cannot protect it,
  Aether refuses to turn sync on.
- If you forget the passphrase, set up sync again in a new, empty folder.

## Setting it up

You need a folder that every computer sees: for example OneDrive, iCloud Drive, Google Drive,
Dropbox or Syncthing. Make an empty folder in it, for example `Aether Sync`.

On the **home PC** (first):

1. Open **Settings → Sync**.
2. **Choose folder…** and pick the shared folder.
3. Type a **passphrase** of at least 10 characters and a **name for this computer** ("Home PC").
4. **Turn on sync**. Aether writes `aether-sync.json` and its own file.

On **each laptop**, after the cloud drive has copied the folder:

1. **Settings → Sync → Choose folder…**, the same folder.
2. The **same passphrase**, and a name ("Laptop").
3. **Turn on sync**. The laptop joins and takes the home PC's settings, bookmarks and workspaces.
   A wrong passphrase is refused and nothing changes.

Aether syncs 20 seconds after it starts, every 5 minutes, when it quits, and when you press
**Sync now**. A cloud drive may take its own time to copy a file between computers.

**Stop syncing here** removes this computer's file from the folder and forgets the key. Your
data stays on every computer.

## Checking it on your computers

This was tested with two simulated computers on one real folder (unit tests) and in the running
browser; it was not tested on your PCs. To check:

1. Set up the home PC and one laptop as above.
2. On the home PC, change the accent colour (Aether Studio) and add a bookmark. **Sync now**.
3. On the laptop, wait until the cloud drive shows the folder updated, then **Sync now**. The
   accent colour and the bookmark should be there, and **Other computers** should list the home PC
   with the time of its last write.
4. Open a site on the laptop, **Sync now** there, then **Sync now** on the home PC: the laptop's
   tab is under **Tabs on other computers**.
5. Optional: turn on **Also sync AI chats** on both and sync twice; a chat from one computer
   appears in the AI page of the other.

If something does not arrive, look at **Last sync** on both computers: an error is shown under
it. "files could not be read" means a file was copied only in part (wait and sync again) or was
written with another passphrase.

## Using the home PC's AI from a laptop

This is not part of sync: connections and keys stay on each computer. Add a connection on the
laptop that points to the home PC over a private network you trust, as described in
[REMOTE_AI_SETUP.md](REMOTE_AI_SETUP.md) (Tailscale Serve is recommended). Never open LM Studio
(port 1234) or Magnitude (port 10100) to the internet. On a work laptop, check your company's
rules first.
