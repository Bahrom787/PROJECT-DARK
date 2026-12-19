# Magnitude with Aether

[Magnitude](https://magnitude.dev/) ([source](https://github.com/magnitudedev/magnitude),
Apache-2.0) runs models on your own computer and spreads a model over VRAM, RAM and the SSD;
with a model that has a small drafter it can use speculative decoding. It is a separate program:
Aether does not contain or download Magnitude or any model. It is not the "Magnitude"
browser-agent project.

The details below follow Magnitude's API documentation as read on 2026-12-19
([docs/api](https://github.com/magnitudedev/magnitude/blob/main/docs/api/overview.mdx)). If your
version of Magnitude behaves differently, its own documentation wins.

## On the computer that runs the model

1. Install Magnitude from magnitude.dev.
2. In Magnitude's **Models** page, download a model or let it find the GGUF files you already
   have from LM Studio. Magnitude lists only models it can run on your machine; files it cannot
   run are under **Doesn't run in Magnitude yet**. A GGUF that runs in LM Studio does not
   necessarily run in Magnitude.
3. Keep the Magnitude app open (or run `magnitude serve`).
4. Check that it answers: open `http://127.0.0.1:10100/health` in any browser on that computer.

With a 16 GB graphics card (for example the RTX 5070 Ti), unload the model in LM Studio before
loading a large model in Magnitude: both keep models in GPU memory.

## In Aether

1. **Settings → AI assistant → Find local servers.** Aether looks for Magnitude at
   `127.0.0.1:10100` and offers to add it. Or **Add provider → Magnitude**.
2. The address is `http://127.0.0.1:10100/inference/v1`. Typing `http://127.0.0.1:10100` also
   works; Aether adds `/inference/v1`. No key is needed on the same computer.
3. **Check connection.** The status shows Connected and the models with their context length,
   whether they take pictures, and their reasoning efforts.
4. Pick the model by the id the list shows. The first answer is slower: Magnitude loads the
   model then.
5. Optional: give a mode its own connection in **Settings → AI assistant → Model for each
   mode**, for example Math on Magnitude and Coding on LM Studio.

Under every answer Aether shows Magnitude's own measurements: prompt speed and generation speed
in tokens per second, time to first token, tokens, and the cache.

## When something goes wrong

| What you see | What it means |
|---|---|
| Magnitude is not answering | The app is closed or still starting. Open Magnitude and press Check connection again. |
| Not enough memory for this model | Magnitude could not place the model. Close other GPU programs (LM Studio with a model loaded), stop other models in Magnitude, or pick a smaller quant. |
| The model is not installed | The id in Aether is not a model Magnitude has. Pick one from the list again. |
| The GPU stopped responding | The graphics driver reset. Restart Magnitude; if it repeats, update the driver. |

## From a laptop

Use the home computer's Magnitude only over a private network you trust (home Wi-Fi or a VPN
such as Tailscale):

1. On the home PC, in Magnitude: **Settings → Network → Network access**, choose the
   private-network address (for example the Tailscale `100.x.y.z` address) and copy the API key.
2. On the laptop, in Aether: Add provider → Magnitude, address
   `http://ADDRESS:10100/inference/v1`, and the key. The key is stored encrypted on the laptop
   only; sync never copies it.

**Never forward port 10100 on your router or open it to the internet.** On a work laptop, check
your company's rules first. More in [REMOTE_AI_SETUP.md](REMOTE_AI_SETUP.md).

## Comparing Magnitude with LM Studio

How much faster one is than the other on your PC is not known until it is measured. Use the
**AI Benchmark** in the Performance Center (`aether://performance`): run it once with Magnitude
and once with LM Studio, with the same model family and size, the same mode and no other GPU
programs open. Each run shows speed and how many of the 12 answers were right, and both runs are
saved on this computer.
