/**
 * Quick Access: sites and web apps pinned in the sidebar. A pinned site opens like any page, in
 * a normal tab of Aether (each tab is its own Chromium view, not an embedded frame), so sites
 * that refuse to be embedded work, and no site's protection against embedding is turned off.
 * "Split View" opens it in a tab next to the current one; "Workspace" opens it in the workspace
 * chosen for it.
 */
import { z } from 'zod';
import { isAllowedTabUrl } from './url';

export const QUICK_OPEN = ['tab', 'split', 'workspace'] as const;
export type QuickOpen = (typeof QUICK_OPEN)[number];

const itemSchema = z.object({
  id: z.string().min(1).max(64),
  title: z.string().min(1).max(60),
  url: z
    .string()
    .min(1)
    .max(2048)
    .refine((u) => /^https?:\/\//i.test(u), 'Only http and https addresses can be pinned'),
  /** One emoji or up to 2 letters; null shows the site's icon, or its first letter. */
  icon: z.string().max(8).nullable().default(null),
  color: z.string().max(16).regex(/^#[0-9a-fA-F]{3,8}$/).nullable().default(null),
  groupId: z.string().max(64).nullable().default(null),
  open: z.enum(QUICK_OPEN).default('tab'),
  /** For "workspace": where it opens. null or a removed workspace: the current one. */
  workspaceId: z.string().max(64).nullable().default(null),
});
export type QuickItem = z.infer<typeof itemSchema>;

const groupSchema = z.object({ id: z.string().min(1).max(64), name: z.string().min(1).max(40), collapsed: z.boolean().default(false) });
export type QuickGroup = z.infer<typeof groupSchema>;

export const quickAccessSchema = z
  .object({
    enabled: z.boolean().default(true),
    items: z.array(itemSchema).max(60).default([]),
    groups: z.array(groupSchema).max(12).default([]),
  })
  .default({ enabled: true, items: [], groups: [] });
export type QuickAccess = z.infer<typeof quickAccessSchema>;

/** Suggestions shown in the "Pin a site" dialog. Pinned only when the user picks one. */
export const QUICK_SUGGESTIONS: { title: string; url: string }[] = [
  { title: 'GitHub', url: 'https://github.com/' },
  { title: 'YouTube', url: 'https://www.youtube.com/' },
  { title: 'Google Calendar', url: 'https://calendar.google.com/' },
  { title: 'Gmail', url: 'https://mail.google.com/' },
  { title: 'ChatGPT', url: 'https://chatgpt.com/' },
  { title: 'Claude', url: 'https://claude.ai/' },
  { title: 'Desmos', url: 'https://www.desmos.com/calculator' },
  { title: 'Notion', url: 'https://www.notion.so/' },
];

/** A web address the user can pin: http(s) only, normalised; null when not allowed. */
export function pinnableUrl(raw: string): string | null {
  let text = raw.trim();
  if (!text) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(text)) text = `https://${text}`;
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (!url.hostname || url.username || url.password) return null;
  return isAllowedTabUrl(url.href) ? url.href : null;
}

/** Whether an open tab already shows this pinned site (same origin and path start). */
export function sameSite(tabUrl: string, pinned: string): boolean {
  try {
    const a = new URL(tabUrl);
    const b = new URL(pinned);
    return a.origin === b.origin && a.pathname.startsWith(b.pathname.replace(/\/$/, ''));
  } catch {
    return false;
  }
}

/** The text shown when a pinned site has no icon: its emoji, or the first letter of its name. */
export function quickLabel(item: Pick<QuickItem, 'icon' | 'title'>): string {
  return item.icon?.trim() || (item.title.trim()[0] ?? '?').toUpperCase();
}
