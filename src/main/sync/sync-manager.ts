/**
 * Sync through a shared folder (see src/shared/sync.ts for the rules). The folder holds
 * `aether-sync.json` (salt and passphrase check, nothing secret) and one encrypted file per
 * computer in `devices/`. Everything this class touches outside the folder goes through the
 * host, so tests can run it against a temporary folder without Electron.
 */
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { createBackup, parseBackup, applySettingsParts, type BackupFile, type BackupPartId } from '@shared/backup';
import type { Settings } from '@shared/settings';
import type { BookmarkNode } from '@shared/types';
import type { Chat } from '@shared/ai-chat';
import {
  SYNC_CLOCK_KEYS,
  SYNC_FORMAT,
  SYNC_LIMITS,
  SYNC_SETTINGS_SECTIONS,
  SYNC_VERSION,
  chatForSync,
  chatsToImport,
  itemsToMerge,
  missingBookmarks,
  newerSettings,
  newestSources,
  planWorkspaces,
  readPayload,
  stableJson,
  syncedSection,
  type MissingBookmark,
  type SyncClockKey,
  type SyncPayload,
  type SyncResult,
  type SyncStatus,
  type SyncTab,
  type SyncWorkspace,
  type WorkspacePlan,
} from '@shared/sync';
import { msg } from '@shared/i18n';
import { KDF, deriveKey, makeCheck, newSalt, open, seal, verifyCheck, type Sealed } from './crypto';

export interface SyncHost {
  settings(): Settings;
  replaceSettings(next: Settings): void;
  bookmarks(): BookmarkNode[];
  addBookmarks(items: MissingBookmark[]): number;
  workspaces(): SyncWorkspace[];
  applyWorkspaces(plan: WorkspacePlan): void;
  openTabs(): SyncTab[];
  /** Most recent chats first, whole. */
  chats(limit: number): Chat[];
  chatTimes(): { id: string; updatedAt: number }[];
  importChats(chats: Chat[]): number;
  store: { get<T>(key: string): T | null; set(key: string, value: unknown): void; remove(key: string): void };
  /** The system's protection of secrets (safeStorage). */
  protect: { available(): boolean; encrypt(text: string): string; decrypt(text: string): string };
  appVersion: string;
  platform: string;
  now(): number;
}

interface SyncConfig {
  folder: string;
  deviceId: string;
  deviceName: string;
  includeChats: boolean;
  lastSyncAt: number | null;
  lastError: string | null;
}

interface SyncState {
  hashes: Partial<Record<SyncClockKey, string>>;
  changedAt: Partial<Record<SyncClockKey, number>>;
}

interface FolderInfo {
  format: 'aether-sync';
  version: 1;
  salt: string;
  kdf: typeof KDF;
  check: Sealed;
}

interface DeviceFile {
  format: 'aether-sync-file';
  version: 1;
  device: string;
  sealed: Sealed;
}

/** Errors with these messages are shown to the user translated (see the controller). */
export const SYNC_ERRORS = {
  noEncryption: msg('This computer cannot keep the sync key safely, so sync cannot be turned on.'),
  shortPassphrase: msg('Use a passphrase of at least 10 characters.'),
  wrongPassphrase: msg('The passphrase does not match the one this sync folder was set up with.'),
  notFolder: msg('Choose a folder.'),
  notConfigured: msg('Sync is not set up on this computer.'),
  damagedFolder: msg('The sync folder has a damaged aether-sync.json. Choose another folder or repair it from a copy.'),
} as const;

const CONFIG_KEY = 'sync.config';
const KEY_KEY = 'sync.key';
const STATE_KEY = 'sync.state';
const INFO_FILE = 'aether-sync.json';
const DEVICES_DIR = 'devices';

const deviceFileName = (id: string) => `${id.replace(/[^a-zA-Z0-9-]/g, '')}.aesync`;

export type { SyncResult, SyncStatus };

export class SyncManager {
  private running: Promise<SyncResult> | null = null;
  private remote: SyncPayload[] = [];

  constructor(private readonly host: SyncHost) {}

  private config(): SyncConfig | null {
    return this.host.store.get<SyncConfig>(CONFIG_KEY);
  }

  private key(): Buffer | null {
    const stored = this.host.store.get<string>(KEY_KEY);
    if (!stored || !this.host.protect.available()) return null;
    try {
      return Buffer.from(this.host.protect.decrypt(stored), 'base64');
    } catch {
      return null;
    }
  }

  status(): SyncStatus {
    const c = this.config();
    return {
      configured: Boolean(c && this.key()),
      encryptionAvailable: this.host.protect.available(),
      folder: c?.folder ?? null,
      deviceName: c?.deviceName ?? null,
      includeChats: c?.includeChats ?? false,
      lastSyncAt: c?.lastSyncAt ?? null,
      lastError: c?.lastError ?? null,
      devices: this.remote.map((r) => ({ ...r.device, writtenAt: r.writtenAt })),
    };
  }

  /** Open tabs of the other computers, from the last sync. */
  remoteTabs(): { device: string; tabs: SyncTab[] }[] {
    return this.remote.map((r) => ({ device: r.device.name, tabs: r.tabs }));
  }

  /**
   * Sets up sync in a folder: creates it there, or joins the computers already using it when the
   * passphrase matches. A computer that joins takes the others' settings at the first sync.
   */
  async setup(folder: string, passphrase: string, deviceName: string): Promise<SyncResult> {
    if (!this.host.protect.available()) throw new Error(SYNC_ERRORS.noEncryption);
    // A sync still running would finish with the old folder and key and overwrite what is set here.
    await this.settle();
    if (passphrase.length < SYNC_LIMITS.passphraseMin) throw new Error(SYNC_ERRORS.shortPassphrase);
    const info = await stat(folder).catch(() => null);
    if (!info?.isDirectory()) throw new Error(SYNC_ERRORS.notFolder);
    const infoPath = join(folder, INFO_FILE);
    const existing = await readFile(infoPath, 'utf8').catch(() => null);
    let key: Buffer;
    let joining = false;
    if (existing !== null) {
      let parsed: FolderInfo;
      try {
        parsed = JSON.parse(existing) as FolderInfo;
      } catch {
        throw new Error(SYNC_ERRORS.damagedFolder);
      }
      if (parsed.format !== 'aether-sync' || typeof parsed.salt !== 'string' || !parsed.check) throw new Error(SYNC_ERRORS.damagedFolder);
      key = await deriveKey(passphrase, parsed.salt);
      if (!verifyCheck(key, parsed.check)) throw new Error(SYNC_ERRORS.wrongPassphrase);
      joining = true;
    } else {
      const salt = newSalt();
      key = await deriveKey(passphrase, salt);
      const created: FolderInfo = { format: 'aether-sync', version: 1, salt, kdf: KDF, check: makeCheck(key) };
      await writeFile(infoPath, JSON.stringify(created, null, 2), 'utf8');
    }
    await mkdir(join(folder, DEVICES_DIR), { recursive: true });
    const previous = this.config();
    this.host.store.set(KEY_KEY, this.host.protect.encrypt(key.toString('base64')));
    this.host.store.set(CONFIG_KEY, {
      folder,
      deviceId: previous?.deviceId ?? randomUUID(),
      deviceName: deviceName.trim().slice(0, 60) || 'Aether',
      includeChats: previous?.includeChats ?? false,
      lastSyncAt: null,
      lastError: null,
    } satisfies SyncConfig);
    // The computer that creates the folder counts as having the newest data; one that joins takes
    // what is already there.
    const at = joining ? 0 : this.host.now();
    const hashes = this.hashes();
    this.host.store.set(STATE_KEY, { hashes, changedAt: Object.fromEntries(SYNC_CLOCK_KEYS.map((k) => [k, at])) } satisfies SyncState);
    return this.syncNow();
  }

  setIncludeChats(include: boolean): void {
    const c = this.config();
    if (c) this.host.store.set(CONFIG_KEY, { ...c, includeChats: include });
  }

  /** Stops syncing here and removes this computer's file from the folder. The other files stay. */
  async disconnect(): Promise<void> {
    // Wait for a sync on its way, or it would write this computer's file and settings back after.
    await this.settle();
    const c = this.config();
    if (c) await rm(join(c.folder, DEVICES_DIR, deviceFileName(c.deviceId)), { force: true }).catch(() => undefined);
    this.host.store.remove(KEY_KEY);
    this.host.store.remove(STATE_KEY);
    this.host.store.remove(CONFIG_KEY);
    this.remote = [];
  }

  /** Waits until no sync is running (its result or error does not matter here). */
  private async settle(): Promise<void> {
    while (this.running) await this.running.catch(() => undefined);
  }

  syncNow(): Promise<SyncResult> {
    if (!this.running) this.running = this.run().finally(() => (this.running = null));
    return this.running;
  }

  private hashes(): Partial<Record<SyncClockKey, string>> {
    const s = this.host.settings();
    const out: Partial<Record<SyncClockKey, string>> = {};
    for (const section of SYNC_SETTINGS_SECTIONS) out[`settings.${section}`] = stableJson(syncedSection(section, s));
    out.shortcuts = stableJson(s.keybindings);
    out.workspaces = stableJson(this.host.workspaces());
    out.themes = stableJson({ customThemes: s.appearance.customThemes, savedThemes: s.savedThemes });
    out.aiModes = stableJson({ customModes: s.ai.customModes, defaultMode: s.ai.defaultMode });
    return out;
  }

  private async run(): Promise<SyncResult> {
    const c = this.config();
    const key = this.key();
    if (!c || !key) throw new Error(SYNC_ERRORS.notConfigured);
    try {
      const result = await this.exchange(c, key);
      this.host.store.set(CONFIG_KEY, { ...(this.config() ?? c), lastSyncAt: this.host.now(), lastError: null });
      return result;
    } catch (e) {
      this.host.store.set(CONFIG_KEY, { ...(this.config() ?? c), lastError: e instanceof Error ? e.message.slice(0, 300) : String(e) });
      throw e;
    }
  }

  private async exchange(c: SyncConfig, key: Buffer): Promise<SyncResult> {
    const now = this.host.now();
    const state: SyncState = this.host.store.get<SyncState>(STATE_KEY) ?? { hashes: {}, changedAt: {} };
    // 1. What changed here since the last sync gets the time of this sync.
    const before = this.hashes();
    for (const k of SYNC_CLOCK_KEYS) {
      if (state.hashes[k] !== before[k]) {
        state.changedAt[k] = now;
        state.hashes[k] = before[k];
      }
    }
    // 2. Read the other computers.
    const { payloads, unreadable } = await this.readOthers(c, key);
    this.remote = payloads;
    const result: SyncResult = {
      devices: payloads.length,
      settingsSections: 0,
      shortcuts: false,
      themes: 0,
      aiModes: 0,
      workspacesAdded: 0,
      workspacesUpdated: 0,
      bookmarksAdded: 0,
      chatsImported: 0,
      unreadable,
    };
    const newest = newestSources(state.changedAt, payloads);
    const applied = new Set<SyncClockKey>();
    // 3. Settings, shortcuts, themes and modes, checked by the backup reader.
    if (payloads.length) {
      const current0 = this.host.settings();
      const sections = newerSettings(newest);
      const parts: BackupPartId[] = ['themes', 'aiModes'];
      const file: BackupFile = {
        format: 'aether-backup',
        version: 1,
        createdAt: new Date(now).toISOString(),
        app: { name: 'Aether', version: this.host.appVersion },
        parts: {
          themes: {
            customThemes: itemsToMerge(new Set(current0.appearance.customThemes.map((x) => x.id)), payloads, newest.themes, (p) => p.themes.customThemes) as never,
            savedThemes: itemsToMerge(new Set(current0.savedThemes.map((x) => x.id)), payloads, newest.themes, (p) => p.themes.savedThemes) as never,
          },
          aiModes: {
            customModes: itemsToMerge(new Set(current0.ai.customModes.map((x) => x.id)), payloads, newest.aiModes, (p) => p.aiModes.customModes) as never,
            defaultMode: newest.aiModes?.aiModes.defaultMode ?? null,
          },
        },
      } as BackupFile;
      if (Object.keys(sections).length) {
        file.parts.settings = sections as never;
        parts.push('settings');
      }
      if (newest.shortcuts) {
        file.parts.shortcuts = { keybindings: newest.shortcuts.shortcuts };
        parts.push('shortcuts');
      }
      const parsed = parseBackup(JSON.stringify(file));
      const current = this.host.settings();
      const { next, report } = applySettingsParts(current, parsed.file, parts);
      if (stableJson(next) !== stableJson(current)) this.host.replaceSettings(next);
      result.settingsSections = report.settingsSections;
      result.shortcuts = Boolean(newest.shortcuts && report.shortcuts);
      result.themes = (report.themes?.added ?? 0) + (report.themes?.updated ?? 0);
      result.aiModes = (report.aiModes?.added ?? 0) + (report.aiModes?.updated ?? 0);
      for (const s of Object.keys(sections)) applied.add(`settings.${s}` as SyncClockKey);
      if (newest.shortcuts) applied.add('shortcuts');
      if (newest.themes) applied.add('themes');
      if (newest.aiModes) applied.add('aiModes');
      // 4. Workspaces, bookmarks, chats: added, never removed.
      const plan = planWorkspaces(this.host.workspaces(), payloads, newest.workspaces);
      if (plan.add.length || plan.update.length) this.host.applyWorkspaces(plan);
      result.workspacesAdded = plan.add.length;
      result.workspacesUpdated = plan.update.length;
      if (newest.workspaces) applied.add('workspaces');
      const missing = missingBookmarks(parseBackup(JSON.stringify({ ...file, parts: { bookmarks: { items: this.ownBookmarks() } } })).file.parts.bookmarks?.items ?? [], payloads.map((p) => this.checkedBookmarks(p)));
      if (missing.length) result.bookmarksAdded = this.host.addBookmarks(missing);
      if (c.includeChats) {
        const incoming = chatsToImport(this.host.chatTimes(), payloads);
        if (incoming.length) result.chatsImported = this.host.importChats(incoming);
      }
    }
    // 5. Remember what is here now; parts taken from another computer keep that computer's time.
    const after = this.hashes();
    for (const k of SYNC_CLOCK_KEYS) {
      state.hashes[k] = after[k];
      const source = newest[k];
      if (applied.has(k) && source) state.changedAt[k] = source.changedAt[k] ?? state.changedAt[k];
    }
    this.host.store.set(STATE_KEY, state);
    // 6. Write this computer's file.
    await this.writeOwn(c, key, state);
    return result;
  }

  private ownBookmarks() {
    const file = createBackup({ settings: this.host.settings(), hasKey: () => false, spaces: [], bookmarks: this.host.bookmarks(), appVersion: this.host.appVersion }, ['bookmarks']);
    return file.parts.bookmarks?.items ?? [];
  }

  /** Another computer's bookmarks after the backup reader's checks. */
  private checkedBookmarks(p: SyncPayload): SyncPayload {
    const parsed = parseBackup(JSON.stringify({ format: 'aether-backup', version: 1, createdAt: new Date(p.writtenAt).toISOString(), app: { name: 'Aether', version: '' }, parts: { bookmarks: { items: p.bookmarks } } }));
    return { ...p, bookmarks: parsed.file.parts.bookmarks?.items ?? [] };
  }

  private async readOthers(c: SyncConfig, key: Buffer): Promise<{ payloads: SyncPayload[]; unreadable: number }> {
    const dir = join(c.folder, DEVICES_DIR);
    const names = (await readdir(dir).catch(() => [] as string[])).filter((n) => n.endsWith('.aesync') && n !== deviceFileName(c.deviceId)).slice(0, SYNC_LIMITS.devices);
    const payloads: SyncPayload[] = [];
    let unreadable = 0;
    for (const name of names) {
      try {
        const path = join(dir, name);
        if ((await stat(path)).size > SYNC_LIMITS.fileBytes) throw new Error('too large');
        const file = JSON.parse(await readFile(path, 'utf8')) as DeviceFile;
        if (file.format !== 'aether-sync-file' || typeof file.device !== 'string' || `${file.device}.aesync` !== name) throw new Error('not a sync file');
        const payload = readPayload(JSON.parse(open(key, file.sealed, file.device).toString('utf8')));
        if (!payload || payload.device.id !== file.device) throw new Error('not a sync file');
        payloads.push(payload);
      } catch {
        unreadable++;
      }
    }
    return { payloads, unreadable };
  }

  private async writeOwn(c: SyncConfig, key: Buffer, state: SyncState): Promise<void> {
    const s = this.host.settings();
    const backup = createBackup({ settings: s, hasKey: () => false, spaces: [], bookmarks: this.host.bookmarks(), appVersion: this.host.appVersion }, ['themes', 'aiModes', 'bookmarks']);
    const payload: SyncPayload = {
      format: SYNC_FORMAT,
      version: SYNC_VERSION,
      device: { id: c.deviceId, name: c.deviceName, platform: this.host.platform },
      writtenAt: this.host.now(),
      changedAt: state.changedAt,
      settings: Object.fromEntries(SYNC_SETTINGS_SECTIONS.map((section) => [section, syncedSection(section, s)])),
      shortcuts: { ...s.keybindings } as Record<string, string | null>,
      themes: { customThemes: backup.parts.themes?.customThemes ?? [], savedThemes: backup.parts.themes?.savedThemes ?? [] },
      aiModes: { customModes: backup.parts.aiModes?.customModes ?? [], defaultMode: backup.parts.aiModes?.defaultMode ?? null },
      workspaces: this.host.workspaces(),
      bookmarks: backup.parts.bookmarks?.items ?? [],
      tabs: this.host.openTabs().slice(0, SYNC_LIMITS.tabs),
      ...(c.includeChats ? { chats: this.host.chats(SYNC_LIMITS.chats).map(chatForSync) } : {}),
    };
    const file: DeviceFile = { format: 'aether-sync-file', version: 1, device: c.deviceId, sealed: seal(key, JSON.stringify(payload), c.deviceId) };
    const dir = join(c.folder, DEVICES_DIR);
    await mkdir(dir, { recursive: true });
    const target = join(dir, deviceFileName(c.deviceId));
    const tmp = `${target}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(file), 'utf8');
    await rename(tmp, target);
  }
}
