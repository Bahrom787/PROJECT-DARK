/**
 * What the browser knows about the model a request goes to (Aether 2.3): its reasoning efforts
 * and whether it takes pictures, whichever connection a mode sends to.
 */
import { listedEfforts, type AiConnectionStatus, type ReasoningEffort } from './ai';
import { networkOfUrl } from './network';
import type { AiProviderConfig } from './settings';

/**
 * Where the status of the target connection comes from: the connection the page already watches,
 * a one-time check (a server on this computer or the private network), or only what is already
 * known (a server on the internet is never asked without the user).
 */
export function statusSourceFor(target: Pick<AiProviderConfig, 'id' | 'baseUrl'> | null, active: Pick<AiProviderConfig, 'id'> | null): 'connection' | 'probe' | 'known' {
  if (!target || (active && target.id === active.id)) return 'connection';
  return networkOfUrl(target.baseUrl) === 'internet' ? 'known' : 'probe';
}

export interface ModelCapabilities {
  /** Efforts the server lists for the model; null when it lists none (no control is shown). */
  efforts: ReasoningEffort[] | null;
  /** true / false when the server says so; undefined when nobody knows. */
  vision: boolean | undefined;
  /** The server lists this model. */
  known: boolean;
}

export function modelCapabilities(status: AiConnectionStatus | null | undefined, modelId: string): ModelCapabilities {
  const info = modelId ? status?.models.find((m) => m.id === modelId) : undefined;
  return { efforts: listedEfforts(info), vision: info?.vision, known: !!info };
}
