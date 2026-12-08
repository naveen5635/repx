import { useMemo, useState } from 'react';
import type { Route } from '../types';
import { useStore } from '../lib/store';
import { LIBRARY_CREDIT, facetValues, searchLibrary, titleCase, useLibrary, type LibraryExercise } from '../lib/library';
import { ExerciseInfoSheet, LibraryThumb } from '../components/ExerciseInfo';
import { ChevronRight, PlusIcon } from '../components/Icons';

const PAGE = 40;

/** Adds a library exercise to the current workout, starting one if needed. */
export function useAddFromLibrary(navigate: (r: Route) => void) {
  const { active, startWorkout, createExercise, addExerciseToActive, notify } = useStore();
  return (e: LibraryExercise) => {
    const ex = createExercise(e.name, e.id);
    if (!active) startWorkout();
    if (active?.exercises.some((we) => we.exerciseId === ex.id)) {
      notify(`${e.name} is already in this workout.`);
    } else {
      addExerciseToActive(ex.id);
    }
    navigate('workout');
  };
}

export function Library({ navigate }: { navigate: (r: Route) => void }) {
  const library = useLibrary();
  const { active } = useStore();
  const addToWorkout = useAddFromLibrary(navigate);
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState('');
  const [equipment, setEquipment] = useState('');
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState<LibraryExercise | null>(null);

  const facets = useMemo(() => (library ? facetValues(library) : { muscles: [], equipment: [] }), [library]);
  const results = useMemo(() => (library ? searchLibrary(library, { query, muscle, equipment }) : []), [library, query, muscle, equipment]);

  const reset = () => setLimit(PAGE);

  return (
    <div className="screen-inner">
      <header className="page-head">
        <div>
          <h1>Exercise library</h1>
          <p className="muted small">{library ? `${library.length} exercises with step-by-step animations` : 'Loading…'}</p>
        </div>
      </header>

      <div className="lib-filters">
        <input
          className="text-input"
          type="search"
          placeholder="Search, e.g. bench, squat, biceps"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            reset();
          }}
          enterKeyHint="search"
          aria-label="Search exercises"
        />
        <div className="lib-selects">
          <select
            className="select"
            value={muscle}
            onChange={(e) => {
              setMuscle(e.target.value);
              reset();
            }}
            aria-label="Muscle"
          >
            <option value="">All muscles</option>
            {facets.muscles.map((m) => (
              <option key={m} value={m}>
                {titleCase(m)}
              </option>
            ))}
          </select>
          <select
            className="select"
            value={equipment}
            onChange={(e) => {
              setEquipment(e.target.value);
              reset();
            }}
            aria-label="Equipment"
          >
            <option value="">All equipment</option>
            {facets.equipment.map((m) => (
              <option key={m} value={m}>
                {titleCase(m)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {library && (
        <p className="muted small" aria-live="polite">
          {results.length === library.length ? `${results.length} exercises` : `${results.length} matching`}
        </p>
      )}

      <ul className="lib-list">
        {results.slice(0, limit).map((e) => (
          <li key={e.id}>
            <button className="lib-item" onClick={() => setOpen(e)}>
              <LibraryThumb exercise={e} />
              <span className="grow min0">
                <strong className="block truncate">{e.name}</strong>
                <span className="muted small block truncate">
                  {[e.primary.map(titleCase).join(', '), e.equipment && titleCase(e.equipment)].filter(Boolean).join(' · ')}
                </span>
              </span>
              <ChevronRight size={18} className="muted" />
            </button>
          </li>
        ))}
      </ul>
      {results.length > limit && (
        <button className="btn btn-ghost btn-block" onClick={() => setLimit((l) => l + PAGE)}>
          Show more ({results.length - limit} left)
        </button>
      )}
      {library && !results.length && <p className="muted">No exercises match. Try fewer words or clear the filters.</p>}
      <p className="muted small credit">{LIBRARY_CREDIT}</p>

      {open && (
        <ExerciseInfoSheet
          exercise={open}
          onClose={() => setOpen(null)}
          footer={
            <button
              className="btn btn-primary btn-block"
              onClick={() => {
                const e = open;
                setOpen(null);
                addToWorkout(e);
              }}
            >
              <PlusIcon size={20} /> {active ? 'Add to workout' : 'Start workout with this'}
            </button>
          }
        />
      )}
    </div>
  );
}
