/**
 * The widget panel: a compact column of widgets on the right of the window, opened with one click
 * (toolbar button, or the clock in the sidebar). Widgets can be reordered, resized (S/M/L),
 * hidden and set up. The panel's to-do list and weather place are the new tab page's own, so
 * both show the same items.
 */
import { z } from 'zod';
import { msg } from './i18n';
import { clockSchema } from './clock';

export const PANEL_WIDGETS = ['clock', 'calendar', 'pomodoro', 'stopwatch', 'note', 'todo', 'weather', 'cpu', 'ram', 'vram', 'ai', 'aiSpeed'] as const;
export type PanelWidget = (typeof PANEL_WIDGETS)[number];

export const PANEL_WIDGET_LABELS: Record<PanelWidget, string> = {
  clock: msg('Clock'),
  calendar: msg('Calendar'),
  pomodoro: msg('Pomodoro timer'),
  stopwatch: msg('Stopwatch'),
  note: msg('Quick note'),
  todo: msg('To-do list'),
  weather: msg('Weather'),
  cpu: msg('Processor load'),
  ram: msg('Memory use'),
  vram: msg('Graphics memory (VRAM)'),
  ai: msg('AI connection'),
  aiSpeed: msg('Local AI speed'),
};

const itemSchema = z.object({
  id: z.string().min(1).max(64),
  type: z.enum(PANEL_WIDGETS),
  size: z.enum(['s', 'm', 'l']).default('m'),
  hidden: z.boolean().default(false),
});
export type PanelItem = z.infer<typeof itemSchema>;

export const DEFAULT_PANEL_ITEMS: PanelItem[] = [
  { id: 'clock', type: 'clock', size: 'm', hidden: false },
  { id: 'calendar', type: 'calendar', size: 'm', hidden: false },
  { id: 'pomodoro', type: 'pomodoro', size: 's', hidden: false },
  { id: 'stopwatch', type: 'stopwatch', size: 's', hidden: false },
  { id: 'note', type: 'note', size: 'm', hidden: false },
  { id: 'todo', type: 'todo', size: 'm', hidden: false },
  { id: 'weather', type: 'weather', size: 's', hidden: false },
  { id: 'cpu', type: 'cpu', size: 's', hidden: false },
  { id: 'ram', type: 'ram', size: 's', hidden: false },
  // Electron reports no reliable figure for graphics memory: hidden until the user adds it.
  { id: 'vram', type: 'vram', size: 's', hidden: true },
  { id: 'ai', type: 'ai', size: 's', hidden: false },
  { id: 'aiSpeed', type: 'aiSpeed', size: 's', hidden: false },
];

export const widgetPanelSchema = z
  .object({
    items: z.array(itemSchema).max(30).default(DEFAULT_PANEL_ITEMS),
    clock: clockSchema,
    /** The quick note (kept on this computer). */
    note: z.string().max(2000).default(''),
  })
  .default(() => ({ items: DEFAULT_PANEL_ITEMS, clock: clockSchema.parse(undefined), note: '' }));
export type WidgetPanelSettings = z.infer<typeof widgetPanelSchema>;

/** Moves an item one place up or down (or to an index), keeping the others in order. */
export function moveItem<T>(items: T[], from: number, to: number): T[] {
  if (from < 0 || from >= items.length || to < 0 || to >= items.length || from === to) return items;
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item as T);
  return next;
}

/** Elapsed time of a stopwatch: "1:02.3" under an hour, "1:02:03" above. */
export function formatStopwatch(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 100));
  const tenths = total % 10;
  const s = Math.floor(total / 10) % 60;
  const m = Math.floor(total / 600) % 60;
  const h = Math.floor(total / 36000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}.${tenths}`;
}
