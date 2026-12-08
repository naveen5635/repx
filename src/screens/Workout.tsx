import { useEffect, useMemo, useRef, useState } from 'react';
import type { Route, SetEntry, WorkoutExercise } from '../types';
import { useStore } from '../lib/store';
import { detectPR, fmtDate, fmtNum, parseNum, previousPerformance, suggestDraft, type PRResult, type PreviousPerformance } from '../lib/stats';
import { EmptyState, Sheet, Stepper, useConfirm } from '../components/ui';
import { RestTimer, playFanfare, unlockAudio, useWakeLock } from '../components/RestTimer';
import { TemplatesSection } from './Templates';
import { TrophyIcon } from '../components/Icons';
import { ArrowDown, ArrowUp, CheckIcon, ChevronLeft, ChevronRight, DumbbellIcon, EditIcon, FlagIcon, PlayIcon, PlusIcon, TrashIcon } from '../components/Icons';
import { findByName, searchLibrary, titleCase, useLibrary, type LibraryExercise } from '../lib/library';
import { ExerciseInfoSheet, LibraryThumb } from '../components/ExerciseInfo';

export function WorkoutScreen({ navigate, onFinished }: { navigate: (r: Route) => void; onFinished?: (workoutId: string) => void }) {
  const { active } = useStore();
  return active ? <ActiveWorkoutView navigate={navigate} onFinished={onFinished} /> : <StartWorkoutView />;
}

/* ---------------------------------------------------------------- Start */

function StartWorkoutView() {
  const { data, startWorkout } = useStore();
  const [name, setName] = useState('');
  const first = data.workouts.length === 0;
  return (
    <div className="screen-inner narrow">
      <header className="page-head">
        <h1>Workout</h1>
      </header>
      <section className="card start-card">
        <div className="hero-icon">
          <DumbbellIcon size={40} />
        </div>
        <h2>{first ? 'Your first workout' : 'Start a new workout'}</h2>
        <p className="muted">
          {first
            ? 'Add exercises as you go. Every set you complete is saved instantly on this device.'
            : 'Each exercise shows what you lifted last time, so you know what to beat.'}
        </p>
        <label className="field">
          <span className="field-label">Workout name (optional)</span>
          <input
            className="text-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Push Day"
            maxLength={60}
            enterKeyHint="go"
            onKeyDown={(e) => e.key === 'Enter' && startWorkout(name)}
          />
        </label>
        <button className="btn btn-primary btn-lg btn-block" onClick={() => startWorkout(name)}>
          <PlusIcon size={22} /> {first ? 'Start Your First Workout' : 'Start empty workout'}
        </button>
      </section>
      <TemplatesSection />
    </div>
  );
}

/* --------------------------------------------------------------- Active */

function useElapsed(since: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const s = Math.max(0, Math.floor((now - since) / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}

function ActiveWorkoutView({ navigate, onFinished }: { navigate: (r: Route) => void; onFinished?: (workoutId: string) => void }) {
  const store = useStore();
  const { active, data, setCurrentIndex, setDraft, completeSet, deleteSet, removeExerciseFromActive, finishWorkout, discardWorkout, renameActive, notify } = store;
  const confirm = useConfirm();
  const [picker, setPicker] = useState(false);
  const [howTo, setHowTo] = useState<LibraryExercise | null>(null);
  const [celebration, setCelebration] = useState<{ key: number; name: string; pr: PRResult; reps: number } | null>(null);
  const library = useLibrary();
  const [editingName, setEditingName] = useState(false);
  const elapsed = useElapsed(active!.startedAt);
  useWakeLock(data.settings.keepAwake);

  const a = active!;
  const names = useMemo(() => new Map(data.exercises.map((e) => [e.id, e.name])), [data.exercises]);
  const current: WorkoutExercise | undefined = a.exercises[a.currentIndex];
  const previous = useMemo(
    () => (current ? previousPerformance(data.workouts, current.exerciseId, a.id) : null),
    [current, data.workouts, a.id],
  );
  const draft = current ? (a.drafts[current.id] ?? suggestDraft(current, previous)) : { weight: '', reps: '' };
  const totalSets = a.exercises.reduce((n, e) => n + e.sets.length, 0);
  // Exercises picked from the library are linked by id; custom ones still match when the name is identical.
  const currentEx = current ? data.exercises.find((e) => e.id === current.exerciseId) : undefined;
  const libEntry =
    library && currentEx ? (library.find((l) => l.id === currentEx.catalogId) ?? findByName(library, currentEx.name)) : undefined;

  const onComplete = () => {
    if (!current) return;
    const weight = draft.weight.trim() === '' ? 0 : parseNum(draft.weight);
    const reps = parseNum(draft.reps);
    if (!Number.isFinite(weight) || weight < 0) return notify('Enter a valid weight (0 for bodyweight).');
    if (!Number.isFinite(reps) || reps < 1) return notify('Enter how many reps you did.');
    unlockAudio();
    const w = Math.round(weight * 100) / 100;
    const r = Math.round(reps);
    const pr = detectPR(data.workouts, current.exerciseId, current.sets, { weight: w, reps: r });
    completeSet(current.id, w, r, pr?.kind);
    if (pr) {
      setCelebration({ key: Date.now(), name: names.get(current.exerciseId) ?? 'Exercise', pr, reps: r });
      if (data.settings.vibrate) navigator.vibrate?.([60, 40, 60, 40, 220]);
      if (data.settings.sound) playFanfare();
    } else {
      navigator.vibrate?.(30);
    }
  };

  const onFinish = async () => {
    if (totalSets === 0) {
      const ok = await confirm({
        title: 'No sets logged',
        message: 'This workout has no completed sets, so there is nothing to save. Discard it?',
        confirmLabel: 'Discard workout',
        cancelLabel: 'Keep training',
        danger: true,
      });
      if (ok) discardWorkout();
      return;
    }
    const ok = await confirm({
      title: 'Finish workout?',
      message: `${totalSets} set${totalSets === 1 ? '' : 's'} across ${a.exercises.filter((e) => e.sets.length).length} exercise(s) will be saved to your history. Exercises without completed sets are not saved.`,
      confirmLabel: 'Finish & save',
      cancelLabel: 'Keep training',
    });
    if (!ok) return;
    const saved = finishWorkout();
    if (saved) {
      notify('Workout saved. Great work!');
      navigate('home');
      onFinished?.(saved.id);
    }
  };

  const onDiscard = async () => {
    const ok = await confirm({
      title: 'Discard workout?',
      message: `This permanently removes the ${totalSets} set(s) logged in this workout. Your saved history is not affected.`,
      confirmLabel: 'Discard',
      danger: true,
    });
    if (ok) {
      discardWorkout();
      notify('Workout discarded.');
    }
  };

  return (
    <div className="screen-inner workout-screen">
      <header className="workout-top">
        <div className="grow min0">
          {editingName ? (
            <input
              className="text-input name-input"
              autoFocus
              defaultValue={a.name}
              maxLength={60}
              enterKeyHint="done"
              onBlur={(e) => {
                renameActive(e.target.value.trim() || a.name);
                setEditingName(false);
              }}
              onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            />
          ) : (
            <button className="workout-name" onClick={() => setEditingName(true)} aria-label={`Rename workout ${a.name}`}>
              <span className="truncate">{a.name}</span> <EditIcon size={16} className="muted" />
            </button>
          )}
          <span className="muted small">
            <span className="live-dot inline" /> {elapsed} · {totalSets} sets
          </span>
        </div>
        <button className="btn btn-finish" onClick={onFinish}>
          <FlagIcon size={18} /> Finish
        </button>
      </header>

      {a.exercises.length > 0 && (
        <div className="ex-tabs" role="tablist" aria-label="Exercises in this workout">
          {a.exercises.map((we, i) => (
            <button
              key={we.id}
              role="tab"
              aria-selected={i === a.currentIndex}
              className={`ex-tab${i === a.currentIndex ? ' is-active' : ''}${we.sets.length ? ' has-sets' : ''}`}
              onClick={() => setCurrentIndex(i)}
            >
              <span className="truncate">{names.get(we.exerciseId) ?? 'Exercise'}</span>
              <span className="ex-tab-count">{we.targetSets ? `${we.sets.length}/${we.targetSets}` : we.sets.length}</span>
            </button>
          ))}
          <button className="ex-tab ex-tab-add" onClick={() => setPicker(true)} aria-label="Add exercise">
            <PlusIcon size={18} /> Add
          </button>
        </div>
      )}

      {!current ? (
        <section className="card">
          <EmptyState icon={<DumbbellIcon size={36} />} title="Add your first exercise">
            <p className="muted">Pick an exercise you have done before or type a new one.</p>
            <button className="btn btn-primary btn-lg btn-block" onClick={() => setPicker(true)}>
              <PlusIcon size={22} /> Add Exercise
            </button>
          </EmptyState>
        </section>
      ) : (
        <div className="workout-grid">
          <div className="workout-col">
            <section className="ex-header">
              <button
                className="icon-btn big"
                onClick={() => setCurrentIndex(a.currentIndex - 1)}
                disabled={a.currentIndex === 0}
                aria-label="Previous exercise"
              >
                <ChevronLeft size={28} />
              </button>
              <div className="ex-title">
                <h1>{names.get(current.exerciseId)}</h1>
                <span className="muted small">
                  Exercise {a.currentIndex + 1} of {a.exercises.length}
                </span>
                {libEntry && (
                  <button className="howto-btn" onClick={() => setHowTo(libEntry)}>
                    <PlayIcon size={14} /> How to do it
                  </button>
                )}
              </div>
              <button
                className="icon-btn big"
                onClick={() => setCurrentIndex(a.currentIndex + 1)}
                disabled={a.currentIndex >= a.exercises.length - 1}
                aria-label="Next exercise"
              >
                <ChevronRight size={28} />
              </button>
            </section>

            <Comparison previous={previous} current={current} />
          </div>

          <div className="workout-col">
            <section className="card set-entry" aria-label="Current set">
              <div className="set-entry-head">
                <h2>
                  Set {current.sets.length + 1}
                  {current.targetSets ? (
                    <span className="muted set-target">
                      {current.sets.length < current.targetSets ? ` of ${current.targetSets}` : ' · extra set'}
                    </span>
                  ) : null}
                </h2>
                {previous?.sets[current.sets.length] && (
                  <span className="target">
                    Last time: {fmtNum(previous.sets[current.sets.length].weight)} kg × {previous.sets[current.sets.length].reps}
                  </span>
                )}
              </div>
              <div className="steppers">
                <Stepper
                  label="Weight"
                  unit="kg"
                  decimal
                  step={data.settings.weightStep}
                  value={draft.weight}
                  onChange={(weight) => setDraft(current.id, { ...draft, weight })}
                />
                <Stepper label="Reps" step={1} value={draft.reps} onChange={(reps) => setDraft(current.id, { ...draft, reps })} />
              </div>
            </section>

            {/* While resting, the countdown moves into the thumb dock so it is always visible. */}
            {!a.rest && <RestTimer />}

            {current.sets.length > 0 && (
              <section className="card">
                <h3 className="card-title">Completed sets</h3>
                <ol className="set-list">
                  {current.sets.map((s, i) => (
                    <SetRow
                      key={s.id}
                      index={i}
                      set={s}
                      prev={previous?.sets[i]}
                      onDelete={async () => {
                        const ok = await confirm({
                          title: `Delete set ${i + 1}?`,
                          message: `${fmtNum(s.weight)} kg × ${s.reps} reps will be removed from this workout.`,
                          confirmLabel: 'Delete set',
                          danger: true,
                        });
                        if (ok) deleteSet(current.id, s.id);
                      }}
                    />
                  ))}
                </ol>
              </section>
            )}

            <div className="workout-secondary">
              <button className="btn btn-ghost" onClick={() => setPicker(true)}>
                <PlusIcon size={18} /> Add exercise
              </button>
              <button
                className="btn btn-ghost"
                onClick={async () => {
                  if (current.sets.length) {
                    const ok = await confirm({
                      title: 'Remove exercise?',
                      message: `${names.get(current.exerciseId)} and its ${current.sets.length} set(s) will be removed from this workout.`,
                      confirmLabel: 'Remove',
                      danger: true,
                    });
                    if (!ok) return;
                  }
                  removeExerciseFromActive(current.id);
                }}
              >
                <TrashIcon size={18} /> Remove exercise
              </button>
              <button className="btn btn-ghost danger-text" onClick={onDiscard}>
                Discard workout
              </button>
            </div>
          </div>
        </div>
      )}

      {current && (
        <div className="action-dock">
          {a.rest && <RestTimer />}
          <button className="btn btn-primary btn-xl btn-block" onClick={onComplete}>
            <CheckIcon size={26} /> Complete Set {current.sets.length + 1}
          </button>
        </div>
      )}

      {!current && (
        <div className="workout-secondary">
          <button className="btn btn-ghost danger-text" onClick={onDiscard}>
            Discard workout
          </button>
        </div>
      )}

      {picker && <ExercisePicker onClose={() => setPicker(false)} />}
      {celebration && <PRCelebration key={celebration.key} name={celebration.name} pr={celebration.pr} reps={celebration.reps} onDone={() => setCelebration(null)} />}
      {howTo && <ExerciseInfoSheet exercise={howTo} onClose={() => setHowTo(null)} />}
    </div>
  );
}

function Delta({ value, unit }: { value: number; unit: string }) {
  if (Math.abs(value) < 1e-9) return <span className="delta same">=</span>;
  const up = value > 0;
  return (
    <span className={`delta ${up ? 'up' : 'down'}`}>
      {up ? <ArrowUp size={14} /> : <ArrowDown size={14} />}
      {fmtNum(Math.abs(value))}
      {unit}
    </span>
  );
}

function SetRow({ index, set, prev, onDelete }: { index: number; set: SetEntry; prev?: SetEntry; onDelete: () => void }) {
  return (
    <li className="set-row">
      <span className="set-num">{index + 1}</span>
      <span className="set-main">
        <strong>{fmtNum(set.weight)}</strong> kg × <strong>{set.reps}</strong>
        {set.pr && (
          <span className="pr-badge" title={set.pr === 'weight' ? 'Heaviest weight ever' : 'Best estimated 1-rep max'}>
            <TrophyIcon size={13} /> PR
          </span>
        )}
      </span>
      <span className="set-deltas">
        {prev ? (
          <>
            <Delta value={set.weight - prev.weight} unit="kg" />
            <Delta value={set.reps - prev.reps} unit=" reps" />
          </>
        ) : (
          <span className="muted small">new</span>
        )}
      </span>
      <button className="icon-btn" onClick={onDelete} aria-label={`Delete set ${index + 1}`}>
        <TrashIcon size={18} />
      </button>
    </li>
  );
}

function Comparison({ previous, current }: { previous: PreviousPerformance | null; current: WorkoutExercise }) {
  if (!previous) {
    return (
      <section className="card compare compare-empty">
        <h3 className="card-title">Previous workout</h3>
        <p className="muted">No previous workout available. Your performance will be recorded for future comparison.</p>
      </section>
    );
  }
  const prevVol = previous.sets.reduce((t, s) => t + s.weight * s.reps, 0);
  const curVol = current.sets.reduce((t, s) => t + s.weight * s.reps, 0);
  return (
    <section className="card compare">
      <div className="compare-head">
        <h3 className="card-title">Last time</h3>
        <span className="muted small">{fmtDate(previous.workout.startedAt, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
      </div>
      <ol className="compare-sets">
        {previous.sets.map((s, i) => {
          const done = current.sets[i];
          return (
            <li key={s.id} className={done ? 'is-done' : i === current.sets.length ? 'is-next' : ''}>
              <span className="set-num">{i + 1}</span>
              <span>
                {fmtNum(s.weight)} kg × {s.reps}
              </span>
              {done && <CheckIcon size={16} className="ok" />}
            </li>
          );
        })}
      </ol>
      <div className="compare-foot small">
        <span className="muted">Volume</span>
        <span>
          {Math.round(curVol).toLocaleString()} / {Math.round(prevVol).toLocaleString()} kg-reps
        </span>
      </div>
    </section>
  );
}

/* --------------------------------------------------------------- Picker */

/**
 * Search "My exercises" and the library. By default adds to the active workout;
 * pass onPick to use it elsewhere (e.g. the template editor).
 */
export function ExercisePicker({ onClose, onPick, selectedIds }: { onClose: () => void; onPick?: (exerciseId: string) => void; selectedIds?: string[] }) {
  const { data, active, createExercise, addExerciseToActive } = useStore();
  const [q, setQ] = useState('');
  const query = q.trim().toLowerCase();
  const inWorkout = new Set(selectedIds ?? active?.exercises.map((e) => e.exerciseId));
  const lastUsed = useMemo(() => {
    const m = new Map<string, number>();
    for (const w of data.workouts) for (const we of w.exercises) m.set(we.exerciseId, Math.max(m.get(we.exerciseId) ?? 0, w.startedAt));
    return m;
  }, [data.workouts]);
  const list = data.exercises
    .filter((e) => !query || e.name.toLowerCase().includes(query))
    .sort((x, y) => (lastUsed.get(y.id) ?? 0) - (lastUsed.get(x.id) ?? 0) || x.name.localeCompare(y.name));
  const exact = data.exercises.some((e) => e.name.toLowerCase() === query);
  const library = useLibrary();
  const mine = new Set(data.exercises.flatMap((e) => [e.catalogId, e.name.toLowerCase()]));
  const libResults =
    library && query.length >= 2
      ? searchLibrary(library, { query }).filter((l) => !mine.has(l.id) && !mine.has(l.name.toLowerCase())).slice(0, 25)
      : [];
  const libExact = library && query ? findByName(library, query) : undefined;

  const add = (id: string) => {
    (onPick ?? addExerciseToActive)(id);
    onClose();
  };
  const create = () => {
    if (!q.trim()) return;
    // A typed name that matches the library gets its instructions and animation.
    add(createExercise(libExact?.name ?? q, libExact?.id).id);
  };
  const addFromLibrary = (l: LibraryExercise) => add(createExercise(l.name, l.id).id);

  return (
    <Sheet title="Add exercise" onClose={onClose}>
      <input
        className="text-input"
        placeholder={data.exercises.length ? 'Search or type a new exercise' : 'Type an exercise name, e.g. Bench Press'}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        maxLength={60}
        enterKeyHint="done"
        autoFocus
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          if (list.length === 1 && query) add(list[0].id);
          else if (!exact && libExact) addFromLibrary(libExact);
          else if (!exact) create();
          else if (libResults.length === 1) addFromLibrary(libResults[0]);
        }}
        aria-label="Exercise name"
      />
      {q.trim() && !exact && !libExact && (
        <button className="btn btn-ghost btn-block picker-create" onClick={create}>
          <PlusIcon size={20} /> Create custom “{q.trim()}”
        </button>
      )}
      {data.exercises.length === 0 && !q.trim() && (
        <p className="muted picker-hint">
          Your exercise list is empty. Type to search {library ? library.length : 'hundreds of'} exercises in the library, or create your own.
        </p>
      )}
      {list.length > 0 && <h3 className="picker-section">My exercises</h3>}
      <ul className="picker-list">
        {list.map((e) => (
          <li key={e.id}>
            <button className="picker-item" onClick={() => add(e.id)}>
              <span className="grow truncate">{e.name}</span>
              {inWorkout.has(e.id) ? (
                <span className="pill">{selectedIds ? 'added' : 'in workout'}</span>
              ) : lastUsed.get(e.id) ? (
                <span className="muted small">{fmtDate(lastUsed.get(e.id)!, { day: 'numeric', month: 'short' })}</span>
              ) : null}
            </button>
          </li>
        ))}
      </ul>
      {libResults.length > 0 && (
        <>
          <h3 className="picker-section">From the exercise library</h3>
          <ul className="picker-list">
            {libResults.map((l) => (
              <li key={l.id}>
                <button className="picker-item lib" onClick={() => addFromLibrary(l)}>
                  <LibraryThumb exercise={l} />
                  <span className="grow min0">
                    <span className="block truncate">{l.name}</span>
                    <span className="muted small block truncate">
                      {[l.primary.map(titleCase).join(', '), l.equipment && titleCase(l.equipment)].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <PlusIcon size={18} className="muted" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Sheet>
  );
}

/* -------------------------------------------------------- PR celebration */

const CONFETTI = Array.from({ length: 18 }, (_, i) => i);

function PRCelebration({ name, pr, reps, onDone }: { name: string; pr: PRResult; reps: number; onDone: () => void }) {
  // The workout screen re-renders every second; keep the auto-hide timer from restarting.
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const t = setTimeout(() => done.current(), 4500);
    return () => clearTimeout(t);
  }, []);
  return (
    <div className="pr-pop" role="status" aria-live="assertive" onClick={onDone}>
      <div className="confetti" aria-hidden="true">
        {CONFETTI.map((i) => (
          <i key={i} style={{ left: `${(i * 53) % 100}%`, animationDelay: `${(i % 6) * 0.08}s` }} />
        ))}
      </div>
      <div className="pr-trophy">
        <TrophyIcon size={30} />
      </div>
      <div className="pr-text">
        <strong>New personal record!</strong>
        <span>
          {name}:{' '}
          {pr.kind === 'weight'
            ? `${fmtNum(pr.value)} kg × ${reps}, your heaviest ever (was ${fmtNum(pr.previous)} kg)`
            : `best estimated 1-rep max: ${fmtNum(pr.value, 1)} kg (was ${fmtNum(pr.previous, 1)} kg)`}
        </span>
      </div>
    </div>
  );
}
