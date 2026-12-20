import { describe, expect, it } from 'vitest';
import { portableInfo } from '../../src/main/portable';

const okFs = (made: string[] = []) => ({ mkdir: (p: string) => void made.push(p), writable: () => true });

describe('portable edition', () => {
  it('keeps the profile next to the portable .exe on Windows', () => {
    const made: string[] = [];
    const info = portableInfo({ PORTABLE_EXECUTABLE_DIR: '/usb/Aether' }, 'win32', true, okFs(made));
    expect(info).toEqual({ portable: true, dataDir: '/usb/Aether/Aether Data', problem: null });
    expect(made).toEqual(['/usb/Aether/Aether Data']);
  });
  it('ignores the variable outside the packaged Windows build', () => {
    expect(portableInfo({ PORTABLE_EXECUTABLE_DIR: '/x' }, 'linux', true, okFs()).portable).toBe(false);
    expect(portableInfo({ PORTABLE_EXECUTABLE_DIR: '/x' }, 'win32', false, okFs()).portable).toBe(false);
    expect(portableInfo({}, 'win32', true, okFs()).portable).toBe(false);
  });
  it('stays in the usual profile folder when the folder next to the .exe cannot be written', () => {
    expect(portableInfo({ PORTABLE_EXECUTABLE_DIR: '/cd' }, 'win32', true, { mkdir: () => undefined, writable: () => false })).toEqual({ portable: true, dataDir: null, problem: 'not-writable' });
    expect(
      portableInfo({ PORTABLE_EXECUTABLE_DIR: '/cd' }, 'win32', true, {
        mkdir: () => {
          throw new Error('EROFS');
        },
        writable: () => true,
      }).dataDir,
    ).toBeNull();
  });
});
