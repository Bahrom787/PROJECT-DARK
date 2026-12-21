/**
 * Pure helpers for spaces: workspace templates, the tab list kept in a saved set, and the
 * checks applied to a spaces export before anything from it is stored.
 */
import { msg } from './i18n';
import type { SavedTab, SpacesExport } from './types';

export const TAB_SET_LIMITS = { sets: 500, tabs: 500, importSpaces: 200 } as const;

export interface SpaceTemplate {
  id: string;
  name: string;
  icon: string;
  color: string;
  /** The AI mode chats start in, in a workspace made from this template. */
  aiMode: string | null;
}

/**
 * Starting points for a new workspace: a name, icon, colour and the AI mode its chats start in.
 * Everything can be changed afterwards in Settings → Workspaces. Names are English; show them with t(name).
 */
export const SPACE_TEMPLATES: SpaceTemplate[] = [
  { id: 'personal', name: msg('Personal'), icon: 'user', color: '#f472b6', aiMode: null },
  { id: 'study', name: msg('Study'), icon: 'education', color: '#a78bfa', aiMode: 'study' },
  { id: 'coding', name: msg('Coding'), icon: 'code', color: '#38bdf8', aiMode: 'coding' },
  { id: 'work', name: msg('Work'), icon: 'briefcase', color: '#7c9cff', aiMode: null },
  { id: 'research', name: msg('Research'), icon: 'search', color: '#2dd4bf', aiMode: 'research' },
  { id: 'reading', name: msg('Reading'), icon: 'book', color: '#fbbf24', aiMode: 'summarize' },
  { id: 'projects', name: msg('Projects'), icon: 'rocket', color: '#fb7185', aiMode: null },
];

/** Keeps web and Aether addresses only, with short titles; drops anything else. */
export function cleanTabs(list: unknown[]): SavedTab[] {
  const out: SavedTab[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== 'object') continue;
    const t = raw as Record<string, unknown>;
    if (typeof t['url'] !== 'string') continue;
    let url: URL;
    try {
      url = new URL(t['url']);
    } catch {
      continue;
    }
    if (!['http:', 'https:', 'aether:'].includes(url.protocol)) continue;
    out.push({ url: url.href.slice(0, 32_768), title: typeof t['title'] === 'string' ? t['title'].slice(0, 300) : '', pinned: t['pinned'] === true });
    if (out.length >= TAB_SET_LIMITS.tabs) break;
  }
  return out;
}

export type ImportedSpace = SpacesExport['spaces'][number];

const COLOR = /^#[0-9a-f]{3,8}$/i;

/**
 * Reads a spaces export. Throws for anything that is not one; drops spaces without a usable
 * shape, and keeps only the fields below, so an edited file cannot carry anything else in.
 */
export function parseSpacesExport(json: string): ImportedSpace[] {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error(msg('That file is not an Aether spaces export.'));
  }
  const d = data as Partial<SpacesExport> | null;
  if (!d || typeof d !== 'object' || d.format !== 'aether-spaces' || !Array.isArray(d.spaces)) throw new Error(msg('That file is not an Aether spaces export.'));
  if (typeof d.version !== 'number' || d.version > 1) throw new Error(msg('This export was made by a newer version of Aether.'));
  return cleanSpaces(d.spaces);
}

/** Keeps only the known fields of each space in a list read from a file (spaces export or backup). */
export function cleanSpaces(list: readonly unknown[]): ImportedSpace[] {
  const out: ImportedSpace[] = [];
  for (const raw of list.slice(0, TAB_SET_LIMITS.importSpaces)) {
    if (!raw || typeof raw !== 'object') continue;
    const r = raw as unknown as Record<string, unknown>;
    out.push({
      name: typeof r['name'] === 'string' && r['name'].trim() ? r['name'].trim().slice(0, 60) : msg('Imported'),
      icon: typeof r['icon'] === 'string' ? r['icon'].slice(0, 40) : 'layers',
      color: typeof r['color'] === 'string' && COLOR.test(r['color']) ? r['color'] : '#7c9cff',
      themeId: typeof r['themeId'] === 'string' ? r['themeId'].slice(0, 64) : null,
      profileName: typeof r['profileName'] === 'string' ? r['profileName'].slice(0, 60) : '',
      tabs: cleanTabs(Array.isArray(r['tabs']) ? r['tabs'] : []),
      archived: r['archived'] === true,
    });
  }
  return out;
}
