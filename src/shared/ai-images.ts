/**
 * Pictures sent to models that accept images (Vision). They travel as data: URLs inside the
 * request and are checked in the main process: only PNG, JPEG, WebP and GIF, base64-encoded,
 * at most MAX_IMAGES per message and MAX_IMAGE_CHARS each.
 */
export const MAX_IMAGES = 4;
/** About 6 MB of picture data per image (base64 is 4/3 of the bytes). */
export const MAX_IMAGE_CHARS = 8_000_000;
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'] as const;

const DATA_URL = /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/]+={0,2})$/;

export function isAllowedImageDataUrl(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_IMAGE_CHARS && DATA_URL.test(value);
}

/** The MIME type and base64 payload of a checked data: URL. */
export function splitDataUrl(url: string): { mimeType: string; data: string } | null {
  const match = DATA_URL.exec(url);
  return match ? { mimeType: match[1] as string, data: match[2] as string } : null;
}
