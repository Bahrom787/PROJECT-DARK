/**
 * Aether Shield on iOS: the desktop's lists, settings and site exceptions, applied by WebKit's
 * content rules instead of request by request. What is not possible is counting what was blocked.
 */
import { ShieldManager as DesktopShield } from '../../../src/main/shield/shield-manager';
import { parseCustomRules } from '@shared/shield-rules';
import type { SettingsManager } from '../../../src/main/managers/settings-manager';
import type { AppDatabase } from '../../../src/main/db/database';
import { contentRules, RULES_FORMAT } from '../content-rules';
import { host } from '../host';
import { VERSION } from '../version';

/** A short fingerprint of a text, to name what was compiled from it. */
function fingerprint(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 33) ^ text.charCodeAt(i)) >>> 0;
  return `${h.toString(36)}-${text.length}`;
}

export class ShieldManager extends DesktopShield {
  private installing = Promise.resolve();

  constructor(db: AppDatabase, private readonly store: SettingsManager, onCounts: (counts: Record<number, number>) => void) {
    super(db, store, onCounts);
    store.on('change', (next, previous) => {
      if (next.shield !== previous.shield) this.configure();
      if (next.privacy !== previous.privacy) this.configure();
    });
    this.configure();
  }

  /** Which lists apply where; WebKit gets them with the next page that opens. */
  private configure(): void {
    const { enabled, ads, trackers, sites } = this.store.get().shield;
    host.post('shield.configure', { enabled, ads, trackers, sites, gpc: this.store.get().privacy.sendGlobalPrivacyControl });
  }

  protected override async rebuild(): Promise<void> {
    await super.rebuild();
    this.installing = this.installing.then(() => this.install()).catch((error: unknown) => console.error('[shield]', error));
    await this.installing;
  }

  /** WebKit compiles the lists once and keeps them; only changed ones are made again. */
  private async install(): Promise<void> {
    const lists = this.currentLists();
    if (!lists) return;
    const own = this.store.get().shield.customRules;
    const custom = parseCustomRules(own).list;
    const ownMark = fingerprint(custom.allow.join());
    const mark = (version: string | null) => `${RULES_FORMAT}-${version ?? VERSION}-${ownMark}`;
    const wanted = {
      ads: { name: `ads-${mark(lists.ads.version)}-${lists.ads.block.length}`, rules: () => contentRules(lists.ads, custom.allow) },
      trackers: { name: `trackers-${mark(lists.trackers.version)}-${lists.trackers.block.length}`, rules: () => contentRules(lists.trackers, custom.allow) },
      custom: { name: `custom-${RULES_FORMAT}-${fingerprint(own)}`, rules: () => contentRules({ block: custom.block, blockThirdParty: [], allow: [] }, custom.allow) },
    };
    for (const [category, { name, rules }] of Object.entries(wanted)) {
      if (await host.request<boolean>('shield.use', { category, name })) continue;
      await host.request('shield.compile', { category, name, rules: rules() });
    }
  }
}
