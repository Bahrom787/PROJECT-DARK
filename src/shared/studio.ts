/**
 * Aether Studio helpers shared by the Studio page, the new tab page and the tests (Aether 2.3).
 */
import type { Appearance } from './settings';

export type BackgroundType = Appearance['background']['type'];

/** Colours a solid background accepts: hex or rgb()/rgba(). */
export const BACKGROUND_COLOR_RE = /^(#[0-9a-fA-F]{3,8}|rgba?\([\d\s.,%]+\))$/;
export const DEFAULT_SOLID = '#101318';

/**
 * The background patch for switching to another kind. The value always fits the new kind: a
 * colour for solid, nothing for the shader and the gradient, and the picked file for an image
 * or a video. Before 2.3, switching from a picture to Solid kept the file's id as the "colour",
 * so the Studio showed one colour while the window showed another.
 */
export function switchBackground(
  current: Appearance['background'],
  type: BackgroundType,
  picked?: { type: 'image' | 'video'; id: string } | null,
): Pick<Appearance['background'], 'type' | 'value'> | null {
  if (type === 'image' || type === 'video') {
    // A picture needs a file; without one nothing changes.
    if (!picked || !picked.id) return null;
    return { type: picked.type, value: picked.id };
  }
  if (type === 'solid') return { type, value: BACKGROUND_COLOR_RE.test(current.value) ? current.value : DEFAULT_SOLID };
  return { type, value: '' };
}
