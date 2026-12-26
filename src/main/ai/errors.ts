/**
 * Turns network failures and server answers into one clear message per cause, with the next
 * step the user can take. Pure functions, so every case is unit-tested.
 */
import type { AiErrorCode } from '@shared/ai';
import { translator, type Translator } from '@shared/i18n';
import type { AiProviderKind } from '@shared/settings';

export class AiError extends Error {
  /** The server was never reached, so nothing of the request left this computer. */
  neverSent = false;
  constructor(
    readonly code: AiErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'AiError';
  }
}

export interface ErrorContext {
  kind: AiProviderKind;
  name: string;
  baseUrl: string;
  model?: string;
  /** Translates the messages into the interface language; English when left out. */
  t?: Translator['t'];
}

const english = translator('en').t;

const SNIPPET = 300;

function hostOf(url: string): string {
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

/** Pulls a readable message out of an error body: OpenAI-style JSON, plain text or HTML. */
export function errorBodyText(body: string): string {
  const trimmed = body.trim();
  if (!trimmed) return '';
  try {
    const json = JSON.parse(trimmed) as { error?: unknown; message?: unknown; detail?: unknown };
    const err = json.error;
    if (typeof err === 'string') return err.slice(0, SNIPPET);
    if (err && typeof err === 'object' && typeof (err as { message?: unknown }).message === 'string') {
      return ((err as { message: string }).message).slice(0, SNIPPET);
    }
    if (typeof json.message === 'string') return json.message.slice(0, SNIPPET);
    if (typeof json.detail === 'string') return json.detail.slice(0, SNIPPET);
  } catch {
    // Not JSON.
  }
  return trimmed.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, SNIPPET);
}

/** Recognises causes from the server's own words. Checked before the HTTP status. */
export function classifyMessage(text: string, ctx: ErrorContext): AiError | null {
  const t = ctx.t ?? english;
  const lmStudio = ctx.kind === 'lmstudio';
  if (/out of memory|insufficient (?:memory|vram)|not enough (?:memory|vram)|failed to allocate|\boom\b|cudaMalloc|unable to allocate/i.test(text)) {
    return new AiError(
      'out-of-memory',
      lmStudio
        ? t('The model ran out of memory. In LM Studio, load it again with a shorter context length, fewer layers offloaded to the GPU or a smaller quantization, then try again.')
        : t('The server ran out of memory for this model. Use a smaller model or a shorter context, then try again.'),
    );
  }
  if (/context (?:length|window|size)|n_ctx|maximum context|too many tokens|exceeds? the (?:context|maximum)|prompt is too long|context overflow/i.test(text)) {
    return new AiError(
      'context-overflow',
      lmStudio
        ? t('The conversation is longer than the context the model was loaded with. Start a new chat, send less page text, or load the model with a longer context in LM Studio.')
        : t("The conversation is longer than the model's context window. Start a new chat or send less page text."),
    );
  }
  // A picture went to a model that reads only text (LM Studio, llama.cpp, vLLM, Ollama, OpenRouter).
  if (
    /(?:does(?: not|n['’]t)|do(?: not|n['’]t)|cannot|can['’]?t|not) (?:support|accept|process|handle|read) (?:any )?(?:image|picture|vision|visual|multi-?modal)|(?:image|vision|multi-?modal)s?(?:_url)?(?![^.]{0,40}\b(?:format|type|size|dimensions?|resolution|encoding)\b)[^.]{0,40}(?:not supported|unsupported|not enabled)|image(?:s|_url)?\W[^.]{0,30}only supported (?:by|for|with)|unknown variant \W?image|mmproj|not (?:a )?(?:multi-?modal|vision)(?: model)?|no endpoints found that support image/i.test(
      text,
    )
  ) {
    return new AiError('no-vision', t('The model "{model}" cannot read pictures. Choose a model with vision (its page or its list usually says "vision", "VL" or "multimodal").', { model: ctx.model ?? '' }));
  }
  if (/no models? (?:is |are )?loaded|no model loaded|load a model/i.test(text)) {
    return new AiError(
      'no-model-loaded',
      t('No model is loaded in LM Studio. Load one in LM Studio (or run "lms load"), or turn on just-in-time model loading in its server settings.'),
    );
  }
  if (/model[^.]{0,80}(?:not found|does not exist|not available|unknown)|no model (?:with|named|found)|invalid model/i.test(text)) {
    return new AiError(
      'model-not-found',
      lmStudio
        ? t('The model "{model}" is not available on {name}. Download or load it in LM Studio, or pick another model from the list.', { model: ctx.model ?? '', name: ctx.name })
        : t('The model "{model}" is not available on {name}. Pick another model from the list.', { model: ctx.model ?? '', name: ctx.name }),
    );
  }
  return null;
}

/** The "code" of an OpenAI-style error body ({ error: { code } }), if there is one. */
export function errorBodyCode(body: string): string | undefined {
  try {
    const code = (JSON.parse(body.trim()) as { error?: { code?: unknown } }).error?.code;
    return typeof code === 'string' ? code.slice(0, 60) : undefined;
  } catch {
    return undefined;
  }
}

/** Error codes that Magnitude (and llama.cpp-style servers) send for causes the user can fix. */
export function classifyCode(code: string | undefined, ctx: ErrorContext): AiError | null {
  if (!code) return null;
  const t = ctx.t ?? english;
  if (code === 'memory_shortage' || code === 'insufficient_memory') {
    return new AiError(
      'out-of-memory',
      ctx.kind === 'magnitude'
        ? t('Magnitude could not get enough memory to load this model. Close other programs that use the GPU (for example LM Studio with a model loaded), stop other models in Magnitude, or pick a smaller quant, then try again.')
        : t('The server ran out of memory for this model. Use a smaller model or a shorter context, then try again.'),
    );
  }
  if (code === 'device_lost') {
    return new AiError('server', t('The graphics card stopped responding while {name} ran the model. Try again; if it keeps happening, update the GPU driver or use a smaller model.', { name: ctx.name }));
  }
  if (code === 'model_not_installed' || code === 'model_not_found') {
    return new AiError('model-not-found', t('The model "{model}" is not available on {name}. Pick another model from the list.', { model: ctx.model ?? '', name: ctx.name }));
  }
  if (code === 'context_length_exceeded') {
    return new AiError('context-overflow', t("The conversation is longer than the model's context window. Start a new chat or send less page text."));
  }
  return null;
}

export function classifyHttpError(status: number, body: string, ctx: ErrorContext): AiError {
  const fromCode = classifyCode(errorBodyCode(body), ctx);
  if (fromCode) return fromCode;
  const text = errorBodyText(body);
  const fromText = classifyMessage(text, ctx);
  if (fromText) return fromText;
  const t = ctx.t ?? english;
  const { name, baseUrl } = ctx;
  if (status === 401 || status === 403) {
    return new AiError(
      'unauthorized',
      ctx.kind === 'lmstudio'
        ? t("LM Studio refused the request ({status}) because it requires an API token. Create one in LM Studio's server settings and paste it in Settings → AI assistant.", { status })
        : t('{name} refused the request ({status}). Check the API key in Settings → AI assistant.', { name, status }),
    );
  }
  if (status === 404) {
    return ctx.model
      ? new AiError('model-not-found', t('{name} has no model "{model}" or no chat API at {baseUrl}. Check the model and the address (it usually ends in /v1).', { name, model: ctx.model, baseUrl }))
      : new AiError('bad-address', t('{name} has no API at {baseUrl}. Check the address (for LM Studio it is usually http://127.0.0.1:1234/v1).', { name, baseUrl }));
  }
  if (status === 429) return new AiError('rate-limited', `${t('{name} is limiting requests (429). Wait a moment and try again.', { name })}${text ? ` ${text}` : ''}`);
  if (status >= 500) return new AiError('server', text ? t('{name} had an error ({status}): {text}', { name, status, text }) : t('{name} had an error ({status}).', { name, status }));
  return new AiError('unknown', text ? t('{name} answered {status}: {text}', { name, status, text }) : t('{name} answered {status}.', { name, status }));
}

export type TimeoutPhase = 'connect' | 'first-token' | 'idle';

export function timeoutError(phase: TimeoutPhase, seconds: number, ctx: ErrorContext): AiError {
  const t = ctx.t ?? english;
  if (phase === 'connect') {
    return new AiError('timeout', t('{name} did not answer within {seconds} s at {host}. Check that the server is running and reachable.', { name: ctx.name, seconds, host: hostOf(ctx.baseUrl) }));
  }
  if (phase === 'first-token') {
    return new AiError(
      'timeout',
      ctx.kind === 'lmstudio'
        ? t('The model did not start answering within {seconds} s. A large model may still be loading in LM Studio: wait and try again, or raise the limit in Settings → AI assistant.', { seconds })
        : t('The model did not start answering within {seconds} s. A large model may still be loading: wait and try again, or raise the limit in Settings → AI assistant.', { seconds }),
    );
  }
  return new AiError('timeout', t('The answer stopped for {seconds} s, so Aether ended the request.', { seconds }));
}

/** No connection was made. A reset or an empty answer is not here: by then the request may have arrived. */
const NEVER_CONNECTED = /ERR_CONNECTION_REFUSED|ECONNREFUSED|ERR_ADDRESS_UNREACHABLE|EHOSTUNREACH|ENETUNREACH|ERR_NAME_NOT_RESOLVED|ENOTFOUND|EAI_AGAIN|ERR_CONNECTION_TIMED_OUT|ERR_CERT_|ERR_SSL_|ERR_INTERNET_DISCONNECTED/;

const networkMessage = (error: unknown) => (error instanceof Error ? `${error.message} ${String((error as { cause?: unknown }).cause ?? '')}` : String(error));

/** Errors thrown by Electron's net.fetch carry Chromium's net::ERR_* names. */
export function classifyNetworkError(error: unknown, ctx: ErrorContext): AiError {
  if (error instanceof AiError) return error;
  const classified = classifyNetwork(networkMessage(error), ctx);
  classified.neverSent = NEVER_CONNECTED.test(networkMessage(error));
  return classified;
}

function classifyNetwork(message: string, ctx: ErrorContext): AiError {
  const t = ctx.t ?? english;
  const host = hostOf(ctx.baseUrl);
  if (/ERR_CONNECTION_REFUSED|ECONNREFUSED|ERR_ADDRESS_UNREACHABLE|EHOSTUNREACH|ENETUNREACH|ERR_CONNECTION_RESET|ECONNRESET|ERR_EMPTY_RESPONSE/.test(message)) {
    return new AiError(
      'unreachable',
      ctx.kind === 'lmstudio'
        ? t('LM Studio is not answering at {host}. Open LM Studio, start the server in the Developer tab (or run "lms server start"), then check again.', { host })
        : ctx.kind === 'magnitude'
          ? t('Magnitude is not answering at {host}. Open the Magnitude app (or run "magnitude serve"), then check again. From another computer, turn on Network access in Magnitude first.', { host })
          : t('Nothing is answering at {host}. Make sure {name} is running and the address is right.', { host, name: ctx.name }),
    );
  }
  if (/ERR_NAME_NOT_RESOLVED|ENOTFOUND|EAI_AGAIN/.test(message)) {
    return new AiError('not-found-host', t('The address {host} could not be found. Check the server address, and that your private network (for example Tailscale) is connected.', { host }));
  }
  if (/ERR_CONNECTION_TIMED_OUT|ETIMEDOUT|ERR_TIMED_OUT/.test(message)) {
    return new AiError('timeout', t('The connection to {host} timed out. Check that the server is running and reachable.', { host }));
  }
  if (/ERR_CERT_|ERR_SSL_|CERT_|certificate/i.test(message)) {
    return new AiError('tls', t('The certificate of {host} is not trusted, so Aether did not connect. Aether never skips certificate checks.', { host }));
  }
  if (/ERR_INTERNET_DISCONNECTED/.test(message)) return new AiError('unreachable', t('This computer is offline.'));
  return new AiError('unknown', message.trim().slice(0, SNIPPET) || t('The request failed.'));
}
