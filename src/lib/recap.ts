import type { AppData } from '../types';
import { computeAchievements, type AchievementState } from './achievements';
import { dayKey, workoutSetCount, workoutVolume } from './stats';

export interface MonthRecap {
  year: number;
  /** 0-based month. */
  month: number;
  label: string;
  workouts: number;
  trainingDays: number;
  sets: number;
  volume: number;
  durationMs: number;
  prs: number;
  /** Volume change vs the previous month in %, or null when that month had no training. */
  volumeChange: number | null;
  topExercise: { name: string; sets: number } | null;
  heaviest: { name: string; weight: number; reps: number } | null;
  achievements: AchievementState[];
}

export const monthKey = (year: number, month: number) => `${year}-${String(month + 1).padStart(2, '0')}`;

function inMonth(ts: number, year: number, month: number) {
  const d = new Date(ts);
  return d.getFullYear() === year && d.getMonth() === month;
}

export function monthRecap(data: AppData, year: number, month: number): MonthRecap {
  const names = new Map(data.exercises.map((e) => [e.id, e.name]));
  const ws = data.workouts.filter((w) => inMonth(w.startedAt, year, month));
  const prev = new Date(year, month - 1, 1);
  const prevVolume = data.workouts
    .filter((w) => inMonth(w.startedAt, prev.getFullYear(), prev.getMonth()))
    .reduce((n, w) => n + workoutVolume(w), 0);
  const volume = ws.reduce((n, w) => n + workoutVolume(w), 0);

  const setsByExercise = new Map<string, number>();
  let heaviest: MonthRecap['heaviest'] = null;
  let prs = 0;
  for (const w of ws) {
    for (const we of w.exercises) {
      setsByExercise.set(we.exerciseId, (setsByExercise.get(we.exerciseId) ?? 0) + we.sets.length);
      for (const s of we.sets) {
        if (s.pr) prs++;
        if (s.reps > 0 && (!heaviest || s.weight > heaviest.weight)) {
          heaviest = { name: names.get(we.exerciseId) ?? 'Exercise', weight: s.weight, reps: s.reps };
        }
      }
    }
  }
  const top = [...setsByExercise].sort((a, b) => b[1] - a[1])[0];

  return {
    year,
    month,
    label: new Date(year, month, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
    workouts: ws.length,
    trainingDays: new Set(ws.map((w) => dayKey(w.startedAt))).size,
    sets: ws.reduce((n, w) => n + workoutSetCount(w), 0),
    volume,
    durationMs: ws.reduce((n, w) => n + Math.max(0, w.finishedAt - w.startedAt), 0),
    prs,
    volumeChange: prevVolume > 0 ? Math.round(((volume - prevVolume) / prevVolume) * 100) : null,
    topExercise: top ? { name: names.get(top[0]) ?? 'Exercise', sets: top[1] } : null,
    heaviest,
    achievements: computeAchievements(data).filter((a) => a.unlockedAt !== undefined && inMonth(a.unlockedAt, year, month)),
  };
}

/** The last finished month with training, offered on Home during the first week of a new month. */
export function pendingRecap(data: AppData, now = new Date()): { year: number; month: number } | null {
  if (now.getDate() > 7) return null;
  const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const has = data.workouts.some((w) => inMonth(w.startedAt, prev.getFullYear(), prev.getMonth()));
  return has ? { year: prev.getFullYear(), month: prev.getMonth() } : null;
}
