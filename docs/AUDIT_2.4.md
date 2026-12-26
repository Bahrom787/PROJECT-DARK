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

## Audit of 2.4.0-beta.1, fixed in 2.4.0-beta.2 (2026-12-26)

Ten points from an independent audit, each checked against `main` at 81b86f1. The tests are in
`tests/unit/audit-2.4-beta2.test.ts` under the same numbers; "app" means `tests/e2e/screen-assistant.spec.ts`
in the running app as well. To see that they guard the fixes, the old behaviour was put back in 17
places, one at a time: 16 times a test failed. The one that passed (Send not comparing the address)
is caught by the next check, which asks again.

| # | Point | beta.1 | beta.2 | Test |
| --- | --- | --- | --- | --- |
| 1 | Off by default | Confirmed: on after an installation | Off until the switch in Settings is used, also after an update from beta.1; the switch is not part of the settings that imports, backups or sync carry | Unit 1, app |
| 2 | Look over the picture first | Confirmed: a model on this computer got it at once; no crop, no hiding | Every picture is shown first. Send only a part, hide areas (black in the pixels), undo, keyboard. The whole picture is overwritten after Send | Unit 2, `screen-ai`, `screen-picture`, app (pixels of the received picture) |
| 3 | Chosen monitor missing | Confirmed: the one with the pointer was captured, with a note | Nothing is captured; the user picks. Two alike monitors are not guessed between; a source that names another monitor is refused | Unit 3, `screen-ai`, app |
| 4 | Turned off during the capture | Confirmed: the picture arrived and the window opened | Asked again after each wait; a late picture is overwritten and not shown | Unit 4, app |
| 5 | Consent bound to the address | Partly fixed in beta.1: compared right before sending, but only the origin, and "always" survived changes | Exact address; ends on a change of address, kind, key or choice, also for a waiting request; "always" removed | Unit 5, `screen-flow`, app |
| 6 | Pictures leave memory | Partly confirmed: nothing in logs, history, chats, backup or sync, but the hidden window kept the picture up to five minutes and nothing was overwritten | Overwritten; the window is destroyed; permissions of beta.1 deleted | Unit 6 (heap search), app (heap and every file of the profile) |
| 7 | Clear indicator | Confirmed: only "Reading the screen…" | A line with the time of the picture and its state: not sent, waiting, sending, sent (address, time), not delivered | Unit 7, app |
| 8 | Local text recognition | None | Added on request, see below | Unit 8, app |
| 9 | Explanations first | Confirmed: short answers first | Explanations step by step first, the answer after the steps | Unit 9, app |
| 10 | Stay visible, no way around protection | Already right | Unchanged, now guarded by a test | Unit 10 |

### Found in the review of these fixes

An independent read of the beta.2 change before its pull request. Tests: `audit-2.4-beta2.test.ts`
under "found in the review of these fixes", E3 in the app as well.

| # | Problem | Fix |
| --- | --- | --- |
| E1 | The indicator could say "not sent" or "not delivered" for a picture the server already had (a later question stopped in the queue, a server that broke off, a retry with the server off) | What arrived stays noted; "sent" means the server answered; a break before that says that the server may have it; every address that got the picture is listed |
| E2 | After a change of connection, earlier answers went to the next server with the question, also when they told what had just been hidden | A new Send starts without them |
| E3 | Text read from one picture could be put on the next one, with its "hidden" areas in the wrong places | The review is made anew for each picture and the reading ends with it |
| E4 | Send pressed in the moment a new picture replaced the old one sent the unseen one | Send names the picture it was pressed under and waits until the picture is drawn |
| E5 | A monitor that had taken over the number of the chosen one was captured | The name must match too |
| E6 | Ollama's cloud models on another computer of the network were shown as "in your network" | Both addresses are shown and agreed to |
| E7 | A request stopped in the queue kept the picture in memory until the one before it ended | It is let go at once |
| E8 | Text recognition closed while its process was starting left the process behind | It is ended as soon as it has started |
| E9 | Turned off in the moment before the capture, the screen was still taken (and dropped) | Asked once more right before |
| E10 | "Save as…" left open after turning the assistant off could still save | Checked again after the dialog |
| E11 | "Not sent" because of too many marked areas was silent; a drag could get stuck; screen readers did not hear where an area is | A message; the drag ends with the pointer; positions are announced |
| E12 | A question typed in the moment another answer was being started was lost (found by a failed run on GitHub) | The window keeps the text until the question is accepted |

**Known and not fixed:** with several monitors the system hands Electron a still picture of each of
them for one press; there is no way to ask for one. Aether looks only at the chosen one and drops the
others unread. Decoded pictures inside Chromium are freed, not overwritten.

### Why local text recognition is there, and why only on request

Measured with Tesseract 5 (LSTM, Russian + English + Uzbek) on screenshots of practice pages: prose
in the three languages, mail addresses, phone and card numbers are read correctly at normal text
size; roots, exponents and tables are not. So it cannot replace a model with vision for the tasks,
and running it for every picture would cost 5 to 8 seconds for nothing. It is good at two things the audit
asked for: finding private details to hide before sending, and giving the text to people who cannot
see the picture. It works offline and adds about 12 MB.

### Not judged here

Windows and macOS on a real computer, several monitors, scaling, the macOS permission, real models
and a real Magnitude. The steps are in TEST_SCREEN_ASSISTANT.ru.md.
