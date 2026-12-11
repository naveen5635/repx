import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ActiveWorkout, AppData, BodyMetric, Exercise, Measurement, PRKind, SetDraft, Settings, Supplement, Template, Workout, WorkoutExercise } from '../types';
import { KEYS, emptyData, loadAll, removeKey, writeJSON, type StorageProblem } from './storage';
import { previousPerformance, suggestDraft, uid } from './stats';

export interface Toast {
  id: number;
  message: string;
}

interface StoreValue {
  data: AppData;
  active: ActiveWorkout | null;
  problem: StorageProblem | null;
  dismissProblem: () => void;
  toasts: Toast[];
  notify: (message: string) => void;

  /** Returns the existing exercise with that name, or creates it. catalogId links it to the library. */
  createExercise: (name: string, catalogId?: string) => Exercise;
  renameExercise: (id: string, name: string) => void;
  deleteExercise: (id: string) => boolean;

  startWorkout: (name?: string) => void;
  renameActive: (name: string) => void;
  addExerciseToActive: (exerciseId: string) => void;
  removeExerciseFromActive: (workoutExerciseId: string) => void;
  setCurrentIndex: (index: number) => void;
  setDraft: (workoutExerciseId: string, draft: SetDraft) => void;
  completeSet: (workoutExerciseId: string, weight: number, reps: number, pr?: PRKind) => void;
  deleteSet: (workoutExerciseId: string, setId: string) => void;
  startRest: (seconds: number) => void;
  adjustRest: (deltaSeconds: number) => void;
  stopRest: () => void;
  finishWorkout: () => Workout | null;
  discardWorkout: () => void;

  deleteWorkout: (id: string) => void;
  /** Saves one date's measurements, replacing any entry for that date. */
  saveMeasurement: (date: string, values: Partial<Record<BodyMetric, number>>) => Measurement;
  deleteMeasurement: (id: string) => void;
  /** Creates (no id) or updates a template. */
  saveTemplate: (t: Pick<Template, 'name' | 'exercises'> & { id?: string }) => Template;
  deleteTemplate: (id: string) => void;
  /** Creates (no id) or updates a supplement. */
  saveSupplement: (s: Omit<Supplement, 'id' | 'createdAt'> & { id?: string }) => Supplement;
  /** Deletes a supplement and its intake history. */
  deleteSupplement: (id: string) => void;
  /** Records one dose taken on a date (YYYY-MM-DD). */
  logDose: (supplementId: string, date: string) => void;
  /** Removes the most recent dose logged on a date. */
  undoDose: (supplementId: string, date: string) => void;
  /** Starts a workout with the template's exercises and planned sets. */
  startFromTemplate: (id: string) => boolean;
  updateSettings: (patch: Partial<Settings>) => void;
  replaceAllData: (data: AppData) => void;
  eraseAllData: () => void;
}

const StoreContext = createContext<StoreValue | null>(null);

export function useStore(): StoreValue {
  const v = useContext(StoreContext);
  if (!v) throw new Error('useStore must be used inside <StoreProvider>');
  return v;
}

const defaultWorkoutName = (ts: number) => {
  const h = new Date(ts).getHours();
  const part = h < 5 ? 'Night' : h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : h < 21 ? 'Evening' : 'Night';
  return `${part} Workout`;
};

export function StoreProvider({ children }: { children: ReactNode }) {
  const initial = useMemo(loadAll, []);
  const [data, setData] = useState<AppData>(initial.data);
  const [active, setActive] = useState<ActiveWorkout | null>(initial.active);
  const [problem, setProblem] = useState<StorageProblem | null>(initial.problem);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const canPersist = useRef(initial.canPersist);
  const dataRef = useRef(data);
  dataRef.current = data;

  const notify = useCallback((message: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-2), { id, message }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);

  const handleWrite = useCallback((res: ReturnType<typeof writeJSON>) => {
    if (res.ok) {
      setProblem((p) => (p && (p.kind === 'full' || p.kind === 'write-failed') ? null : p));
    } else {
      setProblem(res.problem);
    }
  }, []);

  // Auto-save: every change is written immediately.
  useEffect(() => {
    if (!canPersist.current) return;
    handleWrite(writeJSON(KEYS.data, data));
  }, [data, handleWrite]);

  useEffect(() => {
    if (!canPersist.current) return;
    if (active) handleWrite(writeJSON(KEYS.active, active));
    else removeKey(KEYS.active);
  }, [active, handleWrite]);

  // Keep several open tabs/windows in sync.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== KEYS.data && e.key !== KEYS.active) return;
      const fresh = loadAll();
      if (e.key === KEYS.data) setData(fresh.data);
      if (e.key === KEYS.active) setActive(fresh.active);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const createExercise = useCallback((rawName: string, catalogId?: string): Exercise => {
    const name = rawName.trim().replace(/\s+/g, ' ');
    const existing = dataRef.current.exercises.find(
      (e) => (catalogId && e.catalogId === catalogId) || e.name.toLowerCase() === name.toLowerCase(),
    );
    if (existing) {
      if (catalogId && !existing.catalogId) {
        const linked = { ...existing, catalogId };
        dataRef.current = { ...dataRef.current, exercises: dataRef.current.exercises.map((e) => (e.id === existing.id ? linked : e)) };
        setData(dataRef.current);
        return linked;
      }
      return existing;
    }
    const ex: Exercise = { id: uid(), name, createdAt: Date.now(), ...(catalogId ? { catalogId } : {}) };
    dataRef.current = { ...dataRef.current, exercises: [...dataRef.current.exercises, ex] };
    setData(dataRef.current);
    return ex;
  }, []);

  const renameExercise = useCallback((id: string, name: string) => {
    const clean = name.trim().replace(/\s+/g, ' ');
    if (!clean) return;
    setData((d) => ({ ...d, exercises: d.exercises.map((e) => (e.id === id ? { ...e, name: clean } : e)) }));
  }, []);

  const deleteExercise = useCallback(
    (id: string) => {
      const used =
        dataRef.current.workouts.some((w) => w.exercises.some((we) => we.exerciseId === id)) ||
        !!active?.exercises.some((we) => we.exerciseId === id);
      if (used) return false;
      setData((d) => ({ ...d, exercises: d.exercises.filter((e) => e.id !== id) }));
      return true;
    },
    [active],
  );

  const startWorkout = useCallback((name?: string) => {
    const now = Date.now();
    setActive(
      (cur) =>
        cur ?? {
          id: uid(),
          name: name?.trim() || defaultWorkoutName(now),
          startedAt: now,
          exercises: [],
          currentIndex: 0,
          drafts: {},
          rest: null,
        },
    );
  }, []);

  const patchActive = useCallback((fn: (a: ActiveWorkout) => ActiveWorkout) => {
    setActive((a) => (a ? fn(a) : a));
  }, []);

  const renameActive = useCallback((name: string) => patchActive((a) => ({ ...a, name })), [patchActive]);

  const addExerciseToActive = useCallback(
    (exerciseId: string) =>
      patchActive((a) => {
        const we = { id: uid(), exerciseId, sets: [] };
        const prev = previousPerformance(dataRef.current.workouts, exerciseId);
        return {
          ...a,
          exercises: [...a.exercises, we],
          currentIndex: a.exercises.length,
          drafts: { ...a.drafts, [we.id]: suggestDraft(we, prev) },
        };
      }),
    [patchActive],
  );

  const removeExerciseFromActive = useCallback(
    (weId: string) =>
      patchActive((a) => {
        const exercises = a.exercises.filter((e) => e.id !== weId);
        const drafts = { ...a.drafts };
        delete drafts[weId];
        return { ...a, exercises, drafts, currentIndex: Math.min(a.currentIndex, Math.max(0, exercises.length - 1)) };
      }),
    [patchActive],
  );

  const setCurrentIndex = useCallback(
    (index: number) => patchActive((a) => ({ ...a, currentIndex: Math.max(0, Math.min(index, a.exercises.length - 1)) })),
    [patchActive],
  );

  const setDraft = useCallback(
    (weId: string, draft: SetDraft) => patchActive((a) => ({ ...a, drafts: { ...a.drafts, [weId]: draft } })),
    [patchActive],
  );

  const completeSet = useCallback(
    (weId: string, weight: number, reps: number, pr?: PRKind) =>
      patchActive((a) => {
        const settings = dataRef.current.settings;
        let nextDraft: SetDraft | undefined;
        const exercises = a.exercises.map((we) => {
          if (we.id !== weId) return we;
          const set = { id: uid(), weight, reps, completedAt: Date.now(), ...(pr ? { pr } : {}) };
          const updated = { ...we, sets: [...we.sets, set] };
          nextDraft = suggestDraft(updated, previousPerformance(dataRef.current.workouts, we.exerciseId));
          return updated;
        });
        return {
          ...a,
          exercises,
          drafts: nextDraft ? { ...a.drafts, [weId]: nextDraft } : a.drafts,
          rest: settings.autoStartRest
            ? { endsAt: Date.now() + settings.restSeconds * 1000, duration: settings.restSeconds }
            : a.rest,
        };
      }),
    [patchActive],
  );

  const deleteSet = useCallback(
    (weId: string, setId: string) =>
      patchActive((a) => ({
        ...a,
        exercises: a.exercises.map((we) => (we.id === weId ? { ...we, sets: we.sets.filter((s) => s.id !== setId) } : we)),
      })),
    [patchActive],
  );

  const startRest = useCallback(
    (seconds: number) => patchActive((a) => ({ ...a, rest: { endsAt: Date.now() + seconds * 1000, duration: seconds } })),
    [patchActive],
  );

  const adjustRest = useCallback(
    (delta: number) =>
      patchActive((a) => {
        if (!a.rest) return a;
        const endsAt = Math.max(Date.now(), a.rest.endsAt + delta * 1000);
        return { ...a, rest: { endsAt, duration: Math.max(1, a.rest.duration + delta) } };
      }),
    [patchActive],
  );

  const stopRest = useCallback(() => patchActive((a) => ({ ...a, rest: null })), [patchActive]);

  const finishWorkout = useCallback((): Workout | null => {
    if (!active) return null;
    const exercises = active.exercises.filter((we) => we.sets.length > 0);
    if (!exercises.length) return null;
    const workout: Workout = {
      id: active.id,
      name: active.name.trim() || defaultWorkoutName(active.startedAt),
      startedAt: active.startedAt,
      finishedAt: Date.now(),
      exercises,
    };
    // Save the finished workout first, then clear the active one, so nothing is lost if the write fails.
    const next = { ...dataRef.current, workouts: [...dataRef.current.workouts.filter((w) => w.id !== workout.id), workout] };
    const res = canPersist.current ? writeJSON(KEYS.data, next) : ({ ok: true } as const);
    if (!res.ok) {
      setProblem(res.problem);
      return null;
    }
    dataRef.current = next;
    setData(next);
    setActive(null);
    return workout;
  }, [active]);

  const discardWorkout = useCallback(() => setActive(null), []);

  const deleteWorkout = useCallback((id: string) => {
    setData((d) => ({ ...d, workouts: d.workouts.filter((w) => w.id !== id) }));
  }, []);

  const saveMeasurement = useCallback((date: string, values: Partial<Record<BodyMetric, number>>): Measurement => {
    const existing = dataRef.current.measurements.find((m) => m.date === date);
    const entry: Measurement = existing ? { ...existing, values } : { id: uid(), date, createdAt: Date.now(), values };
    dataRef.current = {
      ...dataRef.current,
      measurements: [...dataRef.current.measurements.filter((m) => m.date !== date), entry],
    };
    setData(dataRef.current);
    return entry;
  }, []);

  const deleteMeasurement = useCallback((id: string) => {
    setData((d) => ({ ...d, measurements: d.measurements.filter((m) => m.id !== id) }));
  }, []);

  const saveTemplate = useCallback((t: Pick<Template, 'name' | 'exercises'> & { id?: string }): Template => {
    const existing = t.id ? dataRef.current.templates.find((x) => x.id === t.id) : undefined;
    const tpl: Template = existing
      ? { ...existing, name: t.name, exercises: t.exercises }
      : { id: uid(), name: t.name, createdAt: Date.now(), exercises: t.exercises };
    dataRef.current = {
      ...dataRef.current,
      templates: existing ? dataRef.current.templates.map((x) => (x.id === tpl.id ? tpl : x)) : [...dataRef.current.templates, tpl],
    };
    setData(dataRef.current);
    return tpl;
  }, []);

  const deleteTemplate = useCallback((id: string) => {
    setData((d) => ({ ...d, templates: d.templates.filter((t) => t.id !== id) }));
  }, []);

  const saveSupplement = useCallback((input: Omit<Supplement, 'id' | 'createdAt'> & { id?: string }): Supplement => {
    const existing = input.id ? dataRef.current.supplements.find((x) => x.id === input.id) : undefined;
    const { id: _id, ...fields } = input;
    void _id;
    const sup: Supplement = existing ? { id: existing.id, createdAt: existing.createdAt, ...fields } : { id: uid(), createdAt: Date.now(), ...fields };
    dataRef.current = {
      ...dataRef.current,
      supplements: existing ? dataRef.current.supplements.map((x) => (x.id === sup.id ? sup : x)) : [...dataRef.current.supplements, sup],
    };
    setData(dataRef.current);
    return sup;
  }, []);

  const deleteSupplement = useCallback((id: string) => {
    setData((d) => ({ ...d, supplements: d.supplements.filter((x) => x.id !== id), supplementLogs: d.supplementLogs.filter((l) => l.supplementId !== id) }));
  }, []);

  const logDose = useCallback((supplementId: string, date: string) => {
    setData((d) => ({ ...d, supplementLogs: [...d.supplementLogs, { id: uid(), supplementId, date, takenAt: Date.now() }] }));
  }, []);

  const undoDose = useCallback((supplementId: string, date: string) => {
    setData((d) => {
      const mine = d.supplementLogs.filter((l) => l.supplementId === supplementId && l.date === date);
      if (!mine.length) return d;
      const last = mine.reduce((a, b) => (b.takenAt >= a.takenAt ? b : a));
      return { ...d, supplementLogs: d.supplementLogs.filter((l) => l.id !== last.id) };
    });
  }, []);

  const startFromTemplate = useCallback(
    (id: string) => {
      const tpl = dataRef.current.templates.find((t) => t.id === id);
      if (!tpl || active) return false;
      const known = new Set(dataRef.current.exercises.map((e) => e.id));
      const exercises: WorkoutExercise[] = tpl.exercises
        .filter((e) => known.has(e.exerciseId))
        .map((e) => ({ id: uid(), exerciseId: e.exerciseId, sets: [], targetSets: e.sets }));
      const drafts = Object.fromEntries(
        exercises.map((we) => [we.id, suggestDraft(we, previousPerformance(dataRef.current.workouts, we.exerciseId))]),
      );
      setActive({ id: uid(), name: tpl.name, startedAt: Date.now(), exercises, currentIndex: 0, drafts, rest: null });
      dataRef.current = {
        ...dataRef.current,
        templates: dataRef.current.templates.map((t) => (t.id === id ? { ...t, lastUsedAt: Date.now() } : t)),
      };
      setData(dataRef.current);
      return true;
    },
    [active],
  );

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setData((d) => ({ ...d, settings: { ...d.settings, ...patch } }));
  }, []);

  const replaceAllData = useCallback((next: AppData) => {
    // Keep a copy of what is being replaced, in case the import was a mistake.
    writeJSON(KEYS.preImportBackup, { savedAt: Date.now(), data: dataRef.current });
    dataRef.current = next;
    setData(next);
  }, []);

  const eraseAllData = useCallback(() => {
    const fresh = emptyData();
    dataRef.current = fresh;
    setData(fresh);
    setActive(null);
    removeKey(KEYS.preImportBackup);
  }, []);

  const value: StoreValue = {
    data,
    active,
    problem,
    dismissProblem: () => setProblem(null),
    toasts,
    notify,
    createExercise,
    renameExercise,
    deleteExercise,
    startWorkout,
    renameActive,
    addExerciseToActive,
    removeExerciseFromActive,
    setCurrentIndex,
    setDraft,
    completeSet,
    deleteSet,
    startRest,
    adjustRest,
    stopRest,
    finishWorkout,
    discardWorkout,
    deleteWorkout,
    saveMeasurement,
    deleteMeasurement,
    saveTemplate,
    deleteTemplate,
    saveSupplement,
    deleteSupplement,
    logDose,
    undoDose,
    startFromTemplate,
    updateSettings,
    replaceAllData,
    eraseAllData,
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}
