/** Regression tests for the Aether 2.0 audit (stage 1). */
import { describe, expect, it } from 'vitest';
import { join } from 'node:path';
import { BrowserModel, newTabState } from '../../src/main/model';
import { failedUrlOf, isExternalAppUrl } from '../../src/shared/url';
import { uniquePath } from '../../src/main/managers/download-manager';

function setup(count = 4) {
  const model = new BrowserModel();
  const ws = model.activeWorkspaceId;
  const ids = Array.from({ length: count }, (_, i) => model.addTab(newTabState({ workspaceId: ws, profileId: 'default', url: `https://e${i}.com` })).id);
  return { model, ws, ids };
}

describe('groups', () => {
  it('puts members right after the first one, in order, with no outsider inside', () => {
    const { model, ws, ids } = setup();
    const [a, b, c, d] = ids as [string, string, string, string];
    const group = model.createGroup([b, a, d], 'G', '#fff')!;
    const order = model.tabsOf(ws).map((t) => t.id);
    expect(order).toEqual([b, a, d, c]);
    expect(model.tabsOf(ws).filter((t) => t.groupId === group.id).map((t) => t.id)).toEqual([b, a, d]);
  });
  it('removes a group left empty when its members join another', () => {
    const { model, ids } = setup();
    const first = model.createGroup([ids[0]!, ids[1]!], 'One', '#fff')!;
    model.createGroup([ids[0]!, ids[1]!], 'Two', '#000');
    expect(model.groups.some((g) => g.id === first.id)).toBe(false);
  });
});

describe('moving the active tab to another workspace', () => {
  it('hands the old workspace to its most recently used tab', () => {
    const { model, ws, ids } = setup(3);
    const other = model.createWorkspace({ name: 'B', icon: 'layers', color: '#fff', profileId: 'default', themeId: null });
    model.getTab(ids[0]!)!.lastActiveAt = 10;
    model.getTab(ids[1]!)!.lastActiveAt = 30;
    model.getTab(ids[2]!)!.lastActiveAt = 50;
    model.activate(ids[2]!);
    model.getTab(ids[1]!)!.lastActiveAt = 40;
    model.moveTab(ids[2]!, 0, other.id);
    expect(model.activeTabs[ws]).toBe(ids[1]);
  });
});

describe('session restore of error pages', () => {
  it('keeps the address that failed, not the error page', () => {
    const err = `aether://error/?${new URLSearchParams({ code: '-105', description: 'x', url: 'https://example.com/a?b=1' }).toString()}`;
    expect(failedUrlOf(err)).toBe('https://example.com/a?b=1');
    expect(failedUrlOf('https://example.com/')).toBe('https://example.com/');
    expect(failedUrlOf('aether://error/?url=javascript:alert(1)')).toBe('aether://error/?url=javascript:alert(1)');
  });
  it('persists the failed address for tabs on an error page', () => {
    const { model, ids } = setup(1);
    model.getTab(ids[0]!)!.url = 'aether://error/?code=-105&url=https%3A%2F%2Fdown.example%2F';
    const state = model.toPersisted(() => null);
    expect(state.tabs[0]!.url).toBe('https://down.example/');
  });
});

describe('links to other applications', () => {
  it('recognises app links and leaves browser schemes alone', () => {
    expect(isExternalAppUrl('mailto:a@b.c')).toBe(true);
    expect(isExternalAppUrl('zoommtg://zoom.us/join')).toBe(true);
    expect(isExternalAppUrl('tel:+998901234567')).toBe(true);
    for (const url of ['https://a.b', 'javascript:alert(1)', 'file:///etc/passwd', 'data:text/html,x', 'blob:https://a/1', 'chrome://settings', 'aether://settings', 'not a url']) {
      expect(isExternalAppUrl(url)).toBe(false);
    }
  });
});

describe('download names', () => {
  it('skips names that a running download has reserved', () => {
    const reserved = new Set([join('/d', 'a.zip')]);
    expect(uniquePath('/d', 'a.zip', (p) => reserved.has(p))).toBe(join('/d', 'a (1).zip'));
  });
});

describe('crash log', () => {
  it('keeps no page paths, queries or tokens', async () => {
    const { scrubLogText } = await import('../../src/main/crash-log');
    const out = scrubLogText('failed https://mail.example.com/inbox?id=42&token=abc at file:///C:/Users/me/a.js key sk-abcdefghijklmnop1234');
    expect(out).toContain('https://mail.example.com/…');
    expect(out).not.toContain('inbox');
    expect(out).not.toContain('Users');
    expect(out).not.toContain('abcdefghijklmnop');
  });
});
