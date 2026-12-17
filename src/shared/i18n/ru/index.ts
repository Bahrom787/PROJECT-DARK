import type { Dictionary } from '../index';
import { ai } from './ai';
import { common } from './common';
import { main } from './main';
import { pages } from './pages';
import { settings } from './settings';
import { studio } from './studio';
import { ui } from './ui';

/** All areas merged. An English text that appears in two areas must have the same translation in both (checked by the unit tests). */
export const RU: Dictionary = { ...common, ...settings, ...ui, ...ai, ...pages, ...studio, ...main };

export const RU_AREAS: Record<string, Dictionary> = { common, settings, ui, ai, pages, studio, main };
