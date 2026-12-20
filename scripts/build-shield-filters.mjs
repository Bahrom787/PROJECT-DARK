/**
 * Builds Aether Shield's bundled filter data from a checkout of the EasyList repository
 * (https://github.com/easylist/easylist). Only whole-domain rules are kept (see
 * src/shared/shield-rules.ts). The result is a derivative of EasyList and EasyPrivacy and is
 * distributed under CC BY-SA 3.0, as their licence allows; see src/main/shield/NOTICE.md.
 *
 *   node scripts/build-shield-filters.mjs /path/to/easylist
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { compileList } from '../src/shared/shield-rules.ts';

const repo = resolve(process.argv[2] ?? '');
const files = {
  ads: ['easylist/easylist_adservers.txt', 'easylist/easylist_thirdparty.txt'],
  trackers: [
    'easyprivacy/easyprivacy_trackingservers.txt',
    'easyprivacy/easyprivacy_trackingservers_general.txt',
    'easyprivacy/easyprivacy_trackingservers_admiral.txt',
    'easyprivacy/easyprivacy_trackingservers_international.txt',
    'easyprivacy/easyprivacy_trackingservers_mining.txt',
    'easyprivacy/easyprivacy_trackingservers_notifications.txt',
    'easyprivacy/easyprivacy_trackingservers_thirdparty.txt',
    'easyprivacy/easyprivacy_thirdparty.txt',
  ],
};
const commit = execFileSync('git', ['-C', repo, 'log', '-1', '--format=%H %cI'], { encoding: 'utf8' }).trim().split(' ');
const out = { format: 'aether-shield', version: 1, builtFrom: { repository: 'https://github.com/easylist/easylist', commit: commit[0], date: commit[1] }, lists: {} };
for (const [category, names] of Object.entries(files)) {
  const text = names.map((n) => readFileSync(join(repo, n), 'utf8')).join('\n');
  const list = compileList(text);
  out.lists[category] = { block: list.block.sort(), blockThirdParty: list.blockThirdParty.sort(), allow: list.allow.sort(), skipped: list.skipped };
  console.warn(category, 'block', list.block.length, 'third-party', list.blockThirdParty.length, 'skipped', list.skipped);
}
writeFileSync(new URL('../src/main/shield/filters.json', import.meta.url), JSON.stringify(out));
