/**
 * Aether Shield's lists as WebKit content rules. WebKit applies them in its own processes, so
 * they work for every request of a page, and Aether learns neither what a page asked for nor
 * how much was blocked.
 */
import type { CompiledList } from '@shared/shield-rules';

interface Rule {
  trigger: Record<string, unknown>;
  action: { type: 'block' | 'ignore-previous-rules' };
}

/** Changes when the rules below are made differently, so that kept compiled lists are made again. */
export const RULES_FORMAT = 1;

/** The domain and its subdomains, over http, https and web sockets. */
const filter = (domain: string) => `^[a-z]+://([^/?#]*[.@])?${domain.replace(/\./g, '\\.')}[/:?]`;

export function contentRules(list: Pick<CompiledList, 'block' | 'blockThirdParty' | 'allow'>, alwaysAllow: readonly string[] = []): string {
  const rules: Rule[] = [
    ...list.block.map((d): Rule => ({ trigger: { 'url-filter': filter(d) }, action: { type: 'block' } })),
    ...list.blockThirdParty.map((d): Rule => ({ trigger: { 'url-filter': filter(d), 'load-type': ['third-party'] }, action: { type: 'block' } })),
    ...[...list.allow, ...alwaysAllow].map((d): Rule => ({ trigger: { 'url-filter': filter(d) }, action: { type: 'ignore-previous-rules' } })),
  ];
  if (!rules.length) return '[]';
  // The page that is being opened is never blocked, only what it loads.
  rules.push({ trigger: { 'url-filter': '.*', 'resource-type': ['document'], 'load-context': ['top-frame'] }, action: { type: 'ignore-previous-rules' } });
  return JSON.stringify(rules);
}
