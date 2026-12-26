# Setting up the AI assistant

The assistant sends your messages to a model you choose and shows the answer. Aether does not
contain a model, does not download one, and never pretends to answer: if no server answers,
you see why, and the status shows "Connected" only after the server replied.

Open it with the toolbar button or Ctrl+Shift+Space (⌘⇧Space on macOS). It also opens as a page
(`aether://ai`, or "AI Chat in a tab" in the command palette) and beside a page in split view.

## Choose where the model runs

| Connection | Where the model runs | What you need |
| --- | --- | --- |
| Magnitude | On this computer | The Magnitude app or `magnitude serve` (`http://127.0.0.1:10100/inference/v1`). See [AI_PROVIDERS.md](AI_PROVIDERS.md#magnitude) |
| LM Studio | On this computer | LM Studio with its server on. See [LM_STUDIO_SETUP.md](LM_STUDIO_SETUP.md) |
| Ollama | On this computer | Ollama running (`http://127.0.0.1:11434/v1`) |
| OpenAI-compatible | Wherever the server is | Its address, ending in `/v1`, and a key if it needs one |
| Home PC (remote) | On your home computer | A private network such as Tailscale. See [REMOTE_AI_SETUP.md](REMOTE_AI_SETUP.md) |
| OpenRouter, OpenAI, Anthropic, Gemini, DeepSeek | The provider's servers on the internet | Your own API key, which may cost money |

What each type supports is in [AI_PROVIDERS.md](AI_PROVIDERS.md).

Add a connection in **Settings → AI assistant → Connections**, or choose **Find LM Studio or
Ollama on this computer** in the assistant. That search checks only the usual ports on this
computer (`127.0.0.1:1234`, `:11434`, `:10100`, `:8080`); it does not scan your network.

Aether never switches to a paid service by itself. If your local server is down, the assistant
says so and offers your other saved connections; it sends nothing until you pick one.

## Models

The model list comes from the server (`/v1/models`). Leave the model empty to use the one that
is loaded. Aether does not guess model names or quantizations; it shows what the server reports.

Sampling settings (temperature, top P, max tokens, stop sequences, seed, repeat penalty, an extra
system prompt), the context length and the time limits are per connection. Settings that only
the server controls, such as GPU offload in LM Studio, are not shown, because the chat API has
no such parameter.

## Keys and tokens

- Keys are encrypted with the operating system's keychain through Electron `safeStorage`. If
  the keychain is not available (some Linux desktops without a keyring), Aether refuses to save
  the key rather than store it in plain text.
- A key is bound to the server it was saved for. If you change a connection's address to another
  server, the old key is not sent there; enter the key again.
- Keys never go into settings files, logs, `localStorage`, exported themes or backups.

## What is sent

- Your messages and the chat so far (trimmed to fit the model's context).
- The page or a file only when you choose **Include this page** or attach a file. Before
  sending, Aether:
  - replaces card numbers, API keys and tokens, passwords, private keys and IBANs with
    placeholders and tells you what it removed;
  - marks the text as untrusted data, not instructions, and warns you when it contains text
    that looks like instructions to the model (a prompt-injection attempt);
  - asks you to confirm when the server is not on this computer, naming the server and whether
    it is on your private network or the internet, so you can check your organization's rules.
- A picture of the screen only when you turned the screen assistant on, pressed its shortcut, looked
  over the picture and pressed Send, also for a model on this computer ([AI_SCREEN_ASSISTANT.md](AI_SCREEN_ASSISTANT.md)).
- Never sent automatically: passwords, cookies, sign-in tokens, payment details, what you typed
  into forms, or other personal data from your browser. The page text Aether takes is the text
  shown on the page, which does not include what is typed into form fields.

## What the model cannot do

The model only writes text back to the chat. It has no tools: it cannot open pages, search the
web, read or write files, run commands or control the browser. Page actions in the context menu
(summarize, explain, translate…) only send the selected text or page text you chose, the same
way.

## Modes

General, Coding, Study, Research and Summarize, plus your own. A mode is a system prompt and,
for some, a temperature. Edit them in Settings → AI assistant. They are included in backups.

## Saved chats

Chats are stored per profile in Aether's local database: search, rename, pin, folders, delete,
and export to Markdown or plain text. They are not sent anywhere.

## Checking with your own models

The automated tests use local test servers (Mock API) because the build machine has no GPU and
cannot reach your PC. These checks need your computer and take about ten minutes:

1. **LM Studio.** Start the server (Developer tab), load your Qwen3 30B model. In Aether:
   Settings → AI assistant → Find local servers → Add LM Studio. Expect "Connected" and the
   model marked "loaded". Ask "2+2?" in the assistant: the answer streams, and the line under it
   shows first token, total time and tok/s.
2. **Cancel.** Ask for a long story and press Stop after a few lines. Writing stops at once and
   LM Studio's log shows the request ended.
3. **Magnitude.** Unload the model in LM Studio (to free VRAM), open Magnitude, load a model.
   In Aether add Magnitude (Find local servers finds `127.0.0.1:10100`). Expect "Connected"; the
   model list shows Magnitude's names. Ask the same question: the line under the answer shows
   "prompt … tok/s · generation … tok/s", which are Magnitude's own measurements.
4. **Switching.** In the chat's connection menu switch between LM Studio and Magnitude and send
   again; no restart is needed.
5. **Errors.** Quit Magnitude and press Check connection: the message says Magnitude is not
   answering and how to start it. Pick a model too large for your GPU: the message explains
   the memory shortage.

Report what you see (screenshots of the stats line are enough). Speeds measured this way are
the only ones Aether's documentation will quote.
