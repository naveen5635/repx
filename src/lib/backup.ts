import type { AppData, BodyMetric, Exercise, Measurement, SetEntry, Supplement, SupplementLog, Template, Workout } from '../types';
import { cleanSupplement, cleanSupplementLog } from './supplements';
import { cleanSettings } from './storage';
import { METRICS, isISODate } from './body';

export const BACKUP_FORMAT = 'gym-workout-tracker-backup';

export interface BackupFile {
  format: typeof BACKUP_FORMAT;
  version: 1;
  exportedAt: string;
  data: AppData;
}

export function makeBackup(data: AppData): BackupFile {
  return { format: BACKUP_FORMAT, version: 1, exportedAt: new Date().toISOString(), data };
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStr = (v: unknown): v is string => typeof v === 'string';

function cleanSet(v: unknown): SetEntry | null {
  const s = v as Partial<SetEntry>;
  if (!s || !isStr(s.id) || !isNum(s.weight) || !isNum(s.reps)) return null;
  return {
    id: s.id,
    weight: s.weight,
    reps: s.reps,
    completedAt: isNum(s.completedAt) ? s.completedAt : 0,
    ...(s.pr === 'weight' || s.pr === 'e1rm' ? { pr: s.pr } : {}),
  };
}

function cleanWorkout(v: unknown): Workout | null {
  const w = v as Partial<Workout>;
  if (!w || !isStr(w.id) || !isNum(w.startedAt) || !Array.isArray(w.exercises)) return null;
  return {
    id: w.id,
    name: isStr(w.name) ? w.name : 'Workout',
    startedAt: w.startedAt,
    finishedAt: isNum(w.finishedAt) ? w.finishedAt : w.startedAt,
    exercises: w.exercises
      .filter((e) => e && isStr(e.id) && isStr(e.exerciseId) && Array.isArray(e.sets))
      .map((e) => ({ id: e.id, exerciseId: e.exerciseId, sets: e.sets.map(cleanSet).filter((s): s is SetEntry => !!s) })),
  };
}

function cleanMeasurement(v: unknown): Measurement | null {
  const m = v as Partial<Measurement>;
  if (!m || !isStr(m.id) || !isISODate(m.date) || !m.values || typeof m.values !== 'object') return null;
  const values: Partial<Record<BodyMetric, number>> = {};
  for (const { key } of METRICS) {
    const n = (m.values as Record<string, unknown>)[key];
    if (isNum(n) && n > 0) values[key] = n;
  }
  if (!Object.keys(values).length) return null;
  return { id: m.id, date: m.date, createdAt: isNum(m.createdAt) ? m.createdAt : 0, values };
}

function cleanTemplate(v: unknown, exerciseIds: Set<string>): Template | null {
  const t = v as Partial<Template>;
  if (!t || !isStr(t.id) || !isStr(t.name) || !Array.isArray(t.exercises)) return null;
  const exercises = t.exercises
    .filter((e) => e && isStr(e.exerciseId) && exerciseIds.has(e.exerciseId))
    .map((e) => ({ exerciseId: e.exerciseId, sets: isNum(e.sets) ? Math.min(20, Math.max(1, Math.round(e.sets))) : 3 }));
  if (!exercises.length) return null;
  return {
    id: t.id,
    name: t.name,
    createdAt: isNum(t.createdAt) ? t.createdAt : 0,
    ...(isNum(t.lastUsedAt) ? { lastUsedAt: t.lastUsedAt } : {}),
    exercises,
  };
}

export type ParseResult = { ok: true; data: AppData } | { ok: false; error: string };

/** Validates an imported backup file. Accepts the wrapped format or a raw AppData object. */
export function parseBackup(text: string): ParseResult {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, error: 'This file is not valid JSON.' };
  }
  const wrapped = json as Partial<BackupFile>;
  const raw = (wrapped && wrapped.format === BACKUP_FORMAT ? wrapped.data : json) as Partial<AppData> | undefined;
  if (!raw || !Array.isArray(raw.exercises) || !Array.isArray(raw.workouts)) {
    return { ok: false, error: 'This file is not a REPX backup.' };
  }
  const exercises: Exercise[] = raw.exercises
    .filter((e) => e && isStr(e.id) && isStr(e.name))
    .map((e) => ({
      id: e.id,
      name: e.name,
      createdAt: isNum(e.createdAt) ? e.createdAt : 0,
      ...(isStr(e.catalogId) ? { catalogId: e.catalogId } : {}),
    }));
  const workouts = raw.workouts.map(cleanWorkout).filter((w): w is Workout => !!w);
  // Backups made before body tracking existed simply have no measurements.
  const measurements = (Array.isArray(raw.measurements) ? raw.measurements : []).map(cleanMeasurement).filter((m): m is Measurement => !!m);
  const ids = new Set(exercises.map((e) => e.id));
  const templates = (Array.isArray(raw.templates) ? raw.templates : []).map((t) => cleanTemplate(t, ids)).filter((t): t is Template => !!t);
  // Backups made before supplement tracking existed have no supplements.
  const supplements = (Array.isArray(raw.supplements) ? raw.supplements : []).map(cleanSupplement).filter((s): s is Supplement => !!s);
  const suppIds = new Set(supplements.map((s) => s.id));
  const supplementLogs = (Array.isArray(raw.supplementLogs) ? raw.supplementLogs : [])
    .map(cleanSupplementLog)
    .filter((l): l is SupplementLog => !!l && suppIds.has(l.supplementId));
  return {
    ok: true,
    data: { schemaVersion: 1, exercises, workouts, measurements, templates, supplements, supplementLogs, settings: cleanSettings(raw.settings) },
  };
}

/**
 * Adds imported records to the existing ones; nothing existing is removed.
 * Exercises with the same name (case-insensitive) are treated as the same exercise.
 */
export function mergeData(
  current: AppData,
  incoming: AppData,
): { data: AppData; addedWorkouts: number; addedExercises: number; addedMeasurements: number } {
  const exercises = [...current.exercises];
  const byName = new Map(exercises.map((e) => [e.name.trim().toLowerCase(), e.id]));
  const byId = new Set(exercises.map((e) => e.id));
  const idMap = new Map<string, string>();
  let addedExercises = 0;
  for (const e of incoming.exercises) {
    const existing = byName.get(e.name.trim().toLowerCase());
    if (existing) {
      idMap.set(e.id, existing);
    } else if (!byId.has(e.id)) {
      exercises.push(e);
      byId.add(e.id);
      byName.set(e.name.trim().toLowerCase(), e.id);
      idMap.set(e.id, e.id);
      addedExercises++;
    } else {
      idMap.set(e.id, e.id);
    }
  }
  const workoutIds = new Set(current.workouts.map((w) => w.id));
  const workouts = [...current.workouts];
  let addedWorkouts = 0;
  for (const w of incoming.workouts) {
    if (workoutIds.has(w.id)) continue;
    workouts.push({ ...w, exercises: w.exercises.map((we) => ({ ...we, exerciseId: idMap.get(we.exerciseId) ?? we.exerciseId })) });
    addedWorkouts++;
  }
  // Measurements: one entry per date. Existing dates keep their values; only missing dates are added.
  const dates = new Set(current.measurements.map((m) => m.date));
  const measurements = [...current.measurements];
  let addedMeasurements = 0;
  for (const m of incoming.measurements) {
    if (dates.has(m.date)) continue;
    measurements.push(m);
    dates.add(m.date);
    addedMeasurements++;
  }
  const templateIds = new Set(current.templates.map((t) => t.id));
  const templates = [
    ...current.templates,
    ...incoming.templates
      .filter((t) => !templateIds.has(t.id))
      .map((t) => ({ ...t, exercises: t.exercises.map((e) => ({ ...e, exerciseId: idMap.get(e.exerciseId) ?? e.exerciseId })) })),
  ];
  // Supplements and their logs: add anything not already present (matched by id).
  const suppIds = new Set(current.supplements.map((s) => s.id));
  const supplements = [...current.supplements, ...incoming.supplements.filter((s) => !suppIds.has(s.id))];
  const logIds = new Set(current.supplementLogs.map((l) => l.id));
  const supplementLogs = [...current.supplementLogs, ...incoming.supplementLogs.filter((l) => !logIds.has(l.id))];
  return {
    data: { ...current, exercises, workouts, measurements, templates, supplements, supplementLogs },
    addedWorkouts,
    addedExercises,
    addedMeasurements,
  };
}

export function isIOS(): boolean {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

export function isStandalone(): boolean {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.matchMedia?.('(display-mode: fullscreen)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/**
 * Saves a file. Installed iOS apps cannot follow download links reliably,
 * so the share sheet is used there ("Save to Files").
 */
export async function saveFile(blob: Blob, filename: string): Promise<void> {
  const file = new File([blob], filename, { type: blob.type });
  if (isIOS() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function dateStamp(d = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
