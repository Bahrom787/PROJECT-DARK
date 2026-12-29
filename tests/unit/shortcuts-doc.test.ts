/** docs/SHORTCUTS.ru.md is written for a person who tests by hand, so it must say what the code does. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COMMANDS, defaultKeybindings, formatAccelerator, type CommandId } from '@shared/commands';
import { translate } from '@shared/i18n';

const doc = readFileSync('docs/SHORTCUTS.ru.md', 'utf8');
const rows = new Map(
  doc
    .split('## Клавиши внутри окон')[0]!
    .split(/\r?\n/)
    .map((line) => line.split(' | '))
    .filter((cells) => cells.length === 3)
    .map(([title, windows, mac]) => [title!.replace(/^\| /, ''), [windows, mac!.replace(/ \|$/, '')]] as const),
);
const shown = (accelerator: string | null, platform: string) => `\`${formatAccelerator(accelerator, platform).replace('Left', '←').replace('Right', '→')}\``;

describe('the list of shortcuts for testers', () => {
  const windows = defaultKeybindings('win32');
  const mac = defaultKeybindings('darwin');
  const numbered = /^tab\.select\d$/;

  it('has every command with its default keys', () => {
    for (const { id, title } of COMMANDS.filter((c) => !numbered.test(c.id))) {
      const name = translate('ru', title);
      if (windows[id] === null) expect(doc, id).toMatch(new RegExp(`Без сочетания по умолчанию[^#]*${name.replace(/[()]/g, '\\$&')}`));
      else expect(rows.get(name), id).toEqual([shown(windows[id], 'win32'), shown(mac[id], 'darwin')]);
    }
  });

  it('describes the numbered tabs in one row', () => {
    const range = (keys: Record<CommandId, string | null>, platform: string) => `${shown(keys['tab.select1'], platform)} … ${shown(keys['tab.select8'], platform)}`;
    expect(rows.get('Перейти к вкладке с номером 1–8')).toEqual([range(windows, 'win32'), range(mac, 'darwin')]);
  });
});
