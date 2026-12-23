/**
 * Smart Model Routing (Aether 2.3). When it is on and the user has not picked a mode for the
 * chat, a message goes to the mode that fits it (math, code, translation, pictures), and so to
 * the connection and model the user set for that mode in Settings → AI assistant → Modes.
 *
 * Rules that keep it safe and predictable:
 * - A mode the user picked always wins; routing only replaces the default mode.
 * - Routing never moves a request to a server on the internet that the chat was not already
 *   using: a question meant for the computer at home is not sent to a cloud service by itself.
 * - The answer says which mode was used, so the user can see and change it.
 */
import { networkOfUrl } from './network';
import type { AiProviderConfig } from './settings';

export type RoutedTask = 'math' | 'coding' | 'translate' | 'vision';

export interface RouteGuess {
  task: RoutedTask;
  /** The built-in mode for the task. */
  mode: string;
}

const CODE_RE = /```|^\s*(import|export|from|def|class|function|const|let|var|public|private|#include|package|using|SELECT|INSERT|UPDATE)\b|=>|;\s*$|\{\s*$|^\s*\}/m;
const MATH_WORDS = /\b(solve|equation|integral|derivative|limit|simplify|factor|prove|inequality|matrix|probability)\b|реши|решите|уравнени|интеграл|производн|предел|упрост|неравенств|докаж|вероятност|tenglama|integral|hosila|tengsizlik|soddalashtir|isbotla/i;
const MATH_SIGNS = /\\(frac|sqrt|int|sum|lim|cdot|pi)\b|[∫√∑π≤≥≠]|\$[^$]+\$|\b[a-z]\s*\^\s*\d|\d\s*[+\-*/^]\s*\d.*=|=\s*0\b|\bx\s*=|log\s*_?\d|\bsin|\bcos|\btan/i;
// No \b here: in JavaScript it does not see word edges in Cyrillic text.
const TRANSLATE_RE = /^\s*(translate|переведите|переведи|перевести|tarjima\s+qiling|tarjima\s+qil|tarjima)(?=[\s:,.!]|$)/i;

function translateTarget(text: string): 'ru' | 'en' | 'uz' | null {
  const t = text.toLowerCase();
  if (/(into|to)\s+english|на\s+английск|inglizchaga|ingliz tiliga/.test(t)) return 'en';
  if (/(into|to)\s+russian|на\s+русск|ruschaga|rus tiliga/.test(t)) return 'ru';
  if (/(into|to)\s+uzbek|на\s+узбекск|oʻzbekchaga|o'zbekchaga|ozbekchaga|o‘zbek tiliga/.test(t)) return 'uz';
  return null;
}

/** What a message looks like it needs, or null for an ordinary question. */
export function guessTask(text: string, hasImages: boolean, locale: string): RouteGuess | null {
  if (hasImages) return { task: 'vision', mode: 'vision' };
  const sample = text.slice(0, 4000);
  if (TRANSLATE_RE.test(sample)) {
    const target = translateTarget(sample.slice(0, 200)) ?? (locale === 'ru' || locale === 'uz' ? locale : 'en');
    return { task: 'translate', mode: `translate-${target}` };
  }
  if (CODE_RE.test(sample)) return { task: 'coding', mode: 'coding' };
  if (MATH_WORDS.test(sample) || MATH_SIGNS.test(sample)) return { task: 'math', mode: 'math' };
  return null;
}

/**
 * Whether a request may be routed from the connection it would use to another one: only to the
 * same connection, or to one on this computer or the private network.
 */
export function routeAllowed(from: Pick<AiProviderConfig, 'id'> | null, to: Pick<AiProviderConfig, 'id' | 'baseUrl'> | null): boolean {
  if (!to) return false;
  if (from && from.id === to.id) return true;
  return networkOfUrl(to.baseUrl) !== 'internet';
}
