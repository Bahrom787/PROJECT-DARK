/** Electron's Session: one per profile, over a WKWebsiteDataStore of its own (ios/Aether/Web/Profiles.swift). */
import { EventEmitter } from '../events';
import { Buffer } from '../buffer';
import { host } from '../host';
import { netFetch, type NetResponse } from './net';
import { certificateFacts } from './x509';
import type { WebContents } from './web-contents';

type PermissionRequest = (contents: WebContents | null, permission: string, callback: (granted: boolean) => void, details: { requestingUrl: string; mediaTypes: string[] }) => void;
type VerifyProc = (request: { hostname: string; certificate: Record<string, unknown> }, callback: (result: number) => void) => void;

const sessions = new Map<string, Session>();

export interface LoadedExtension {
  id: string;
  name: string;
  version: string;
  path: string;
  manifest: Record<string, unknown>;
}

export class Session extends EventEmitter {
  permissionRequest: PermissionRequest = (_c, _p, callback) => callback(false);
  private verify: VerifyProc | null = null;
  private readonly loaded = new Map<string, LoadedExtension>();

  constructor(readonly profile: string) {
    super();
  }

  setPermissionRequestHandler(handler: PermissionRequest): void {
    this.permissionRequest = handler;
  }
  /** WebKit asks for each use, so there is no separate check. */
  setPermissionCheckHandler(): void {}
  /** Sharing the screen with a page does not exist on iOS. */
  setDisplayMediaRequestHandler(): void {}
  /** aether:// is served by Swift, which has the files (ios/Aether/Web/AetherScheme.swift). */
  readonly protocol = { handle: (): void => {} };
  /** Blocking and the GPC header are WebKit rules and page settings here (see ../shield-manager.ts). */
  readonly webRequest = { onBeforeRequest: (): void => {}, onBeforeSendHeaders: (): void => {} };
  setCertificateVerifyProc(verify: VerifyProc): void {
    this.verify = verify;
  }
  /** A certificate WebKit accepted or refused; reported for the page information panel only. */
  certificateSeen(hostname: string, der: string, fingerprint: string): void {
    const facts = certificateFacts(Buffer.from(der, 'base64'));
    if (facts) this.verify?.({ hostname, certificate: { ...facts, fingerprint } }, () => undefined);
  }
  getUserAgent(): string {
    return '';
  }
  setUserAgent(): void {}
  setSpellCheckerEnabled(): void {}
  addWordToSpellCheckerDictionary(word: string): void {
    host.post('system.learnWord', { word });
  }
  fetch(url: string): Promise<NetResponse> {
    return netFetch(url, {}, this.profile);
  }
  downloadURL(url: string): void {
    host.post('download.start', { profile: this.profile, url });
  }
  readonly cookies = {
    get: (filter: { url?: string }): Promise<{ name: string; domain: string; path: string; secure: boolean; httpOnly: boolean; expirationDate?: number }[]> => host.request('profile.cookies', { profile: this.profile, ...filter }),
  };
  clearCache(): Promise<void> {
    return host.request('profile.clear', { profile: this.profile, types: ['cache'] });
  }
  clearStorageData(options: { origin?: string; storages?: string[] } = {}): Promise<void> {
    return host.request('profile.clear', { profile: this.profile, types: options.storages ?? ['cookies', 'localstorage'], ...(options.origin ? { origin: options.origin } : {}) });
  }

  readonly extensions = {
    loadExtension: async (path: string): Promise<LoadedExtension> => {
      const ext = await host.request<LoadedExtension>('extension.load', { profile: this.profile, path });
      this.loaded.set(ext.id, ext);
      return ext;
    },
    getExtension: (id: string): LoadedExtension | null => this.loaded.get(id) ?? null,
    removeExtension: (id: string): void => {
      this.loaded.delete(id);
      host.post('extension.unload', { profile: this.profile, id });
    },
  };
}

/** The browser interface's own session: no profile, nothing kept. */
const defaultSession = new Session('');

export const sessionOf = (profile: string): Session => sessions.get(profile) ?? defaultSession;

export const session = {
  defaultSession,
  fromPartition(partition: string): Session {
    const profile = partition.replace(/^persist:profile-/, '');
    const existing = sessions.get(profile);
    if (existing) return existing;
    const created = new Session(profile);
    sessions.set(profile, created);
    return created;
  },
};

host.on<{ profile: string; host: string; der: string; fingerprint: string }>('certificate', (c) => sessionOf(c.profile).certificateSeen(c.host, c.der, c.fingerprint));
