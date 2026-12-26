# Aether 2.4: audit of AI HUD 2.0 for the AI Screen Assistant (2026-12-26)

Start: `main` at 9086258 (2.3.0-beta.1). Question: what does the AI HUD already do for a screen
assistant, and what is missing?

| Requirement | AI HUD 2.0 | 2.4 |
| --- | --- | --- |
| Configurable global shortcut | No. `Ctrl+Shift+A` is read from key events of Aether's own window (`before-input-event`); in another program nothing happens | Registered with the system (`globalShortcut`), changed in Settings, with a message when the keys are taken |
| One automatic picture of the screen | No. The HUD can only take the visible page or a frame of it, by button (`capturePage`) | One still picture of a monitor per press (`desktopCapturer`) |
| Text, formulas, tables, pictures | Partly: pictures are sent to every kind of provider, KaTeX and tables are rendered. Reading is the model's work | Reused. The request tells the model what to read, and formulas come back in LaTeX |
| Multimodal models, LM Studio and APIs | Partly: requests work; "accepts pictures" was known only for Magnitude and OpenRouter, so an LM Studio text model failed with a raw server error | LM Studio's model type is read; "cannot read pictures" is a clear message with the models that can |
| Compact window over full screen | No. The HUD is a view inside the browser window; it cannot leave it | A window of its own, always on top; a panel on macOS |
| Short answers with task numbers | Partly: a "short answers" switch, no numbering. Markdown renumbered lists (2, 5, 7 became 2, 3, 4) | Default mode; the numbers of the tasks are kept as they are on the screen |
| Mode with explanations | No separate mode | A switch in the window, on the same picture |
| Size, place, opacity, font | Yes, inside the browser window | The same settings and drag logic (`shared/hud.ts`) for the new window |
| Second press closes | Yes, in the browser | Yes, everywhere, also while the picture is being taken |
| Windows and macOS | Yes | Yes; differences are in PLATFORMS.md |
| Independent of the browser window | No | Works with it minimised; after closing it, when the user turns that on |
| Choice of monitor | No | The one with the pointer, the main one, or a certain one |
| System permissions | Not needed before | macOS Screen Recording is checked, explained and linked |
| Pictures not stored or sent without consent | Partly: a confirmation before page text goes to another computer, with a switch to turn it off | Asked for every other computer, bound to its address; nothing on disk by default |

The HUD itself keeps working as it did. The code both share was moved, not copied
(`renderer/common/floating.ts`, `ShortcutRecorder.tsx`).

## Found on the way and fixed

| # | Problem | Fix | Test |
| --- | --- | --- | --- |
| C1 | LM Studio's `type: "vlm"` was ignored, so AI Chat and the HUD could not tell which of its models read pictures | Read in `parseLmStudioModels` | Unit `screen-flow` |
| C2 | A server refusing a picture showed its raw error | `no-vision` error with the model's name, in all AI surfaces | Unit `screen-flow` |

## Final audit before the merge (2026-12-26)

An independent read of the whole change, then fixes. Each has a test that fails without the fix
(unit `screen-flow › found in the audit before the merge`, `screen-ai › a held-down shortcut`),
except where noted.

| # | Problem | Fix |
| --- | --- | --- |
| D1 | A connection whose address was changed while the picture waited (for the model check, or behind another request) got the picture at its new address without a question | The allowed address travels with the request and is compared right before sending |
| D2 | Ollama's cloud models run on ollama.com but counted as "this computer" | They need permission for ollama.com |
| D3 | A server could redirect the request, with the picture, to another address | Redirects are refused for pictures of the screen (unit, and end-to-end in the app) |
| D4 | Holding the shortcut longer than the system's repeat delay could close the window again | `PressFilter` tells a held key from a second press |
| D5 | Going back to finished answers while explanations were being prepared left "Reading the screen…" | A mode change calls off what is being prepared |
| D6 | Pressing "Try again" twice for a question removed the first answer | One attempt at a time, shown at once |
| D7 | In a long conversation the picture was the first thing left out to fit the context | The message with the picture always stays |
| D8 | A failed copy of a kept picture, and a failed "Save as…", were silent | Both are said in the window |
| D9 | Some servers' refusals of pictures were shown raw; "image format not supported" was taken for a model without vision | More of the known messages are recognised |
| D10 | Background mode: a cancelled update left it off until restart; questions about unsent text could belong to a hidden window (no test, read only) | Reset on cancel; the window comes back first |

Found sound: nothing is written to disk by default (logs, history, chats, backups and sync carry no
picture), closing and reopening drop late work, channels are limited and validated, the shortcut is
released on quit. Not judged without a real computer: focus, full screen of other programs, several
monitors and scaling on Windows; permission, Spaces and the Dock on macOS; real models.
