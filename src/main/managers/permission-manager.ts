/**
 * Site permissions. Every request from a website is checked against the stored decision for
 * its origin; unknown requests are shown to the user as a prompt in the browser UI.
 * Nothing is granted silently except harmless capabilities (sanitized clipboard writes,
 * fullscreen, pointer lock) that the user can always leave with Esc.
 */
import { randomUUID } from 'node:crypto';
import { desktopCapturer, webContents as allWebContents, type Session, type WebContents } from 'electron';
import type { PermissionPrompt } from '@shared/types';
import { originOf } from '@shared/url';
import type { Broadcaster } from '../broadcaster';
import type { PermissionStore } from './permission-store';
import { CaptureTracker } from './capture-tracker';

const AUTO_ALLOW = new Set(['clipboard-sanitized-write', 'fullscreen', 'pointerLock', 'keyboardLock']);
const ASKABLE = new Set([
  'media',
  'geolocation',
  'notifications',
  'midi',
  'midiSysex',
  'clipboard-read',
  'display-capture',
  'idle-detection',
  'openExternal',
  'speaker-selection',
  'storage-access',
  'top-level-storage-access',
  // Every screen with its name and position: Chrome asks first too.
  'window-management',
]);

/**
 * Schemes a page may never hand to the operating system, even with the user's permission:
 * Chromium's own list of denied external schemes, plus Windows protocol handlers that have
 * been used to run code from a link (ms-msdt "Follina", search-ms, ms-officecmd,
 * ms-appinstaller and the like).
 */
/** Asked every time, never stored. */
export const NEVER_REMEMBERED = new Set(['display-capture']);

const BLOCKED_EXTERNAL_SCHEMES = new Set([
  'afp', 'data', 'disk', 'disks', 'file', 'hcp', 'ie.http', 'javascript', 'ms-help', 'nntp', 'res', 'shell', 'vbscript', 'view-source', 'vnd.ms.radio',
  'ms-msdt', 'search-ms', 'search', 'ms-officecmd', 'ms-appinstaller', 'ms-cxh', 'ms-cxh-full', 'ms-its', 'its', 'mk', 'mhtml', 'jar', 'ldap', 'ldaps',
]);

/** True when an external link may not be opened at all (also for addresses that do not parse). */
export function externalSchemeBlocked(url: string): boolean {
  const scheme = safeScheme(url);
  return scheme === 'unknown' || BLOCKED_EXTERNAL_SCHEMES.has(scheme);
}

interface Pending {
  prompt: PermissionPrompt;
  profileId: string;
  resolve: (granted: boolean) => void;
  timer: NodeJS.Timeout;
}

export class PermissionManager {
  private pending = new Map<string, Pending>();
  /** Pages given the camera, microphone or screen: they count as in a call (no tab sleep). */
  readonly captures = new CaptureTracker();
  private readonly trackedContents = new Set<number>();

  constructor(
    private readonly store: PermissionStore,
    private readonly broadcaster: Broadcaster,
    private readonly tabIdOf: (contents: WebContents) => string | null,
  ) {}

  /** Storage key: media requests are stored per device kind so camera and microphone are separate. */
  static key(permission: string, mediaTypes: string[] = []): string {
    if (permission === 'media' && mediaTypes.length) return `media:${[...mediaTypes].sort().join('+')}`;
    return permission;
  }

  /** Installs the handlers on one profile's session; decisions are stored for that profile. */
  install(session: Session, profileId = 'default'): void {
    session.setPermissionRequestHandler((contents, permission, callback, details) => {
      const requestingUrl = (details as { requestingUrl?: string }).requestingUrl ?? contents?.getURL() ?? '';
      const mediaTypes = ((details as { mediaTypes?: string[] }).mediaTypes ?? []).filter(Boolean);
      void this.decide(profileId, contents, permission, requestingUrl, mediaTypes, (details as { externalURL?: string }).externalURL).then((granted) => {
        if (granted && permission === 'media' && contents) this.noteCapture(contents, mediaTypes.length ? mediaTypes.join('+') : 'media');
        callback(granted);
      });
    });

    session.setPermissionCheckHandler((_contents, permission, requestingOrigin, _details) => {
      if (AUTO_ALLOW.has(permission)) return true;
      const origin = originOf(requestingOrigin);
      if (!origin) return false;
      if (permission === 'media') {
        // Prompts store camera and microphone separately (media:audio, media:video) or together.
        const type = (_details as { mediaType?: string } | undefined)?.mediaType;
        const keys = type === 'audio' || type === 'video' ? [`media:${type}`, 'media:audio+video'] : ['media:audio+video'];
        return keys.some((k) => this.store.get(origin, k, profileId) === 'allow');
      }
      return this.store.get(origin, permission, profileId) === 'allow';
    });

    // Screen sharing needs an explicit source. We ask first, then share the primary screen
    // (or let macOS show its own picker when available).
    session.setDisplayMediaRequestHandler(
      (request, callback) => {
        const contents = request.frame ? (request.frame as unknown as { top?: { url?: string } }) : null;
        const url = request.securityOrigin || contents?.top?.url || '';
        const owner = contentsOfFrame(request.frame);
        void this.decide(profileId, owner, 'display-capture', url, ['screen']).then(async (granted) => {
          if (!granted) return callback({});
          if (owner) this.noteCapture(owner, 'screen');
          const sources = await desktopCapturer.getSources({ types: ['screen'] });
          const first = sources[0];
          callback(first ? { video: first } : {});
        });
      },
      { useSystemPicker: true },
    );
  }

  /** Remembers that a page was given a capture device until it loads another page or closes. */
  private noteCapture(contents: WebContents, kind: string): void {
    if (contents.isDestroyed()) return;
    this.captures.granted(contents.id, kind);
    if (this.trackedContents.has(contents.id)) return;
    this.trackedContents.add(contents.id);
    const id = contents.id;
    contents.on('did-start-navigation', (details) => {
      if (details.isMainFrame && !details.isSameDocument) this.captures.reset(id);
    });
    contents.once('destroyed', () => {
      this.captures.reset(id);
      this.trackedContents.delete(id);
    });
  }

  /**
   * A page link to another application (mailto:, zoommtg:...). Asked about, and remembered, per
   * scheme; dangerous schemes are never opened.
   */
  requestExternal(profileId: string, contents: WebContents, pageUrl: string, externalUrl: string): Promise<boolean> {
    return this.decide(profileId, contents, 'openExternal', pageUrl, [], externalUrl);
  }

  private async decide(
    profileId: string,
    contents: WebContents | null,
    permission: string,
    requestingUrl: string,
    mediaTypes: string[],
    externalUrl?: string,
  ): Promise<boolean> {
    if (AUTO_ALLOW.has(permission)) return true;
    // Internal pages never need device permissions.
    if (requestingUrl.startsWith('aether://')) return false;
    const origin = originOf(requestingUrl);
    if (!origin || !ASKABLE.has(permission)) return false;
    // Powerful features need a secure context; Chromium enforces this too, we double check.
    if (origin.startsWith('http://') && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) && permission !== 'openExternal') {
      return false;
    }
    // External applications are asked about, and remembered, per link scheme.
    const external = permission === 'openExternal' ? (externalUrl ?? '') : null;
    if (external !== null && externalSchemeBlocked(external)) return false;
    const key = external !== null ? `openExternal:${safeScheme(external)}` : PermissionManager.key(permission, mediaTypes);
    // Sharing the screen is asked every time: a remembered "allow" would let the site start a
    // capture of the whole screen with no question on any later click (2.3 audit).
    const stored = NEVER_REMEMBERED.has(permission) ? null : this.store.get(origin, key, profileId);
    if (stored === 'allow') return true;
    if (stored === 'deny') return false;

    const prompt: PermissionPrompt = {
      id: randomUUID(),
      tabId: contents ? this.tabIdOf(contents) : null,
      origin,
      permission: external !== null ? key : permission,
      mediaTypes,
    };
    return new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => this.resolve(prompt.id, false, false), 60_000);
      this.pending.set(prompt.id, { prompt, profileId, resolve, timer });
      this.broadcaster.toUi('permission:prompt', prompt);
    });
  }

  respond(promptId: string, decision: 'allow' | 'deny', remember: boolean): void {
    this.resolve(promptId, decision === 'allow', remember);
  }

  private resolve(promptId: string, granted: boolean, remember: boolean): void {
    const entry = this.pending.get(promptId);
    if (!entry) return;
    this.pending.delete(promptId);
    clearTimeout(entry.timer);
    if (remember && !NEVER_REMEMBERED.has(entry.prompt.permission)) {
      // openExternal prompts already carry their per-scheme key ("openExternal:zoommtg").
      const key = entry.prompt.permission.startsWith('openExternal:') ? entry.prompt.permission : PermissionManager.key(entry.prompt.permission, entry.prompt.mediaTypes);
      this.store.set(entry.prompt.origin, key, granted ? 'allow' : 'deny', entry.profileId);
    }
    entry.resolve(granted);
    this.broadcaster.toUi('permission:resolved', promptId);
  }

  /** Denies every open prompt of a tab, e.g. when it navigates away or closes. */
  cancelForTab(tabId: string): void {
    for (const [id, entry] of this.pending) if (entry.prompt.tabId === tabId) this.resolve(id, false, false);
  }

  pendingPrompts(): PermissionPrompt[] {
    return [...this.pending.values()].map((p) => p.prompt);
  }
}

/** The tab (WebContents) a frame belongs to, for screen-share requests. */
function contentsOfFrame(frame: Electron.WebFrameMain | null | undefined): WebContents | null {
  if (!frame) return null;
  try {
    return allWebContents.fromFrame(frame) ?? null;
  } catch {
    return null;
  }
}

function safeScheme(url: string): string {
  try {
    return new URL(url).protocol.replace(':', '').toLowerCase();
  } catch {
    return 'unknown';
  }
}
