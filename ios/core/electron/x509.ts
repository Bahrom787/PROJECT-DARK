/** The few facts about a certificate that the page information panel shows (iOS gives only its bytes). */

interface Node {
  tag: number;
  start: number;
  end: number;
}

function read(b: Uint8Array, at: number): Node {
  const tag = b[at]!;
  let length = b[at + 1]!;
  let start = at + 2;
  if (length & 0x80) {
    const n = length & 0x7f;
    length = 0;
    for (let i = 0; i < n; i++) length = length * 256 + b[start + i]!;
    start += n;
  }
  return { tag, start, end: start + length };
}

function children(b: Uint8Array, node: Node): Node[] {
  const out: Node[] = [];
  for (let at = node.start; at < node.end; ) {
    const child = read(b, at);
    out.push(child);
    at = child.end;
  }
  return out;
}

const textOf = (b: Uint8Array, n: Node): string => {
  const bytes = b.subarray(n.start, n.end);
  // BMPString is UTF-16; everything else certificates use is a subset of UTF-8.
  if (n.tag === 0x1e) return Array.from({ length: bytes.length / 2 }, (_x, i) => String.fromCharCode(bytes[i * 2]! * 256 + bytes[i * 2 + 1]!)).join('');
  return new TextDecoder().decode(bytes);
};

/** The common name, else the organisation: what Chromium shows as the certificate's name. */
function nameOf(b: Uint8Array, name: Node): string {
  const found: Record<number, string> = {};
  for (const set of children(b, name)) {
    for (const pair of children(b, set)) {
      const [oid, value] = children(b, pair);
      if (!oid || !value) continue;
      // 2.5.4.x
      if (b[oid.start] === 0x55 && b[oid.start + 1] === 4) found[b[oid.start + 2]!] = textOf(b, value);
    }
  }
  return found[3] ?? found[10] ?? found[11] ?? '';
}

/** Seconds since 1970. */
function timeOf(b: Uint8Array, n: Node): number {
  const s = textOf(b, n);
  const full = n.tag === 0x17 ? `${Number(s.slice(0, 2)) < 50 ? '20' : '19'}${s}` : s;
  const p = (from: number, to: number) => Number(full.slice(from, to));
  return Date.UTC(p(0, 4), p(4, 6) - 1, p(6, 8), p(8, 10), p(10, 12), p(12, 14) || 0) / 1000;
}

export interface CertificateFacts {
  subjectName: string;
  issuerName: string;
  validStart: number;
  validExpiry: number;
}

export function certificateFacts(der: Uint8Array): CertificateFacts | null {
  try {
    const tbs = children(der, read(der, 0))[0]!;
    const parts = children(der, tbs);
    // The version is optional and has its own tag.
    const at = parts[0]!.tag === 0xa0 ? 1 : 0;
    const [issuer, validity, subject] = [parts[at + 2]!, parts[at + 3]!, parts[at + 4]!];
    const [from, to] = children(der, validity);
    return { subjectName: nameOf(der, subject), issuerName: nameOf(der, issuer), validStart: timeOf(der, from!), validExpiry: timeOf(der, to!) };
  } catch {
    return null;
  }
}
