/** Small parts of the iPhone app's logic by themselves. */
import { X509Certificate } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { contentRules } from '../../ios/core/content-rules';
import { chromiumError } from '../../ios/core/electron/net-errors';
import { certificateFacts } from '../../ios/core/electron/x509';

const CERTIFICATE = 'MIIByzCCAXGgAwIBAgIUc/js1B/92K7fL2ef05VOVjeQLJcwCgYIKoZIzj0EAwIwOzELMAkGA1UEBhMCVVoxFTATBgNVBAoMDNCf0YDQuNC80LXRgDEVMBMGA1UEAwwMdGVzdC5leGFtcGxlMB4XDTI3MDEwMjE1MDAzNFoXDTM2MTIzMDE1MDAzNFowOzELMAkGA1UEBhMCVVoxFTATBgNVBAoMDNCf0YDQuNC80LXRgDEVMBMGA1UEAwwMdGVzdC5leGFtcGxlMFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEXFUYso3RWzhA33eezvfGN/jyxccQapZYWO15RSLIPF1RxJv9ZvnxmjDBSURBMmCAYjewhXA+x2U/mw1GakMJw6NTMFEwHQYDVR0OBBYEFCbeTRB9codWWuBF7b/NElqtce38MB8GA1UdIwQYMBaAFCbeTRB9codWWuBF7b/NElqtce38MA8GA1UdEwEB/wQFMAMBAf8wCgYIKoZIzj0EAwIDSAAwRQIhANVGFtlFIhrDJcvrExpkYQP8rWCY5FhP9NYCtLmdudK0AiBLXjFRKyh9jM6ejwT51pYPx/bI+kVKK8DMqzxKjFpR9Q==';

describe('certificates', () => {
  it('reads the same facts as Node does', () => {
    const der = Buffer.from(CERTIFICATE, 'base64');
    const real = new X509Certificate(der);
    expect(certificateFacts(der)).toEqual({ subjectName: 'test.example', issuerName: 'test.example', validStart: Date.parse(real.validFrom) / 1000, validExpiry: Date.parse(real.validTo) / 1000 });
  });
  it('says nothing about bytes that are no certificate', () => {
    expect(certificateFacts(Buffer.from('hello'))).toBeNull();
    expect(certificateFacts(new Uint8Array())).toBeNull();
  });
});

describe('network errors', () => {
  it('have the names the error page knows', () => {
    expect(chromiumError(-1009)).toEqual({ code: -106, name: 'ERR_INTERNET_DISCONNECTED' });
    expect(chromiumError(-1202).name).toBe('ERR_CERT_AUTHORITY_INVALID');
    expect(chromiumError(12345).name).toBe('ERR_FAILED');
  });
});

describe('content rules for WebKit', () => {
  const rules = JSON.parse(contentRules({ block: ['ads.example'], blockThirdParty: ['social.example'], allow: ['good.ads.example'] }, ['mine.example'])) as { trigger: Record<string, unknown>; action: { type: string } }[];
  const hits = (url: string) => rules.slice(0, -1).filter((r) => new RegExp(String(r.trigger['url-filter'])).test(url)).map((r) => r.action.type);
  it('block a domain with its subdomains and nothing that only looks like it', () => {
    expect(hits('https://ads.example/a.js')).toEqual(['block']);
    expect(hits('wss://x.ads.example:8443/')).toEqual(['block']);
    expect(hits('https://notads.example/')).toEqual([]);
    expect(hits('https://ads.example.org/')).toEqual([]);
    expect(hits('https://site.example/?next=ads.example/')).toEqual([]);
  });
  it('let exceptions through and never block the page itself', () => {
    expect(hits('https://good.ads.example/')).toEqual(['block', 'ignore-previous-rules']);
    expect(rules.at(-1)).toMatchObject({ trigger: { 'resource-type': ['document'], 'load-context': ['top-frame'] }, action: { type: 'ignore-previous-rules' } });
    expect(contentRules({ block: [], blockThirdParty: [], allow: [] })).toBe('[]');
  });
});
