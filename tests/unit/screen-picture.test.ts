/** Kept pictures of the screen: file names, and that deleting them touches nothing else. */
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ desktopCapturer: {}, nativeImage: {} }));
const { PictureStore, pictureBytes, pictureFileName } = await import('../../src/main/screen/picture');

const dir = mkdtempSync(join(tmpdir(), 'aether-screen-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('kept pictures', () => {
  it('have the time in their name and the right type', () => {
    expect(pictureFileName(new Date(2026, 11, 26, 9, 5, 7), 'png')).toBe('screen-2026-12-26-090507.png');
    expect(pictureFileName(new Date(2026, 11, 26, 9, 5, 7), 'jpg', 2)).toBe('screen-2026-12-26-090507-2.jpg');
    expect(pictureBytes('data:image/jpeg;base64,AAEC')).toEqual({ bytes: Buffer.from([0, 1, 2]), type: 'jpg' });
  });
  it('are written side by side, counted and deleted, and other files stay', async () => {
    const store = new PictureStore(join(dir, 'kept'));
    expect(await store.usage()).toEqual({ count: 0, bytes: 0 });
    const now = new Date(2026, 0, 2, 3, 4, 5);
    await store.save('data:image/png;base64,AAEC', now);
    await store.save('data:image/png;base64,AAECAw==', now);
    writeFileSync(join(dir, 'kept', 'my notes.txt'), 'mine');
    expect(await store.usage()).toEqual({ count: 2, bytes: 7 });
    expect(await store.clear()).toBe(2);
    expect(readdirSync(join(dir, 'kept'))).toEqual(['my notes.txt']);
  });
});
