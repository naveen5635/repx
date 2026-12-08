import type { Exercise, SetEntry, Workout, WorkoutExercise } from '../types';

export function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

export const setVolume = (s: SetEntry) => s.weight * s.reps;

export function workoutVolume(w: Pick<Workout, 'exercises'>): number {
  return w.exercises.reduce((t, we) => t + we.sets.reduce((a, s) => a + setVolume(s), 0), 0);
}

export function workoutSetCount(w: Pick<Workout, 'exercises'>): number {
  return w.exercises.reduce((t, we) => t + we.sets.length, 0);
}

export interface Totals {
  workouts: number;
  exercises: number;
  sets: number;
  volume: number;
}

/** Dashboard totals. With no saved workouts every value is 0. */
export function totals(workouts: Workout[]): Totals {
  const exerciseIds = new Set<string>();
  let sets = 0;
  let volume = 0;
  for (const w of workouts) {
    for (const we of w.exercises) {
      if (we.sets.length) exerciseIds.add(we.exerciseId);
      sets += we.sets.length;
      volume += we.sets.reduce((a, s) => a + setVolume(s), 0);
    }
  }
  return { workouts: workouts.length, exercises: exerciseIds.size, sets, volume };
}

export const byNewest = (a: Workout, b: Workout) => b.startedAt - a.startedAt;

export interface PreviousPerformance {
  workout: Workout;
  sets: SetEntry[];
}

/**
 * The most recent *saved* workout that contains this exercise.
 * Returns null when there is no real record — no estimates are invented.
 */
export function previousPerformance(
  workouts: Workout[],
  exerciseId: string,
  excludeWorkoutId?: string,
): PreviousPerformance | null {
  let best: PreviousPerformance | null = null;
  for (const w of workouts) {
    if (w.id === excludeWorkoutId) continue;
    const we = w.exercises.find((e) => e.exerciseId === exerciseId && e.sets.length > 0);
    if (!we) continue;
    if (!best || w.startedAt > best.workout.startedAt) best = { workout: w, sets: we.sets };
  }
  return best;
}

/** Epley estimated one-rep max. */
export const estimate1RM = (s: SetEntry) => (s.reps <= 1 ? s.weight : s.weight * (1 + s.reps / 30));

export interface ProgressPoint {
  date: number;
  workoutId: string;
  bestWeight: number;
  est1RM: number;
  volume: number;
  reps: number;
}

export function exerciseSeries(workouts: Workout[], exerciseId: string): ProgressPoint[] {
  const points: ProgressPoint[] = [];
  for (const w of workouts) {
    const sets = w.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets);
    if (!sets.length) continue;
    points.push({
      date: w.startedAt,
      workoutId: w.id,
      bestWeight: Math.max(...sets.map((s) => s.weight)),
      est1RM: Math.max(...sets.map(estimate1RM)),
      volume: sets.reduce((a, s) => a + setVolume(s), 0),
      reps: sets.reduce((a, s) => a + s.reps, 0),
    });
  }
  return points.sort((a, b) => a.date - b.date);
}

/** Exercises that have at least one saved set, most recently trained first. */
export function trainedExercises(workouts: Workout[], exercises: Exercise[]): Exercise[] {
  const last = new Map<string, number>();
  for (const w of workouts)
    for (const we of w.exercises)
      if (we.sets.length) last.set(we.exerciseId, Math.max(last.get(we.exerciseId) ?? 0, w.startedAt));
  return exercises.filter((e) => last.has(e.id)).sort((a, b) => (last.get(b.id) ?? 0) - (last.get(a.id) ?? 0));
}

export interface PersonalRecord {
  exercise: Exercise;
  bestWeight: number;
  bestWeightReps: number;
  best1RM: number;
  date: number;
}

export function personalRecords(workouts: Workout[], exercises: Exercise[]): PersonalRecord[] {
  return trainedExercises(workouts, exercises).map((exercise) => {
    let bestSet: SetEntry | null = null;
    let date = 0;
    let best1RM = 0;
    for (const w of workouts)
      for (const we of w.exercises)
        if (we.exerciseId === exercise.id)
          for (const s of we.sets) {
            if (!bestSet || s.weight > bestSet.weight || (s.weight === bestSet.weight && s.reps > bestSet.reps)) {
              bestSet = s;
              date = w.startedAt;
            }
            best1RM = Math.max(best1RM, estimate1RM(s));
          }
    return { exercise, bestWeight: bestSet?.weight ?? 0, bestWeightReps: bestSet?.reps ?? 0, best1RM, date };
  });
}

/** Default numbers for the next set: last session's matching set, else this session's last set. */
export function suggestDraft(
  we: WorkoutExercise,
  previous: PreviousPerformance | null,
): { weight: string; reps: string } {
  const idx = we.sets.length;
  const prevSet = previous?.sets[idx];
  if (prevSet) return { weight: fmtNum(prevSet.weight), reps: String(prevSet.reps) };
  const lastHere = we.sets[we.sets.length - 1];
  if (lastHere) return { weight: fmtNum(lastHere.weight), reps: String(lastHere.reps) };
  const lastPrev = previous?.sets[previous.sets.length - 1];
  if (lastPrev) return { weight: fmtNum(lastPrev.weight), reps: String(lastPrev.reps) };
  return { weight: '', reps: '' };
}

export function fmtNum(n: number, maxDecimals = 2): string {
  if (!Number.isFinite(n)) return '0';
  return Number(n.toFixed(maxDecimals)).toString();
}

export function fmtVolume(n: number): string {
  return Math.round(n).toLocaleString();
}

export function fmtDate(ts: number, opts: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) {
  return new Date(ts).toLocaleDateString(undefined, opts);
}

export function fmtTime(ts: number) {
  return new Date(ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export function fmtDuration(ms: number): string {
  const totalMin = Math.max(0, Math.round(ms / 60000));
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}

export function fmtClock(totalSeconds: number): string {
  const s = Math.max(0, Math.ceil(totalSeconds));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

/** Parse user-typed numbers, accepting a comma as decimal separator. */
export function parseNum(v: string): number {
  const n = parseFloat(v.replace(',', '.'));
  return Number.isFinite(n) ? n : NaN;
}

/* ------------------------------------------------------------ Personal records */

export interface PRResult {
  kind: 'weight' | 'e1rm';
  /** The previous best: heaviest weight (kg) or best estimated 1RM (kg). */
  previous: number;
  value: number;
}

/**
 * Checks whether a new set beats this exercise's best so far: saved workouts plus earlier sets in the
 * current session. Only exercises with saved history can set a PR, so a first-ever session does not
 * celebrate every set.
 */
export function detectPR(
  workouts: Workout[],
  exerciseId: string,
  sessionSets: Pick<SetEntry, 'weight' | 'reps'>[],
  next: { weight: number; reps: number },
): PRResult | null {
  const history = workouts.flatMap((w) => w.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets));
  if (!history.length || next.weight <= 0) return null;
  const all = [...history, ...sessionSets];
  const bestWeight = Math.max(...all.map((s) => s.weight));
  const best1RM = Math.max(...all.map((s) => estimate1RM(s as SetEntry)));
  if (next.weight > bestWeight) return { kind: 'weight', previous: bestWeight, value: next.weight };
  const e1rm = estimate1RM(next as SetEntry);
  if (e1rm > best1RM + 1e-9) return { kind: 'e1rm', previous: best1RM, value: e1rm };
  return null;
}

/* ------------------------------------------------------------ Calendar & streaks */

/** Local YYYY-MM-DD for a timestamp. */
export function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Monday 00:00 (local) of the week containing ts. */
export function weekStart(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getTime();
}

function prevWeek(ts: number): number {
  const d = new Date(ts);
  d.setDate(d.getDate() - 7);
  return d.getTime();
}

export interface StreakInfo {
  /** Consecutive weeks that met the goal, ending this week (or last week while this week is still open). */
  current: number;
  longest: number;
  /** Distinct training days so far this week. */
  thisWeek: number;
  /** Training days needed per week (1 when no weekly goal is set). */
  goal: number;
  /** True when this week hasn't met the goal yet but the streak from last week is still alive. */
  atRisk: boolean;
}

/** Distinct training days per week (keyed by weekStart). */
function daysPerWeek(workouts: Workout[]): Map<number, number> {
  const days = new Map<number, Set<string>>();
  for (const w of workouts) {
    const k = weekStart(w.startedAt);
    if (!days.has(k)) days.set(k, new Set());
    days.get(k)!.add(dayKey(w.startedAt));
  }
  return new Map([...days].map(([k, v]) => [k, v.size]));
}

/**
 * Weekly streaks. A week counts when it has at least `goal` training days
 * (any days of the week, not only the planned ones).
 */
export function streaks(workouts: Workout[], now = Date.now(), goal = 1): StreakInfo {
  goal = Math.max(1, Math.min(7, Math.round(goal)));
  const perWeek = daysPerWeek(workouts);
  const met = new Set([...perWeek].filter(([, n]) => n >= goal).map(([k]) => k));
  const thisWeekStart = weekStart(now);
  const thisWeek = perWeek.get(thisWeekStart) ?? 0;

  let cursor = met.has(thisWeekStart) ? thisWeekStart : prevWeek(thisWeekStart);
  let current = 0;
  while (met.has(cursor)) {
    current++;
    cursor = prevWeek(cursor);
  }

  let longest = 0;
  for (const start of met) {
    if (met.has(prevWeek(start))) continue; // only count from the first week of each run
    let len = 0;
    let c = start;
    while (met.has(c)) {
      len++;
      const d = new Date(c);
      d.setDate(d.getDate() + 7);
      c = d.getTime();
    }
    longest = Math.max(longest, len);
  }
  return { current, longest, thisWeek, goal, atRisk: current > 0 && !met.has(thisWeekStart) };
}

/** Monday-based weekday index (0 = Monday … 6 = Sunday). */
export const weekdayIndex = (ts: number) => (new Date(ts).getDay() + 6) % 7;

/** Keeps only valid, unique weekday indexes, sorted. */
export function cleanTrainingDays(v: unknown): number[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.filter((n): n is number => Number.isInteger(n) && n >= 0 && n <= 6))].sort((a, b) => a - b);
}
