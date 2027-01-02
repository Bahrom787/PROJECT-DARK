import { host } from '../host';

export interface ScreenSize {
  width: number;
  height: number;
  scale: number;
  /** The part without the notch, the rounded corners and the home indicator. */
  safe: { x: number; y: number; width: number; height: number };
}
let size: ScreenSize | null = null;
host.on<ScreenSize>('screen', (now) => {
  size = now;
});
const now = (): ScreenSize => (size ??= host.sync<ScreenSize>('screen.size'));

export const screenArea = () => ({ x: 0, y: 0, width: now().width, height: now().height });

const display = () => ({ id: 1, label: '', bounds: screenArea(), workArea: { ...now().safe }, scaleFactor: now().scale });

export const screen = {
  getPrimaryDisplay: display,
  getAllDisplays: () => [display()],
  getDisplayNearestPoint: display,
  /** There is no pointer; far outside, so no edge of the screen counts as touched. */
  getCursorScreenPoint: () => ({ x: -10_000, y: -10_000 }),
};
