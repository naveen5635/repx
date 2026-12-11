import type { AppData, Supplement, SupplementLog, SupplementTiming, SupplementUnit } from '../types';
import { dayKey } from './stats';

export const UNITS: SupplementUnit[] = ['g', 'mg', 'mcg', 'IU', 'ml', 'scoop', 'capsule', 'tablet'];

export const TIMINGS: { value: SupplementTiming; label: string }[] = [
  { value: 'morning', label: 'Morning' },
  { value: 'pre-workout', label: 'Pre-workout' },
  { value: 'post-workout', label: 'Post-workout' },
  { value: 'with-meals', label: 'With meals' },
  { value: 'evening', label: 'Evening' },
  { value: 'bedtime', label: 'Bedtime' },
];
const TIMING_ORDER = Object.fromEntries(TIMINGS.map((t, i) => [t.value, i]));
export const timingLabel = (t?: SupplementTiming) => TIMINGS.find((x) => x.value === t)?.label;

/** One-tap starting points. Typical label doses; always follow your product's label or your doctor's advice. */
export const PRESETS: Omit<Supplement, 'id' | 'createdAt'>[] = [
  { name: 'Creatine', dose: 5, unit: 'g', timesPerDay: 1 },
  { name: 'Whey protein', dose: 1, unit: 'scoop', timesPerDay: 1, timing: 'post-workout' },
  { name: 'Multivitamin', dose: 1, unit: 'tablet', timesPerDay: 1, timing: 'morning' },
  { name: 'Omega-3 (fish oil)', dose: 1, unit: 'capsule', timesPerDay: 1, timing: 'with-meals' },
  { name: 'Vitamin D3', dose: 1000, unit: 'IU', timesPerDay: 1, timing: 'morning' },
  { name: 'Magnesium', dose: 200, unit: 'mg', timesPerDay: 1, timing: 'evening' },
  { name: 'Pre-workout', dose: 1, unit: 'scoop', timesPerDay: 1, timing: 'pre-workout', trainingDaysOnly: true },
  { name: 'Electrolytes', dose: 1, unit: 'scoop', timesPerDay: 1, timing: 'pre-workout', trainingDaysOnly: true },
  { name: 'Zinc', dose: 15, unit: 'mg', timesPerDay: 1, timing: 'evening' },
  { name: 'Ashwagandha', dose: 600, unit: 'mg', timesPerDay: 1, timing: 'evening' },
];

export function formatDose(s: Pick<Supplement, 'dose' | 'unit'>): string {
  if (s.dose === undefined) return s.unit === 'g' || s.unit === 'mg' || s.unit === 'mcg' || s.unit === 'IU' || s.unit === 'ml' ? '' : s.unit;
  const n = Number.isInteger(s.dose) ? s.dose.toLocaleString() : String(s.dose);
  if (s.unit === 'scoop' || s.unit === 'capsule' || s.unit === 'tablet') return `${n} ${s.unit}${s.dose === 1 ? '' : 's'}`;
  return `${n} ${s.unit}`;
}

export function describeSupplement(s: Supplement): string {
  return [formatDose(s), s.timesPerDay > 1 ? `${s.timesPerDay}× a day` : '', timingLabel(s.timing), s.trainingDaysOnly ? 'training days' : '']
    .filter(Boolean)
    .join(' · ');
}

export const sortSupplements = (list: Supplement[]) =>
  [...list].sort((a, b) => (TIMING_ORDER[a.timing ?? ''] ?? 99) - (TIMING_ORDER[b.timing ?? ''] ?? 99) || a.name.localeCompare(b.name));

/** Local Date for a YYYY-MM-DD string. */
export const parseDay = (date: string) => new Date(date + 'T12:00');

export function shiftDay(date: string, days: number): string {
  const d = parseDay(date);
  d.setDate(d.getDate() + days);
  return dayKey(d.getTime());
}

/** A training day is a planned weekly-goal day, or any day with a workout. */
export function isTrainingDay(data: Pick<AppData, 'workouts' | 'settings'>, date: string): boolean {
  const wd = (parseDay(date).getDay() + 6) % 7;
  return data.settings.trainingDays.includes(wd) || data.workouts.some((w) => dayKey(w.startedAt) === date);
}

/** Doses due on a date (0 when not due: paused, not yet added, or a rest day for training-day-only supplements). */
export function dosesDue(s: Supplement, date: string, data: Pick<AppData, 'workouts' | 'settings'>, fromStart = true): number {
  if (fromStart && date < dayKey(s.createdAt)) return 0;
  if (s.trainingDaysOnly && !isTrainingDay(data, date)) return 0;
  return s.timesPerDay;
}

export function logsFor(logs: SupplementLog[], supplementId: string, date: string): SupplementLog[] {
  return logs.filter((l) => l.supplementId === supplementId && l.date === date);
}

export interface DayItem {
  s: Supplement;
  due: number;
  taken: number;
}

/**
 * The checklist for a date: active supplements that are due, plus any that were taken anyway.
 * `strict` only counts days since each supplement was added (for stats); the checklist itself
 * also shows earlier days so missed entries can be filled in.
 */
export function dayChecklist(data: AppData, date: string, strict = false): DayItem[] {
  return sortSupplements(data.supplements)
    .map((s) => ({ s, due: s.paused ? 0 : dosesDue(s, date, data, strict), taken: logsFor(data.supplementLogs, s.id, date).length }))
    .filter((i) => i.due > 0 || i.taken > 0);
}

export function daySummary(data: AppData, date: string): { due: number; taken: number } {
  return dayChecklist(data, date, true).reduce((a, i) => ({ due: a.due + i.due, taken: a.taken + Math.min(i.taken, i.due) }), { due: 0, taken: 0 });
}

/**
 * Share of due doses taken over the last `days` days (today included).
 * Today only counts what's already been taken, so the day isn't counted as missed before it ends.
 */
export function adherence(data: AppData, s: Supplement, days = 30, today = dayKey(Date.now())): number | null {
  let due = 0;
  let taken = 0;
  for (let i = 0; i < days; i++) {
    const date = shiftDay(today, -i);
    const d = dosesDue(s, date, data);
    if (!d) continue;
    const t = Math.min(d, logsFor(data.supplementLogs, s.id, date).length);
    if (date === today) {
      due += t;
      taken += t;
    } else {
      due += d;
      taken += t;
    }
  }
  return due ? Math.round((taken / due) * 100) : null;
}

/** Consecutive days (ending today, or yesterday if today isn't complete yet) where every due dose was taken. */
export function supplementStreak(data: AppData, today = dayKey(Date.now())): number {
  if (!data.supplements.some((s) => !s.paused)) return 0;
  let streak = 0;
  for (let i = 0; i < 3650; i++) {
    const date = shiftDay(today, -i);
    const { due, taken } = daySummary(data, date);
    if (!due) {
      if (data.supplements.every((s) => date < dayKey(s.createdAt))) break;
      continue; // nothing due (e.g. rest day): doesn't break the streak
    }
    if (taken >= due) streak++;
    else if (i === 0) continue; // today still in progress
    else break;
  }
  return streak;
}

/* ------------------------------------------------------------ Backup validation */

const isStr = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export function cleanSupplement(v: unknown): Supplement | null {
  const s = v as Partial<Supplement>;
  if (!s || !isStr(s.id) || !isStr(s.name)) return null;
  return {
    id: s.id,
    name: s.name.slice(0, 60),
    ...(isNum(s.dose) && s.dose > 0 ? { dose: s.dose } : {}),
    unit: UNITS.includes(s.unit as SupplementUnit) ? (s.unit as SupplementUnit) : 'g',
    timesPerDay: isNum(s.timesPerDay) ? Math.min(6, Math.max(1, Math.round(s.timesPerDay))) : 1,
    ...(TIMINGS.some((t) => t.value === s.timing) ? { timing: s.timing } : {}),
    ...(s.trainingDaysOnly === true ? { trainingDaysOnly: true } : {}),
    ...(s.paused === true ? { paused: true } : {}),
    createdAt: isNum(s.createdAt) ? s.createdAt : 0,
  };
}

export function cleanSupplementLog(v: unknown): SupplementLog | null {
  const l = v as Partial<SupplementLog>;
  if (!l || !isStr(l.id) || !isStr(l.supplementId) || !isStr(l.date) || !/^\d{4}-\d{2}-\d{2}$/.test(l.date)) return null;
  return { id: l.id, supplementId: l.supplementId, date: l.date, takenAt: isNum(l.takenAt) ? l.takenAt : 0 };
}
