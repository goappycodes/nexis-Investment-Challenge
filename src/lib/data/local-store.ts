"use client";

import { DEFAULT_CONFIG } from "../config";
import type { AppState, Session } from "./types";

/**
 * Browser persistence. Every change is written synchronously to localStorage
 * before the UI updates, so a refresh, crash or redeploy never loses progress.
 * Rolling backups (last 6) protect against bad imports and resets.
 */
/** Supabase mode keeps a separate offline cache so it never mixes with local-mode data. */
export const REMOTE = process.env.NEXT_PUBLIC_BACKEND === "supabase";
const STATE_KEY = REMOTE ? "nexis.outclass.cache.v1" : "nexis.outclass.state.v1";
const BACKUP_KEY = "nexis.outclass.backups.v1";
const SESSION_KEY = REMOTE ? "nexis.outclass.remote-session.v1" : "nexis.outclass.session.v1";
const QUOTES_KEY = "nexis.outclass.quotes.v1";

const BACKUP_EVERY_MS = 30 * 60_000;
const MAX_BACKUPS = 6;

export type Backup = { at: string; reason: string; state: AppState };

type Listener = () => void;

/** Fill in fields added after a state was first saved, so old saves keep working. */
export function migrate(raw: unknown): AppState | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as AppState;
  if (s.version !== 1 || !Array.isArray(s.students)) return null;
  return {
    ...s,
    config: { ...DEFAULT_CONFIG, ...s.config },
    game: s.game ?? {},
    history: s.history ?? {},
    activity: s.activity ?? [],
  };
}

class LocalStore {
  private state: AppState | null | undefined = undefined; // undefined = not read yet
  private session: Session | null | undefined = undefined;
  private listeners = new Set<Listener>();
  lastError: string | null = null;

  private read<T>(key: string): T | null {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : null;
    } catch {
      return null;
    }
  }

  private write(key: string, value: unknown) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      this.lastError = null;
      return true;
    } catch (e) {
      this.lastError =
        e instanceof DOMException && e.name === "QuotaExceededError"
          ? "Browser storage is full. Download a backup from the faculty console."
          : "Could not save to browser storage.";
      return false;
    }
  }

  getState = (): AppState | null | undefined => {
    if (typeof window === "undefined") return undefined;
    if (this.state === undefined) {
      const raw = this.read<unknown>(STATE_KEY);
      this.state = migrate(raw);
      if (raw && !this.state) {
        // Unreadable save: keep a copy rather than overwrite it.
        this.write(`${STATE_KEY}.corrupt.${Date.now()}`, raw);
      }
    }
    return this.state;
  };

  getSession = (): Session | null | undefined => {
    if (typeof window === "undefined") return undefined;
    if (this.session === undefined) this.session = this.read<Session>(SESSION_KEY);
    return this.session;
  };

  subscribe = (l: Listener) => {
    this.listeners.add(l);
    const onStorage = (e: StorageEvent) => {
      // Another tab changed something: re-read it.
      if (e.key === STATE_KEY) this.state = undefined;
      if (e.key === SESSION_KEY) this.session = undefined;
      if (e.key === STATE_KEY || e.key === SESSION_KEY) l();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      this.listeners.delete(l);
      window.removeEventListener("storage", onStorage);
    };
  };

  private emit() {
    this.listeners.forEach((l) => l());
  }

  /** Persist first, then publish. Returns false if the write failed. */
  commit(next: AppState, opts: { backup?: string } = {}) {
    const prev = this.state;
    const wantBackup = Boolean(prev && (opts.backup || this.backupDue()));
    // The live state always wins: if storage is full, sacrifice backups to save it.
    let ok = this.write(STATE_KEY, next);
    if (!ok) {
      localStorage.removeItem(BACKUP_KEY);
      ok = this.write(STATE_KEY, next);
    }
    if (ok) {
      this.state = next;
      this.emit();
      if (wantBackup && prev) this.backup(prev, opts.backup ?? "Automatic");
    }
    return ok;
  }

  private backupDue() {
    const list = this.backups();
    return !list.length || Date.now() - new Date(list[0].at).getTime() > BACKUP_EVERY_MS;
  }

  backups(): Backup[] {
    return this.read<Backup[]>(BACKUP_KEY) ?? [];
  }

  backup(state: AppState, reason: string) {
    // Backups keep every trade and badge but only a thinned value chart, to save space.
    const compact: AppState = {
      ...state,
      history: Object.fromEntries(
        Object.entries(state.history).map(([id, pts]) => {
          const step = Math.max(1, Math.ceil(pts.length / 240));
          return [id, pts.filter((_, i) => i % step === 0 || i === pts.length - 1)];
        }),
      ),
    };
    const list = [{ at: new Date().toISOString(), reason, state: compact }, ...this.backups()].slice(0, MAX_BACKUPS);
    // If storage is tight, drop the oldest backups until it fits.
    while (list.length && !this.write(BACKUP_KEY, list)) list.pop();
  }

  restore(index: number) {
    const b = this.backups()[index];
    if (!b) return false;
    return this.commit(b.state, { backup: "Before restore" });
  }

  importJson(text: string) {
    const state = migrate(JSON.parse(text));
    if (!state) throw new Error("This file is not a valid challenge backup.");
    return this.commit(state, { backup: "Before import" });
  }

  /** Supabase mode: store the latest server copy for instant paint and offline viewing (no backups). */
  cache(next: AppState | null) {
    if (next) {
      if (!this.write(STATE_KEY, next)) return false;
    } else localStorage.removeItem(STATE_KEY);
    this.state = next;
    this.emit();
    return true;
  }

  setSession(s: Session | null) {
    this.session = s;
    if (s) this.write(SESSION_KEY, s);
    else localStorage.removeItem(SESSION_KEY);
    this.emit();
  }

  cachedQuotes<T>() {
    return this.read<T>(QUOTES_KEY);
  }

  cacheQuotes(value: unknown) {
    this.write(QUOTES_KEY, value);
  }

  usage() {
    let bytes = 0;
    for (const k of [STATE_KEY, BACKUP_KEY]) bytes += (localStorage.getItem(k)?.length ?? 0) * 2;
    return bytes;
  }
}

export const localStore = new LocalStore();

/** Ask the browser not to evict our storage under pressure (best effort). */
export async function requestPersistence() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    // not supported: localStorage still persists normally
  }
}
