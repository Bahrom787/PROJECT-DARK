/** Kept pictures of the screen: file names, and that deleting them touches nothing else. */
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';

vi.mock('electron', () => ({ desktopCapturer: {}, nativeImage: {} }));
const { PictureStore, blackOut, pictureFileName, pictureType } = await import('../../src/main/screen/picture');

const dir = mkdtempSync(join(tmpdir(), 'aether-screen-'));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('kept pictures', () => {
  it('have the time in their name and the right type', () => {
    expect(pictureFileName(new Date(2026, 11, 26, 9, 5, 7), 'png')).toBe('screen-2026-12-26-090507.png');
    expect(pictureFileName(new Date(2026, 11, 26, 9, 5, 7), 'jpg', 2)).toBe('screen-2026-12-26-090507-2.jpg');
    expect(pictureType(Buffer.from([0x89, 0x50]))).toBe('png');
    expect(pictureType(Buffer.from([0xff, 0xd8]))).toBe('jpg');
  });
  it('are written side by side, counted and deleted, and other files stay', async () => {
    const store = new PictureStore(join(dir, 'kept'));
    expect(await store.usage()).toEqual({ count: 0, bytes: 0 });
    const now = new Date(2026, 0, 2, 3, 4, 5);
    await store.save(Buffer.from([0x89, 1, 2]), now);
    await store.save(Buffer.from([0x89, 1, 2, 3]), now);
    writeFileSync(join(dir, 'kept', 'my notes.txt'), 'mine');
    expect(await store.usage()).toEqual({ count: 2, bytes: 7 });
    expect(await store.clear()).toBe(2);
    expect(readdirSync(join(dir, 'kept'))).toEqual(['my notes.txt']);
  });
});

describe('hidden areas', () => {
  it('are black in the pixels themselves, and nothing around them changes', () => {
    const pixels = Buffer.alloc(4 * 3 * 4, 200);
    blackOut(pixels, 4, 3, [{ x: 1, y: 1, width: 2, height: 5 }]);
    const dark = Array.from({ length: 12 }, (_, i) => pixels[i * 4] === 0);
    expect(dark).toEqual([false, false, false, false, false, true, true, false, false, true, true, false]);
    expect(pixels[5 * 4 + 3]).toBe(255);
  });
});
