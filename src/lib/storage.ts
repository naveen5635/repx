import type { ActiveWorkout, AppData, Settings } from '../types';
import { cleanTrainingDays } from './stats';

/**
 * LocalStorage is the only persistent store. Keys are versioned so the
 * schema can evolve without clobbering older data.
 */
export const KEYS = {
  data: 'gym-tracker:v1:data',
  active: 'gym-tracker:v1:active-workout',
  ui: 'gym-tracker:v1:ui',
  preImportBackup: 'gym-tracker:v1:backup-before-import',
  corruptPrefix: 'gym-tracker:v1:unreadable-',
} as const;

export const DEFAULT_SETTINGS: Settings = {
  restSeconds: 90,
  weightStep: 2.5,
  autoStartRest: true,
  vibrate: true,
  sound: true,
  keepAwake: true,
  trainingDays: [],
};

/** Fills in missing settings (older saves) and drops invalid weekly-goal days. */
export function cleanSettings(raw: unknown): Settings {
  const s = { ...DEFAULT_SETTINGS, ...(raw && typeof raw === 'object' ? (raw as Partial<Settings>) : {}) };
  return { ...s, trainingDays: cleanTrainingDays(s.trainingDays) };
}

/** A brand-new install starts completely empty: no seeded exercises, workouts or sets. */
export function emptyData(): AppData {
  return { schemaVersion: 1, exercises: [], workouts: [], measurements: [], templates: [], supplements: [], supplementLogs: [], settings: { ...DEFAULT_SETTINGS } };
}

export type StorageProblem =
  | { kind: 'unavailable' }
  | { kind: 'full' }
  | { kind: 'write-failed'; message: string }
  | { kind: 'recovered-corrupt'; backupKey: string | null };

export function describeProblem(p: StorageProblem): string {
  switch (p.kind) {
    case 'unavailable':
      return 'Storage is unavailable (private browsing or blocked site data). Changes will be lost when you close the app — export a backup from Settings.';
    case 'full':
      return 'Device storage is full, so your latest changes could not be saved. Export a backup from Settings, then free up space.';
    case 'write-failed':
      return `Your latest changes could not be saved (${p.message}). Export a backup from Settings.`;
    case 'recovered-corrupt':
      return p.backupKey
        ? 'Saved data could not be read. It was kept untouched under a recovery key and the app started fresh. Nothing was deleted.'
        : 'Saved data could not be read, and there was no room to copy it aside. Saving is paused so it is not overwritten.';
  }
}

export function storageAvailable(): boolean {
  try {
    const k = 'gym-tracker:probe';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return true;
  } catch {
    return false;
  }
}

function isQuotaError(e: unknown): boolean {
  return (
    e instanceof DOMException &&
    (e.name === 'QuotaExceededError' || e.name === 'NS_ERROR_DOM_QUOTA_REACHED' || e.code === 22 || e.code === 1014)
  );
}

export type WriteResult = { ok: true } | { ok: false; problem: StorageProblem };

export function writeJSON(key: string, value: unknown): WriteResult {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return { ok: true };
  } catch (e) {
    if (isQuotaError(e)) return { ok: false, problem: { kind: 'full' } };
    return { ok: false, problem: { kind: 'write-failed', message: e instanceof Error ? e.message : String(e) } };
  }
}

export function removeKey(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

/** Light structural validation; anything else is treated as unreadable. */
export function isAppData(v: unknown): v is AppData {
  if (!v || typeof v !== 'object') return false;
  const d = v as Partial<AppData>;
  return d.schemaVersion === 1 && Array.isArray(d.exercises) && Array.isArray(d.workouts);
}

function isActiveWorkout(v: unknown): v is ActiveWorkout {
  if (!v || typeof v !== 'object') return false;
  const a = v as Partial<ActiveWorkout>;
  return typeof a.id === 'string' && typeof a.startedAt === 'number' && Array.isArray(a.exercises);
}

export interface LoadResult {
  data: AppData;
  active: ActiveWorkout | null;
  problem: StorageProblem | null;
  /** When false, saving is paused so unreadable data is never overwritten. */
  canPersist: boolean;
}

/**
 * Copies unreadable data to a separate key instead of discarding it.
 * Returns the recovery key, or null when there was no room to copy it.
 */
function quarantine(raw: string): string | null {
  const key = KEYS.corruptPrefix + Date.now();
  try {
    localStorage.setItem(key, raw);
    return key;
  } catch {
    return null;
  }
}

export function loadAll(): LoadResult {
  if (!storageAvailable()) {
    return { data: emptyData(), active: null, problem: { kind: 'unavailable' }, canPersist: false };
  }

  let data = emptyData();
  let problem: StorageProblem | null = null;
  let canPersist = true;

  const raw = localStorage.getItem(KEYS.data);
  if (raw !== null) {
    let parsed: unknown = undefined;
    try {
      parsed = JSON.parse(raw);
    } catch {
      /* handled below */
    }
    if (isAppData(parsed)) {
      data = {
        ...parsed,
        // Data saved before body tracking existed has no measurements list.
        measurements: Array.isArray(parsed.measurements) ? parsed.measurements : [],
        templates: Array.isArray(parsed.templates) ? parsed.templates : [],
        supplements: Array.isArray(parsed.supplements) ? parsed.supplements : [],
        supplementLogs: Array.isArray(parsed.supplementLogs) ? parsed.supplementLogs : [],
        settings: cleanSettings(parsed.settings),
      };
    } else {
      const backupKey = quarantine(raw);
      problem = { kind: 'recovered-corrupt', backupKey };
      if (backupKey) {
        removeKey(KEYS.data);
      } else {
        canPersist = false;
      }
    }
  }

  let active: ActiveWorkout | null = null;
  const rawActive = localStorage.getItem(KEYS.active);
  if (rawActive !== null) {
    try {
      const parsed = JSON.parse(rawActive);
      if (isActiveWorkout(parsed)) {
        active = { ...parsed, drafts: parsed.drafts ?? {}, rest: parsed.rest ?? null, currentIndex: parsed.currentIndex ?? 0 };
      } else {
        quarantine(rawActive);
      }
    } catch {
      quarantine(rawActive);
    }
  }

  return { data, active, problem, canPersist };
}

/** Small per-device UI preferences (e.g. dismissed install banner). Never critical. */
export function readUi<T extends object>(fallback: T): T {
  try {
    const raw = localStorage.getItem(KEYS.ui);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

export function writeUi(value: object): void {
  writeJSON(KEYS.ui, value);
}
