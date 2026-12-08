import type { AppData, Workout } from '../types';
import { setVolume, weekStart, workoutVolume } from './stats';

/**
 * Achievements are derived from the saved data, never stored: they can't get out of sync,
 * restoring a backup restores them, and badges earned before this feature existed unlock
 * with their real dates.
 */

export type Tier = 'bronze' | 'silver' | 'gold';
export type AchievementGroup = 'Consistency' | 'Strength' | 'Volume' | 'Records' | 'Habits';
type Lift = 'any' | 'bench' | 'squat' | 'deadlift' | 'press';

interface Ctx {
  workouts: number;
  totalVolume: number;
  bestSession: number;
  lift: Record<Lift, number>;
  prs: number;
  longestStreak: number;
  early: number;
  late: number;
  longSessions: number;
  measurements: number;
  templates: number;
}

export interface AchievementDef {
  id: string;
  title: string;
  desc: string;
  group: AchievementGroup;
  tier: Tier;
  target: number;
  /** Unit for the progress text, e.g. "workouts". */
  unit: string;
  value: (c: Ctx) => number;
}

const kg = (n: number) => `${n.toLocaleString()} kg`;

function defs(): AchievementDef[] {
  const list: AchievementDef[] = [];
  const add = (d: AchievementDef) => list.push(d);

  // Consistency
  for (const [n, tier, title] of [
    [1, 'bronze', 'First rep'],
    [10, 'bronze', 'Getting started'],
    [25, 'silver', 'Regular'],
    [50, 'silver', 'Dedicated'],
    [100, 'gold', 'Century'],
    [250, 'gold', 'Iron habit'],
  ] as const) {
    add({
      id: `workouts-${n}`,
      title,
      desc: n === 1 ? 'Finish your first workout' : `Finish ${n} workouts`,
      group: 'Consistency',
      tier,
      target: n,
      unit: 'workouts',
      value: (c) => c.workouts,
    });
  }
  for (const [n, tier] of [
    [2, 'bronze'],
    [4, 'bronze'],
    [8, 'silver'],
    [12, 'silver'],
    [26, 'gold'],
    [52, 'gold'],
  ] as const) {
    add({
      id: `streak-${n}`,
      title: n === 52 ? 'A whole year' : `${n}-week streak`,
      desc: `Train at least once a week for ${n} weeks in a row`,
      group: 'Consistency',
      tier,
      target: n,
      unit: 'weeks',
      value: (c) => c.longestStreak,
    });
  }

  // Strength
  const lifts: [Lift, number, Tier, string, string][] = [
    ['any', 100, 'bronze', 'Triple digits', 'Lift 100 kg in any exercise'],
    ['any', 150, 'silver', 'Heavy hitter', 'Lift 150 kg in any exercise'],
    ['any', 200, 'gold', 'Double plate club', 'Lift 200 kg in any exercise'],
    ['bench', 60, 'bronze', '60 kg bench', 'Bench press 60 kg'],
    ['bench', 100, 'gold', '100 kg bench', 'Bench press 100 kg'],
    ['squat', 100, 'silver', '100 kg squat', 'Squat 100 kg'],
    ['squat', 140, 'gold', '140 kg squat', 'Squat 140 kg'],
    ['deadlift', 140, 'silver', '140 kg deadlift', 'Deadlift 140 kg'],
    ['deadlift', 180, 'gold', '180 kg deadlift', 'Deadlift 180 kg'],
    ['press', 60, 'silver', '60 kg overhead press', 'Overhead / shoulder press 60 kg'],
  ];
  for (const [lift, n, tier, title, desc] of lifts) {
    add({ id: `lift-${lift}-${n}`, title, desc, group: 'Strength', tier, target: n, unit: 'kg', value: (c) => c.lift[lift] });
  }

  // Volume
  for (const [n, tier] of [
    [5_000, 'bronze'],
    [10_000, 'silver'],
    [20_000, 'gold'],
  ] as const) {
    add({
      id: `session-${n}`,
      title: `${kg(n)} session`,
      desc: `Move ${kg(n)} (weight × reps) in one workout`,
      group: 'Volume',
      tier,
      target: n,
      unit: 'kg',
      value: (c) => c.bestSession,
    });
  }
  for (const [n, tier, title] of [
    [100_000, 'bronze', '100 tonnes'],
    [500_000, 'silver', '500 tonnes'],
    [1_000_000, 'gold', 'Million club'],
  ] as const) {
    add({
      id: `total-${n}`,
      title,
      desc: `Move ${kg(n)} in total`,
      group: 'Volume',
      tier,
      target: n,
      unit: 'kg',
      value: (c) => c.totalVolume,
    });
  }

  // Records
  for (const [n, tier, title] of [
    [1, 'bronze', 'New best'],
    [10, 'silver', 'Record breaker'],
    [50, 'gold', 'Unstoppable'],
  ] as const) {
    add({
      id: `prs-${n}`,
      title,
      desc: n === 1 ? 'Set your first personal record' : `Set ${n} personal records`,
      group: 'Records',
      tier,
      target: n,
      unit: 'PRs',
      value: (c) => c.prs,
    });
  }

  // Habits
  add({ id: 'early-bird', title: 'Early bird', desc: 'Start a workout before 7 am', group: 'Habits', tier: 'bronze', target: 1, unit: '', value: (c) => c.early });
  add({ id: 'night-owl', title: 'Night owl', desc: 'Start a workout after 9 pm', group: 'Habits', tier: 'bronze', target: 1, unit: '', value: (c) => c.late });
  add({ id: 'marathon', title: 'Marathon session', desc: 'Train for 90 minutes or more', group: 'Habits', tier: 'silver', target: 1, unit: '', value: (c) => c.longSessions });
  add({ id: 'measured', title: 'Measured', desc: 'Log your body measurements', group: 'Habits', tier: 'bronze', target: 1, unit: '', value: (c) => c.measurements });
  add({ id: 'measured-10', title: 'Tracking progress', desc: 'Log body measurements on 10 dates', group: 'Habits', tier: 'silver', target: 10, unit: 'entries', value: (c) => c.measurements });
  add({ id: 'planner', title: 'Planner', desc: 'Create a workout template', group: 'Habits', tier: 'bronze', target: 1, unit: '', value: (c) => c.templates });
  return list;
}

export const ACHIEVEMENTS = defs();
export const GROUPS: AchievementGroup[] = ['Consistency', 'Strength', 'Volume', 'Records', 'Habits'];

const LIFT_PATTERNS: [Exclude<Lift, 'any'>, RegExp][] = [
  ['bench', /bench press/i],
  ['squat', /squat/i],
  ['deadlift', /deadlift/i],
  ['press', /(overhead|military|shoulder) press/i],
];

export interface AchievementState {
  def: AchievementDef;
  /** When it was earned (the workout's finish time, or the entry's date). */
  unlockedAt?: number;
  /** Id of the workout that earned it, when a workout did. */
  workoutId?: string;
  /** Current progress toward the target, capped at the target. */
  value: number;
}

type Event = { ts: number; kind: 'workout'; w: Workout } | { ts: number; kind: 'measurement' } | { ts: number; kind: 'template' };

export function computeAchievements(data: Pick<AppData, 'workouts' | 'exercises' | 'measurements' | 'templates'>): AchievementState[] {
  const liftOf = new Map(data.exercises.map((e) => [e.id, LIFT_PATTERNS.filter(([, re]) => re.test(e.name)).map(([l]) => l)]));
  const events: Event[] = [
    ...data.workouts.map((w) => ({ ts: w.finishedAt, kind: 'workout' as const, w })),
    ...data.measurements.map((m) => ({ ts: new Date(m.date + 'T12:00').getTime() || m.createdAt, kind: 'measurement' as const })),
    ...data.templates.map((t) => ({ ts: t.createdAt, kind: 'template' as const })),
  ].sort((a, b) => a.ts - b.ts);

  const c: Ctx = {
    workouts: 0,
    totalVolume: 0,
    bestSession: 0,
    lift: { any: 0, bench: 0, squat: 0, deadlift: 0, press: 0 },
    prs: 0,
    longestStreak: 0,
    early: 0,
    late: 0,
    longSessions: 0,
    measurements: 0,
    templates: 0,
  };
  const weeks = new Set<number>();
  const state = ACHIEVEMENTS.map((def): AchievementState => ({ def, value: 0 }));

  for (const e of events) {
    if (e.kind === 'measurement') c.measurements++;
    else if (e.kind === 'template') c.templates++;
    else {
      const w = e.w;
      c.workouts++;
      const vol = workoutVolume(w);
      c.totalVolume += vol;
      c.bestSession = Math.max(c.bestSession, vol);
      for (const we of w.exercises) {
        const lifts = liftOf.get(we.exerciseId) ?? [];
        for (const s of we.sets) {
          if (s.pr) c.prs++;
          if (s.reps < 1 || setVolume(s) <= 0) continue;
          c.lift.any = Math.max(c.lift.any, s.weight);
          for (const l of lifts) c.lift[l] = Math.max(c.lift[l], s.weight);
        }
      }
      const hour = new Date(w.startedAt).getHours();
      if (hour < 7 && hour >= 4) c.early++;
      if (hour >= 21) c.late++;
      if (w.finishedAt - w.startedAt >= 90 * 60_000 && w.finishedAt - w.startedAt <= 6 * 3_600_000) c.longSessions++;
      // Longest run of consecutive training weeks so far.
      const ws = weekStart(w.startedAt);
      if (!weeks.has(ws)) {
        weeks.add(ws);
        let run = 1;
        for (let d = new Date(ws), i = 0; i < 520; i++) {
          d.setDate(d.getDate() - 7);
          if (!weeks.has(d.getTime())) break;
          run++;
        }
        for (let d = new Date(ws), i = 0; i < 520; i++) {
          d.setDate(d.getDate() + 7);
          if (!weeks.has(d.getTime())) break;
          run++;
        }
        c.longestStreak = Math.max(c.longestStreak, run);
      }
    }
    for (const a of state) {
      if (a.unlockedAt === undefined && a.def.value(c) >= a.def.target) {
        a.unlockedAt = e.ts;
        if (e.kind === 'workout') a.workoutId = e.w.id;
      }
    }
  }
  for (const a of state) a.value = Math.min(a.def.target, a.def.value(c));
  return state;
}

/** Achievements earned by a particular workout. */
export function earnedBy(states: AchievementState[], workoutId: string): AchievementState[] {
  return states.filter((a) => a.workoutId === workoutId);
}

export function progressText(a: AchievementState): string {
  const { target, unit } = a.def;
  if (target === 1) return 'Not yet';
  return `${a.value.toLocaleString()} / ${target.toLocaleString()} ${unit}`.trim();
}
