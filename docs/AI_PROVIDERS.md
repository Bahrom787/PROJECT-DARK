# AI providers

Every connection in Aether is one entry in **Settings → AI assistant → Connections**: a type, a
name, a server address, a model, an optional key, sampling settings and time limits. You can
keep several (for example Magnitude and LM Studio on the home PC, and a paid service for
emergencies) and switch between them in the chat's connection menu at any time, without
restarting. Aether never moves a chat to another connection, and never to a paid one, by itself.

| Type | Default address | Key | Where the model runs |
| --- | --- | --- | --- |
| Magnitude | `http://127.0.0.1:10100/inference/v1` | Only for another computer (Magnitude's network API key) | This computer, or your own server |
| LM Studio | `http://127.0.0.1:1234/v1` | Only if "Require authentication" is on | This computer, or your own server |
| Ollama | `http://127.0.0.1:11434/v1` | Optional | This computer, or your own server |
| OpenAI-compatible (llama.cpp, vLLM, …) | `http://localhost:8000/v1` | Optional | Wherever the server is |
| OpenAI | `https://api.openai.com/v1` | Required | OpenAI's servers (paid) |
| Anthropic | `https://api.anthropic.com` | Required | Anthropic's servers (paid) |
| Google Gemini | `https://generativelanguage.googleapis.com` | Required | Google's servers (paid) |
| DeepSeek | `https://api.deepseek.com/v1` | Required | DeepSeek's servers (paid) |
| OpenRouter | `https://openrouter.ai/api/v1` | Required | Many hosted models (paid) |

For every connection Aether shows the connection state (checked by asking the server for its
model list; "Connected" appears only after a real answer), the models the server lists, and
one plain message per kind of failure (not running, wrong address, key refused, model missing,
out of memory, context too long, time-out). Plain `http://` is accepted only on this computer
and on private networks; servers on the internet need `https://`, and certificate checks are
never skipped. Keys are stored with the system keychain (Electron `safeStorage`), bound to the
server they were saved for, and never written to settings, logs or backups.

## What each type can do

What Aether sends depends on what the server accepts. A setting a server does not support is
not sent, rather than sent and ignored.

| | Streaming | Cancel | Temperature / Top P / Max tokens | Top K | Reasoning effort | Server's own speeds | Model details from the server |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Magnitude | Yes | Yes | Yes | Yes | Yes, if the model lists efforts | Prompt and generation tok/s | Name, context, images, reasoning efforts |
| LM Studio | Yes | Yes | Yes | Yes | Sent; whether it has an effect depends on the model and the LM Studio version | No (Aether measures) | Loaded or not, quantization, context |
| Ollama | Yes | Yes | Yes | No (not in its OpenAI-compatible API) | No | No | No |
| OpenAI-compatible | Yes | Yes | Yes | Yes | Yes | If the server sends llama.cpp `timings` | If the list has them |
| OpenAI | Yes | Yes | Yes | No | Yes | No | No |
| Anthropic | Yes | Yes | Yes (temperature or top P) | No | No | No | No |
| Gemini | Yes | Yes | Yes | No | No | No | No |
| DeepSeek | Yes | Yes | Yes | No | No (choose a reasoning model instead) | No | No |
| OpenRouter | Yes | Yes | Yes | No | Yes | No | Name, context, images |

"Aether measures" means the tokens per second shown are counted by Aether from the first token
to the last, so they include network time; "server's own" figures are taken from the server's
answer as they are.

GPU offload, Flash Attention, KV-cache type and which quant is loaded are settings of the engine
(Magnitude or LM Studio), not of the chat API, so Aether has no switches for them.

## Magnitude

[Magnitude](https://magnitude.dev/) ([source](https://github.com/magnitudedev/magnitude),
Apache-2.0) is a local inference engine that places a model across VRAM, RAM and the SSD and can
use a small drafter model for speculative decoding. It is a separate program: Aether does not
contain or download it or any model. It is not the "Magnitude" browser-agent project.

1. Install Magnitude from magnitude.dev and download a model in its **Models** page. Magnitude
   lists only models it can run on your machine; GGUF files from LM Studio are found in place,
   and files it cannot run are listed under **Doesn't run in Magnitude yet**. Do not assume a
   GGUF runs in Magnitude because it runs in LM Studio.
2. Keep the Magnitude app open (or run `magnitude serve`).
3. In Aether: **Settings → AI assistant → Find local servers**, or **Add provider → Magnitude**.
   The address is `http://127.0.0.1:10100/inference/v1` (typing `http://127.0.0.1:10100` also
   works; Aether adds `/inference/v1`). No key is needed on the same computer.
4. Pick the model by the exact id the list shows. The first answer is slower because Magnitude
   loads the model then.

From a laptop: turn on **Settings → Network → Network access** in Magnitude on the home PC,
choose the private-network address (for example the Tailscale `100.x.y.z` address), copy the API
key, and in Aether on the laptop use `http://ADDRESS:10100/inference/v1` with that key. Never
forward port 10100 on your router. See [REMOTE_AI_SETUP.md](REMOTE_AI_SETUP.md).

If Magnitude cannot get enough memory for a model, Aether says so and suggests closing other
GPU programs (for example LM Studio with a model loaded), stopping other models in Magnitude or
choosing a smaller quant.

Magnitude and LM Studio can run side by side, but both hold models in GPU memory. With a 16 GB
card, unload the model in one before loading a large model in the other.

How much faster Magnitude is than LM Studio on a given PC is not known until it is measured:
use the AI Benchmark (Performance Center) with the same model family and the same prompts.

## Tested how

- Unit tests run the real AI client against local test servers that answer like LM Studio's and
  Magnitude's documented APIs (Mock API): addresses, model details, streaming, cancel, server
  timings, error codes (`tests/unit/ai-client.test.ts`, `tests/unit/magnitude.test.ts`).
- No real Magnitude, LM Studio or hosted model was run for these tests. Checks with real models
  on your PC are in [AI_SETUP.md](AI_SETUP.md#checking-with-your-own-models).

## Modes and their models

Settings → AI assistant → **Model for each mode** gives each mode its own connection, model and
values: Fast, Balanced, Deep thinking, Math, Coding, Vision, the translation and study modes and
your own. A field left empty uses the chat's connection. A suggestion for one 16 GB GPU, to be
checked with the benchmark, not a measured optimum:

| Mode | Model (example) | Values |
| --- | --- | --- |
| Fast | a 4B model (Qwen3-4B-Instruct-2507) | max tokens 512 |
| Balanced | Qwen3-30B-A3B | context 8192 |
| Deep thinking | Qwen3-30B-A3B or GPT-OSS-20B | reasoning effort high |
| Math | Qwen3-30B-A3B | temperature 0.2, context 4096–8192 |
| Coding | Qwen3-Coder-30B-A3B | temperature 0.3 |
| Vision | a model the server lists with image input | — |

Use only models your engine lists. Whether a model accepts images is taken from the server
(Magnitude and OpenRouter say so); for other servers Aether does not guess.

## AI Performance Center and AI Benchmark

`aether://performance` → **AI performance**, **This computer**, **Measurement history** and
**AI Benchmark**:

- Live figures for recent requests: time to first token, total time, tokens in and out, the
  server's own prompt and generation speed when it reports them, Aether's own tokens per second,
  and how much of the model's context the last request used (when the server says how long the
  context is).
- RAM total and free, and the graphics card Chromium reports. VRAM use and the AI server's own
  memory are shown as "not available": neither API reports them.
- History: up to 500 requests' figures kept on this computer, averaged per model. No text.
- Benchmark: 12 short tasks with known answers (algebra, geometry, logic, programming by reading
  code, reading comprehension, and one image task for models that accept images), sent with
  temperature 0 and at most 1,024 tokens to each chosen connection, one request at a time. Each
  answer is checked automatically ("Answer: …" line, numbers compared, alternatives such as
  "5 or 7" count as wrong), and accuracy is shown beside the speeds. Results stay on this
  computer (the last 30 runs). Paid services are never ticked by default.

To compare Magnitude, LM Studio and Ollama fairly, load the same model family and quant in each,
unload it in the others (they share the GPU), and run the same categories.
