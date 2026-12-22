# AI HUD

The AI HUD (Aether 2.2) is a small assistant window that floats over the page. It uses the same
connections, models, modes and chat history as the side panel and AI Chat.

## Opening it

- `Ctrl+Shift+A` (`Cmd+Shift+A` on macOS). Change it in Settings → Mouse & keyboard, command
  "AI HUD over the page".
- The sparkle button in the toolbar (add it in Aether Studio if your toolbar was customized
  before 2.2).
- Right-click selected text or a page → **AI HUD** → an action. The HUD opens without taking
  the keyboard.

## What stays with the page

The HUD is a separate layer over the page, not part of it. The page keeps its width, its tab,
the keyboard, the focused field, the selected text and the scroll position. Answers stream in
while you go on reading, scrolling or typing on the page. Clicking the HUD's input moves the
keyboard there, as with any window; after you send, it goes back to the page. With
"Put the keyboard in the HUD when opened with the shortcut" off, the shortcut only shows it.

Esc closes the HUD (or leaves its full screen). A hidden HUD keeps writing the answer it started.

## Actions

Explain, Translate (into the interface language), Summarize page, Analyze code, Explain the
material and Ask about the page, plus your own templates (Settings → AI HUD → Request
templates). Page and selected text are treated as in the side panel: card numbers, keys and
passwords are removed, the text is marked as untrusted data, and Aether asks before sending it
to a server that is not on this computer.

"Explain the material" explains the idea and the method. It is not meant to answer graded tests
or exams for you.

## Pictures

For models that accept images: drag a frame over part of the page (formulas, charts, pictures,
tables), attach the visible page, pick an image file or paste one. Nothing is captured until you
press one of these buttons. Sites' own rules are not bypassed: the HUD only sees what is on your
screen.

## Reasoning effort and speed

The effort list shows exactly what the server reports for the selected model (Magnitude lists
`reasoning.supported_efforts` in `/inference/v1/models`). When the server lists none, the HUD
shows no list and sends no effort. "Short answers" asks the model for brief replies in the HUD
only. Under the answer: time to first token and total time while it is written, then the
server's own prompt and generation speeds when it reports them.

## Moving a chat

"Continue in the side panel" and "Continue in AI Chat" in the HUD, and "Continue in the AI HUD"
in the side panel and AI Chat, move the chat with the answer being written. It goes on streaming
in the new place; no second request is sent.

## Look

Liquid Glass blurs a small, low-resolution picture of the page under the HUD, taken about twice
a second while the HUD is on screen (and not with reduced motion). Minimal is plain and opaque.
"My own values" lets you set opacity, blur, corner radius, font, text size and colours.
