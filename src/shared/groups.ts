/** Colours a tab group can have. Names are interface text (msg(), shown with t()). */
import { msg } from './i18n';

export const GROUP_COLORS: { value: string; name: string }[] = [
  { value: '#7c9cff', name: msg('Blue') },
  { value: '#34d399', name: msg('Green') },
  { value: '#f472b6', name: msg('Pink') },
  { value: '#fbbf24', name: msg('Yellow') },
  { value: '#a78bfa', name: msg('Purple') },
  { value: '#22d3ee', name: msg('Cyan') },
  { value: '#fb7185', name: msg('Red') },
];

export const GROUP_COLOR_VALUES = GROUP_COLORS.map((c) => c.value);
