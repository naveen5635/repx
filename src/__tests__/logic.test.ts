import { beforeEach, describe, expect, it } from 'vitest';
import { KEYS, emptyData, loadAll, writeJSON } from '../lib/storage';
import { previousPerformance, suggestDraft, totals } from '../lib/stats';
import { makeBackup, mergeData, parseBackup } from '../lib/backup';
import type { AppData, Workout } from '../types';

const w = (id: string, startedAt: number, exerciseId: string, sets: [number, number][]): Workout => ({
  id,
  name: id,
  startedAt,
  finishedAt: startedAt + 3600_000,
  exercises: [{ id: id + '-we', exerciseId, sets: sets.map(([weight, reps], i) => ({ id: `${id}-${i}`, weight, reps, completedAt: startedAt })) }],
});

beforeEach(() => localStorage.clear());

describe('first launch', () => {
  it('starts completely empty with zero totals', () => {
    const { data, active, problem } = loadAll();
    expect(data.workouts).toEqual([]);
    expect(data.exercises).toEqual([]);
    expect(active).toBeNull();
    expect(problem).toBeNull();
    expect(totals(data.workouts)).toEqual({ workouts: 0, exercises: 0, sets: 0, volume: 0 });
  });
});

describe('storage safety', () => {
  it('round-trips data and the active workout under versioned keys', () => {
    const data: AppData = { ...emptyData(), workouts: [w('a', 1, 'bench', [[60, 8]])] };
    writeJSON(KEYS.data, data);
    writeJSON(KEYS.active, { id: 'x', name: 'Push', startedAt: 5, exercises: [] });
    const res = loadAll();
    expect(KEYS.data).toMatch(/:v1:/);
    expect(res.data.workouts).toHaveLength(1);
    expect(res.active?.name).toBe('Push');
    expect(res.active?.drafts).toEqual({});
  });

  it('never silently deletes unreadable data', () => {
    localStorage.setItem(KEYS.data, '{not json');
    const res = loadAll();
    expect(res.problem?.kind).toBe('recovered-corrupt');
    const kept = Object.keys(localStorage).filter((k) => k.startsWith(KEYS.corruptPrefix));
    expect(kept).toHaveLength(1);
    expect(localStorage.getItem(kept[0])).toBe('{not json');
  });
});

describe('previous workout comparison', () => {
  it('uses only real saved records, most recent first', () => {
    const ws = [w('old', 1000, 'bench', [[50, 10]]), w('new', 2000, 'bench', [[60, 8], [60, 7]]), w('other', 3000, 'squat', [[100, 5]])];
    expect(previousPerformance(ws, 'bench')?.workout.id).toBe('new');
    expect(previousPerformance(ws, 'deadlift')).toBeNull();
    expect(previousPerformance(ws, 'bench', 'new')?.workout.id).toBe('old');
  });

  it('suggests the next set from last time, else leaves it blank', () => {
    const prev = previousPerformance([w('p', 1, 'bench', [[60, 8], [62.5, 6]])], 'bench');
    expect(suggestDraft({ id: 'x', exerciseId: 'bench', sets: [] }, prev)).toEqual({ weight: '60', reps: '8' });
    expect(suggestDraft({ id: 'x', exerciseId: 'bench', sets: [] }, null)).toEqual({ weight: '', reps: '' });
  });
});

describe('totals', () => {
  it('counts workouts, distinct exercises, sets and kg-reps', () => {
    const t = totals([w('a', 1, 'bench', [[60, 8], [60, 8]]), w('b', 2, 'squat', [[100, 5]])]);
    expect(t).toEqual({ workouts: 2, exercises: 2, sets: 3, volume: 60 * 8 * 2 + 500 });
  });
});

describe('backup', () => {
  it('exports and re-imports losslessly', () => {
    const data: AppData = { ...emptyData(), exercises: [{ id: 'bench', name: 'Bench Press', createdAt: 1 }], workouts: [w('a', 1, 'bench', [[60, 8]])] };
    const res = parseBackup(JSON.stringify(makeBackup(data)));
    expect(res.ok && res.data.workouts).toEqual(data.workouts);
  });

  it('rejects files that are not backups', () => {
    expect(parseBackup('hello').ok).toBe(false);
    expect(parseBackup('{"foo":1}').ok).toBe(false);
  });

  it('merges without removing anything and maps same-named exercises', () => {
    const cur: AppData = { ...emptyData(), exercises: [{ id: 'b1', name: 'Bench Press', createdAt: 1 }], workouts: [w('a', 1, 'b1', [[60, 8]])] };
    const inc: AppData = {
      ...emptyData(),
      exercises: [{ id: 'b2', name: 'bench press', createdAt: 1 }],
      workouts: [w('a', 1, 'b2', [[1, 1]]), w('c', 2, 'b2', [[70, 5]])],
    };
    const m = mergeData(cur, inc);
    expect(m.addedWorkouts).toBe(1);
    expect(m.addedExercises).toBe(0);
    expect(m.data.workouts).toHaveLength(2);
    expect(m.data.workouts.find((x) => x.id === 'c')?.exercises[0].exerciseId).toBe('b1');
    expect(m.data.workouts.find((x) => x.id === 'a')?.exercises[0].sets[0].weight).toBe(60);
  });
});

describe('body measurements', () => {
  it('loads data saved before measurements existed', () => {
    const old = { schemaVersion: 1, exercises: [], workouts: [], settings: {} };
    writeJSON(KEYS.data, old);
    expect(loadAll().data.measurements).toEqual([]);
  });

  it('round-trips through backup and merges by date without overwriting', () => {
    const m = (id: string, date: string, weight: number) => ({ id, date, createdAt: 1, values: { weight, waist: 34 } });
    const cur: AppData = { ...emptyData(), measurements: [m('a', '2026-12-01', 80)] };
    const parsed = parseBackup(JSON.stringify(makeBackup({ ...emptyData(), measurements: [m('b', '2026-12-01', 99), m('c', '2026-12-05', 79)] })));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.measurements).toHaveLength(2);
    const merged = mergeData(cur, parsed.data);
    expect(merged.addedMeasurements).toBe(1);
    expect(merged.data.measurements.find((x) => x.date === '2026-12-01')?.values.weight).toBe(80);
  });

  it('drops invalid measurement values from imported files', () => {
    const res = parseBackup(JSON.stringify({ exercises: [], workouts: [], measurements: [{ id: 'x', date: 'bad', values: { weight: 1 } }, { id: 'y', date: '2026-01-02', values: { chest: -3, arms: 14 } }] }));
    expect(res.ok && res.data.measurements).toEqual([{ id: 'y', date: '2026-01-02', createdAt: 0, values: { arms: 14 } }]);
  });
});

describe('exercise library', () => {
  it('bundles the open-source catalogue with instructions and frames', async () => {
    const { searchLibrary, findByName } = await import('../lib/library');
    const lib = (await import('../data/exercise-library.json')).default.exercises;
    expect(lib.length).toBeGreaterThan(800);
    expect(searchLibrary(lib, { query: 'barbell deadlift' })[0].name).toBe('Barbell Deadlift');
    expect(findByName(lib, 'barbell squat')?.steps.length).toBeGreaterThan(0);
    expect(lib.filter((e: { frames: number }) => e.frames === 2).length).toBeGreaterThan(850);
  });
});

describe('personal records', () => {
  const hist = [w('a', 1, 'bench', [[60, 8], [62.5, 6]])];
  it('does not celebrate a first-ever session', async () => {
    const { detectPR } = await import('../lib/stats');
    expect(detectPR([], 'bench', [], { weight: 100, reps: 5 })).toBeNull();
  });
  it('detects a heavier weight', async () => {
    const { detectPR } = await import('../lib/stats');
    expect(detectPR(hist, 'bench', [], { weight: 65, reps: 3 })).toMatchObject({ kind: 'weight', previous: 62.5, value: 65 });
  });
  it('detects a better estimated 1RM at the same weight', async () => {
    const { detectPR } = await import('../lib/stats');
    expect(detectPR(hist, 'bench', [], { weight: 62.5, reps: 8 })?.kind).toBe('e1rm');
    expect(detectPR(hist, 'bench', [], { weight: 60, reps: 8 })).toBeNull();
  });
  it('counts earlier sets in the same session', async () => {
    const { detectPR } = await import('../lib/stats');
    expect(detectPR(hist, 'bench', [{ weight: 70, reps: 3 }], { weight: 67.5, reps: 3 })).toBeNull();
  });
});

describe('weekly streaks', () => {
  it('counts consecutive weeks and keeps an unfinished week alive', async () => {
    const { streaks } = await import('../lib/stats');
    const now = new Date(2026, 11, 10, 12).getTime(); // Thursday
    const day = (y: number, m: number, d: number) => new Date(y, m, d, 9).getTime();
    const ws = [
      w('a', day(2026, 10, 17), 'x', [[1, 1]]), // 3 weeks ago
      w('b', day(2026, 10, 24), 'x', [[1, 1]]), // 2 weeks ago
      w('c', day(2026, 11, 2), 'x', [[1, 1]]), // last week
      w('d', day(2026, 9, 1), 'x', [[1, 1]]), // older, separate run
    ];
    expect(streaks(ws, now)).toEqual({ current: 3, longest: 3, thisWeek: 0, goal: 1, atRisk: true });
    expect(streaks([...ws, w('e', day(2026, 11, 8), 'x', [[1, 1]])], now)).toMatchObject({ current: 4, thisWeek: 1, atRisk: false });
    expect(streaks([], now).current).toBe(0);
  });

  it('counts distinct training days against a weekly goal', async () => {
    const { streaks, cleanTrainingDays } = await import('../lib/stats');
    const now = new Date(2026, 11, 10, 12).getTime(); // Thursday 10 Dec
    const at = (d: number, h = 9) => new Date(2026, 11, d, h).getTime();
    const ws = [
      // last week (30 Nov – 6 Dec): 3 days, two workouts on the same day
      w('a', at(1), 'x', [[1, 1]]),
      w('b', at(1, 18), 'x', [[1, 1]]),
      w('c', at(3), 'x', [[1, 1]]),
      w('d', at(5), 'x', [[1, 1]]),
      // this week: 2 days so far
      w('e', at(7), 'x', [[1, 1]]),
      w('f', at(9), 'x', [[1, 1]]),
    ];
    expect(streaks(ws, now, 3)).toEqual({ current: 1, longest: 1, thisWeek: 2, goal: 3, atRisk: true });
    expect(streaks(ws, now, 4)).toMatchObject({ current: 0, thisWeek: 2, atRisk: false });
    expect(streaks(ws, now, 2)).toMatchObject({ current: 2, atRisk: false });
    expect(cleanTrainingDays([4, 0, 4, 9, -1, 2.5, '1'])).toEqual([0, 4]);
    expect(cleanTrainingDays(null)).toEqual([]);
  });
});

describe('achievements', () => {
  it('derives badges and unlock dates from history', async () => {
    const { computeAchievements, earnedBy } = await import('../lib/achievements');
    const exercises = [
      { id: 'b', name: 'Barbell Bench Press', createdAt: 0 },
      { id: 's', name: 'Back Squat', createdAt: 0 },
    ];
    const at = (m: number, d: number) => new Date(2026, m, d, 18).getTime();
    const workouts = [
      w('w1', at(9, 5), 'b', [[50, 10]]),
      w('w2', at(9, 12), 'b', [[60, 5], [60, 5]]),
      w('w3', at(9, 19), 's', [[100, 5]]),
    ];
    workouts[2].exercises[0].sets[0].pr = 'weight';
    const st = computeAchievements({ workouts, exercises, measurements: [], templates: [] });
    const get = (id: string) => st.find((a) => a.def.id === id)!;
    expect(get('workouts-1').workoutId).toBe('w1');
    expect(get('workouts-1').unlockedAt).toBe(workouts[0].finishedAt);
    expect(get('lift-bench-60').workoutId).toBe('w2');
    expect(get('lift-squat-100').workoutId).toBe('w3');
    expect(get('lift-any-100').workoutId).toBe('w3');
    expect(get('lift-bench-100').unlockedAt).toBeUndefined();
    expect(get('lift-bench-100').value).toBe(60);
    expect(get('streak-2').workoutId).toBe('w2');
    expect(get('prs-1').workoutId).toBe('w3');
    expect(get('workouts-10').value).toBe(3);
    expect(earnedBy(st, 'w3').map((a) => a.def.id).sort()).toEqual(['lift-any-100', 'lift-squat-100', 'prs-1'].sort());
  });
});

describe('monthly recap', () => {
  it('summarises a month and compares volume with the previous one', async () => {
    const { monthRecap, pendingRecap } = await import('../lib/recap');
    const data = emptyData();
    data.exercises = [{ id: 'b', name: 'Bench', createdAt: 0 }, { id: 'r', name: 'Row', createdAt: 0 }];
    data.workouts = [
      w('oct', new Date(2026, 9, 20, 9).getTime(), 'b', [[50, 10]]), // 500
      w('n1', new Date(2026, 10, 2, 9).getTime(), 'b', [[60, 10], [60, 10]]), // 1200
      w('n2', new Date(2026, 10, 2, 19).getTime(), 'r', [[40, 10]]), // 400, same day
      w('n3', new Date(2026, 10, 9, 9).getTime(), 'b', [[70, 5]]), // 350
    ];
    const r = monthRecap(data, 2026, 10);
    expect(r).toMatchObject({ workouts: 3, trainingDays: 2, sets: 4, volume: 1950, volumeChange: 290 });
    expect(r.topExercise).toEqual({ name: 'Bench', sets: 3 });
    expect(r.heaviest).toEqual({ name: 'Bench', weight: 70, reps: 5 });
    expect(pendingRecap(data, new Date(2026, 11, 3))).toEqual({ year: 2026, month: 10 });
    expect(pendingRecap(data, new Date(2026, 11, 15))).toBeNull();
    expect(pendingRecap(data, new Date(2027, 0, 2))).toBeNull(); // nothing in December
  });
});

describe('supplements', () => {
  it('computes what is due, training-day-only items, adherence and streaks', async () => {
    const { dayChecklist, daySummary, adherence, supplementStreak, shiftDay } = await import('../lib/supplements');
    const data = emptyData();
    const today = '2026-12-10'; // Thursday
    const created = new Date(2026, 11, 1, 8).getTime();
    data.settings.trainingDays = [0, 2, 4]; // Mon, Wed, Fri
    data.supplements = [
      { id: 'cr', name: 'Creatine', dose: 5, unit: 'g', timesPerDay: 1, createdAt: created },
      { id: 'pre', name: 'Pre-workout', unit: 'scoop', timesPerDay: 1, trainingDaysOnly: true, createdAt: created },
      { id: 'fish', name: 'Fish oil', unit: 'capsule', timesPerDay: 2, createdAt: created },
      { id: 'old', name: 'Paused one', unit: 'g', timesPerDay: 1, paused: true, createdAt: created },
    ];
    const log = (supplementId: string, date: string) => data.supplementLogs.push({ id: `${supplementId}-${date}-${data.supplementLogs.length}`, supplementId, date, takenAt: 0 });
    // Thursday is not a planned day and has no workout: pre-workout isn't due.
    expect(dayChecklist(data, today).map((i) => i.s.id)).toEqual(['cr', 'fish']);
    // A workout makes it a training day.
    data.workouts = [w('x', new Date(2026, 11, 10, 18).getTime(), 'e', [[1, 1]])];
    expect(dayChecklist(data, today).map((i) => i.s.id).sort()).toEqual(['cr', 'fish', 'pre']);
    data.workouts = [];

    // Last 3 days fully taken, the day before only partly.
    for (let i = 1; i <= 3; i++) {
      const d = shiftDay(today, -i);
      for (const item of dayChecklist(data, d)) for (let n = 0; n < item.due; n++) log(item.s.id, d);
    }
    log('cr', shiftDay(today, -4));
    expect(supplementStreak(data, today)).toBe(3); // today still open, doesn't break it
    expect(daySummary(data, today)).toEqual({ due: 3, taken: 0 });
    log('cr', today);
    expect(daySummary(data, today)).toEqual({ due: 3, taken: 1 });
    // Creatine since 1 Dec: 9 past days due, taken on 4 of them (+ today, which counts only once taken).
    expect(adherence(data, data.supplements[0], 30, today)).toBe(Math.round((5 / 10) * 100));
    // Days before a supplement was added are not counted as missed.
    expect(dayChecklist(data, '2026-11-19', true)).toEqual([]);
    expect(dayChecklist(data, '2026-11-19').length).toBe(2); // but can still be back-filled
  });

  it('round-trips through backup and drops logs for unknown supplements', async () => {
    const { makeBackup, parseBackup, mergeData } = await import('../lib/backup');
    const data = emptyData();
    data.supplements = [{ id: 's1', name: 'Creatine', dose: 5, unit: 'g', timesPerDay: 1, createdAt: 1 }];
    data.supplementLogs = [
      { id: 'l1', supplementId: 's1', date: '2026-12-01', takenAt: 2 },
      { id: 'l2', supplementId: 'ghost', date: '2026-12-01', takenAt: 3 },
      { id: 'l3', supplementId: 's1', date: 'bad', takenAt: 4 },
    ];
    const parsed = parseBackup(JSON.stringify(makeBackup(data)));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.supplements).toEqual(data.supplements);
    expect(parsed.data.supplementLogs.map((l) => l.id)).toEqual(['l1']);
    const merged = mergeData(emptyData(), parsed.data).data;
    expect(merged.supplements.length).toBe(1);
    expect(mergeData(merged, parsed.data).data.supplementLogs.length).toBe(1); // no duplicates
    // Old backups without supplements still load.
    const old = parseBackup(JSON.stringify({ exercises: [], workouts: [] }));
    expect(old.ok && old.data.supplements).toEqual([]);
  });
});
