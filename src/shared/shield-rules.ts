/**
 * Aether Shield's rule engine: the part of EasyList-style filter lists that Aether can apply
 * exactly, and nothing more.
 *
 * Kept: whole-domain rules `||example.com^`, optionally `$third-party` (or `$3p`), and
 * whole-domain exceptions `@@||example.com^`. A rule matches the domain and its subdomains.
 * Everything else (paths, wildcards, `domain=` limits, element hiding, scriptlets) is skipped and
 * counted, so a list never blocks more than its authors wrote for a whole domain. No code from a
 * list is ever run. This file has no imports so the build script can use it with plain Node.
 */

export type ShieldCategory = 'ads' | 'trackers';

export interface CompiledList {
  /** Domains blocked in every context. */
  block: string[];
  /** Domains blocked only when loaded by another site. */
  blockThirdParty: string[];
  /** Whole-domain exceptions. */
  allow: string[];
  /** Lines that were rules but could not be applied exactly. */
  skipped: number;
  /** "! Version:" from the list header, when present. */
  version: string | null;
}

const DOMAIN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

/** Parses filter list text. Limits keep a damaged or hostile list from using much memory. */
export function compileList(text: string, maxRules = 250_000): CompiledList {
  const block = new Set<string>();
  const blockThirdParty = new Set<string>();
  const allow = new Set<string>();
  let skipped = 0;
  let version: string | null = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('[')) continue;
    if (line.startsWith('!')) {
      const m = /^!\s*Version:\s*([\w.-]{1,40})/i.exec(line);
      if (m && !version) version = m[1] ?? null;
      continue;
    }
    if (block.size + blockThirdParty.size + allow.size >= maxRules) {
      skipped++;
      continue;
    }
    const exception = line.startsWith('@@');
    const body = exception ? line.slice(2) : line;
    const m = /^\|\|([a-z0-9.-]+)\^(?:\$(.+))?$/.exec(body);
    if (!m) {
      skipped++;
      continue;
    }
    const domain = m[1] as string;
    const options = m[2] ? m[2].split(',').map((o) => o.trim()) : [];
    if (!DOMAIN.test(domain) || !options.every((o) => o === 'third-party' || o === '3p')) {
      skipped++;
      continue;
    }
    if (exception) allow.add(domain);
    else if (options.length) blockThirdParty.add(domain);
    else block.add(domain);
  }
  return { block: [...block], blockThirdParty: [...blockThirdParty], allow: [...allow], skipped, version };
}

/** Second-level labels under which a site's own name is the third label (example.co.uk). */
const SECOND_LEVEL = new Set(['co', 'com', 'net', 'org', 'gov', 'edu', 'ac', 'or', 'ne', 'go', 'gob', 'mil', 'nic', 'ltd', 'plc', 'sch']);

/**
 * The site a host belongs to, close to its registrable domain ("news.example.co.uk" →
 * "example.co.uk"). Without the full public suffix list some hosts are grouped a little wider
 * or narrower; it is only used to tell first-party requests from third-party ones.
 */
export function siteOf(host: string): string {
  const h = host.toLowerCase().replace(/\.$/, '');
  if (/^[\d.]+$/.test(h) || h.includes(':')) return h;
  const parts = h.split('.');
  if (parts.length <= 2) return h;
  const sld = parts[parts.length - 2] as string;
  const tld = parts[parts.length - 1] as string;
  const take = tld.length === 2 && SECOND_LEVEL.has(sld) ? 3 : 2;
  return parts.slice(-take).join('.');
}

export interface ShieldMatch {
  category: ShieldCategory;
  /** The list domain that matched (the rule, in words: "requests to example.com"). */
  domain: string;
}

export class RuleSet {
  private readonly block = new Map<string, ShieldCategory>();
  private readonly thirdParty = new Map<string, ShieldCategory>();
  private readonly allow = new Set<string>();

  add(list: Pick<CompiledList, 'block' | 'blockThirdParty' | 'allow'>, category: ShieldCategory): void {
    for (const d of list.block) if (!this.block.has(d)) this.block.set(d, category);
    for (const d of list.blockThirdParty) if (!this.thirdParty.has(d)) this.thirdParty.set(d, category);
    for (const d of list.allow) this.allow.add(d);
  }

  get size(): number {
    return this.block.size + this.thirdParty.size;
  }

  /** Whether a request to `host`, made by a page of `pageHost`, is blocked, and by which rule. */
  match(host: string, pageHost: string | null): ShieldMatch | null {
    const h = host.toLowerCase();
    const candidates: string[] = [];
    let at = 0;
    for (let i = 0; i < 12; i++) {
      candidates.push(h.slice(at));
      const dot = h.indexOf('.', at);
      if (dot < 0) break;
      at = dot + 1;
    }
    if (candidates.some((c) => this.allow.has(c))) return null;
    for (const c of candidates) {
      const category = this.block.get(c);
      if (category) return { category, domain: c };
    }
    const thirdParty = pageHost !== null && siteOf(pageHost) !== siteOf(h);
    if (thirdParty) {
      for (const c of candidates) {
        const category = this.thirdParty.get(c);
        if (category) return { category, domain: c };
      }
    }
    return null;
  }
}

/**
 * The user's own rules: one per line, a domain ("ads.example.com" or "||ads.example.com^") to
 * block, or "@@" before it to always allow. Returns the rules and the lines that were not
 * understood, so the editor can point at them.
 */
export function parseCustomRules(text: string): { list: CompiledList; invalid: number[] } {
  const lines = text.split(/\r?\n/);
  const block: string[] = [];
  const allow: string[] = [];
  const invalid: number[] = [];
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line || line.startsWith('!') || line.startsWith('#')) return;
    const exception = line.startsWith('@@');
    const domain = (exception ? line.slice(2) : line).replace(/^\|\|/, '').replace(/\^$/, '').toLowerCase();
    if (!DOMAIN.test(domain)) return invalid.push(i + 1);
    (exception ? allow : block).push(domain);
  });
  return { list: { block, blockThirdParty: [], allow, skipped: 0, version: null }, invalid };
}
