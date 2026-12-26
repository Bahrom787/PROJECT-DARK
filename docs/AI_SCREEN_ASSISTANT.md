# AI Screen Assistant

Press a shortcut in any program: Aether takes one picture of the screen and shows it to you. After
you press Send, a model that reads pictures works on it, and an explanation step by step, or short
answers with the numbers of the tasks, appear in a small window on top. Press the shortcut again and
the window closes. It is made for studying on your own, practice and everyday work.

**It is off until you turn it on:** Settings → AI Screen Assistant → "Use the screen assistant".

In Russian, with steps for a first try: [WHATS_NEW_2.4.ru.md](WHATS_NEW_2.4.ru.md).

## What you need

A model with vision (a multimodal model) on any connection Aether knows: LM Studio, Magnitude,
Ollama, another OpenAI-compatible server, or an API such as OpenAI, Anthropic, Google Gemini or
OpenRouter. Aether sends the picture; **reading the text, formulas, tables and images in it is the
model's work**, so the quality depends on the model you choose. Aether's own text recognition (below)
is only for finding what to hide and for reading a picture you cannot see.

When the server says that the model reads only text, the window names the model, sends nothing,
and lists the models of the same server that can read pictures. LM Studio reports this for each
model (`type: "vlm"` in its own API). When a server says nothing about it, Aether tries, and if
the server refuses the picture or the model writes that none arrived, the window says so instead
of showing an invented answer.

## Using it

| | |
| --- | --- |
| Shortcut | `Ctrl+Alt+Space` on Windows and Linux, `Ctrl+Shift+Space` on macOS. Change it in Settings → AI Screen Assistant. Settings says when another program already holds the keys. |
| Close | The same shortcut, Esc while the window has the keyboard, or its close button |
| Explanations / Answers | The switch in the window. The same picture is used, nothing is captured again. |
| Before sending | Drag over the picture to send only a part, or choose "Hide a part" and drag over what must not be sent. With the keyboard: Enter adds an area, the arrows move it, Shift with the arrows resizes it, Delete takes the last one back. |
| A question about the picture | The line at the bottom |
| New picture, another monitor | The buttons in the window. The assistant's own window leaves the screen first. |
| Move and resize | The top bar and the corner; or place, size, opacity, font and text size in Settings |

The window opens without taking the keyboard, so the program under it stays in front and in full
screen. It is a window of its own and does not need the browser window, which may be minimised or
behind other programs. To keep the shortcut after the browser window is closed, turn on
"Keep running when the browser window is closed"; an icon in the notification area (Windows) or
the menu bar (macOS) then shows that Aether runs, and quits it.

With several monitors, Settings chooses which one is captured: the one with the pointer, the main
one, or a certain one. When that one is not connected, nothing is captured: the window says so and
you pick a monitor for this time. The window can open on the captured monitor or on another one.

## What happens to the picture

- One press, one picture. There is no series, no recording and no timer.
- **You see it before any model does**, also one on this computer. What you cut away or hide is
  removed from the picture itself, in the browser's main process; the whole picture is overwritten
  as soon as you press Send.
- Under the picture stands who gets it: the model, the full address, and whether it leaves this
  computer. Send is for this picture and this address. When the address, the kind of connection, its
  key or the choice of connection changes, the consent ends, a request that still waits is called
  off, and Aether asks again. There is no "always".
- The address is compared once more right before the picture leaves, and a server cannot redirect
  it to another one.
- A line in the window says when the picture was taken and where it is: not sent, waiting, being
  sent, sent (address and time), broken off (the server may have it), or not delivered. When the
  picture went to a second address, both are listed.
- It stays in memory and is overwritten when the window closes; the window itself is destroyed.
  **Nothing is written to disk** unless you turn on "Keep every picture on this computer", or save
  one picture yourself. Kept pictures are the edited ones, as they were sent. Decoded pictures
  and the parts of a request inside Chromium are freed like any other memory: Aether cannot
  overwrite those, and the system may have moved memory to its page file.
- With several monitors the system gives Aether a picture of each for one press. Only the chosen one
  is used, the others are dropped unread.
- Ollama also lists models that run on ollama.com (names ending in `-cloud` or `:cloud`). For them
  the window shows both addresses and says that the picture goes to the internet. If you run another program here that
  passes requests on to the internet, Aether cannot see that.
- Whether the assistant is on and the "keep" choice are stored apart from the settings: no page,
  imported file, backup or sync can turn them on.
- The picture and the answers are not added to the AI chats.

## Text and personal details

"Find text and personal details" reads the picture on this computer with Tesseract (Russian,
English and Uzbek), without the internet, in a process of its own that ends afterwards. It does two
things: it hides what looks like an e-mail address, a phone or card number, a password or a key (one
press on Undo brings that back), and it shows the text of the picture, which a screen reader can
read aloud. It takes about 5 to 8 seconds, so it runs only when you ask for it.

It does not find everything: names, faces, addresses of homes and handwriting are not recognised, so
look at the picture yourself. Formulas and tables come out wrong here; the model with vision reads
those from the picture. The text is never sent.

## System permissions

- **macOS** asks for Screen Recording permission. Until it is given the window says so and opens
  the right page of System Settings; macOS may need Aether to be restarted afterwards.
- **Windows** asks for nothing.
- **Linux** is used for development. Under Wayland the system shows its own screen picker, and
  system-wide shortcuts depend on the desktop.

## Limits, some of them on purpose

- The window is an ordinary one: it is **visible in screen sharing, recordings and screenshots**
  and is not disguised. Aether does not get around proctoring systems.
- What a program protects from capture (some video players, exam and banking programs) arrives
  black and stays black. Aether does not get around that.
- Games in *exclusive* full screen on Windows can draw over every other window. Use "borderless
  window" in the game. Full screen in browsers, video players, PDF readers and office programs is
  not exclusive.
- A program running as administrator on Windows can keep the shortcut from other programs.
- A model can misread a picture or answer wrongly. Check what matters.

## Settings

Settings → AI Screen Assistant holds everything above, plus the connection and model used only for
pictures of the screen (otherwise the active connection is used) and the detail of the picture:
High (up to 2560 px on the longer side, for small print and formulas) or Standard (1568 px).

## For developers

| File | What it holds |
| --- | --- |
| `src/shared/screen-ai.ts` | Settings schema, monitor choice, prompts, consent rule, areas of a picture, task numbers |
| `src/main/screen/screen-flow.ts` | The steps from press to answer, without Electron, so every rule is unit-tested |
| `src/main/screen/picture.ts` | Taking one picture, cutting and blacking out, the folder of kept ones |
| `src/main/screen/ocr.ts`, `ocr-process.ts` | Reading text on this computer, in a process of its own |
| `src/main/managers/screen-assistant.ts` | Shortcut, window, monitors, macOS permission, stored choices |
| `src/main/managers/background-mode.ts` | The notification-area icon and hiding instead of closing |
| `src/renderer/internal/pages/ScreenAssistant.tsx` | The window's page (`aether://screen`) |
| `src/renderer/internal/pages/ScreenReview.tsx` | Looking over the picture before it is sent |
