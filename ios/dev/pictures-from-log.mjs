/** Takes the pictures out of a job's log (see log-pictures.sh): node pictures-from-log.mjs <log> <folder> */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

const [log, folder] = process.argv.slice(2);
mkdirSync(folder, { recursive: true });
const lines = readFileSync(log, 'utf8').split('\n').map((l) => l.replace(/^\S+Z /, '').trim());
for (let i = 0; i < lines.length; i++) {
  if (lines[i] !== 'PICTURE') continue;
  const name = basename(lines[i + 1]);
  const end = lines.indexOf('PICTURE-END', i);
  writeFileSync(join(folder, `${name}.jpg`), Buffer.from(lines.slice(i + 2, end).join(''), 'base64'));
  console.warn(name);
  i = end;
}
