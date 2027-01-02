/** Text recognition by iOS itself (Vision), on this iPhone. Nothing is sent or kept. */
import type { ReadLine } from '@shared/screen-ai';
import { host } from '../host';

export async function readPicture(picture: Uint8Array, signal: AbortSignal): Promise<ReadLine[]> {
  try {
    const lines = await host.request<ReadLine[]>('ocr.read', { data: host.toBase64(picture) });
    signal.throwIfAborted();
    return lines;
  } finally {
    picture.fill(0);
  }
}
