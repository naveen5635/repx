import { useState, type ReactNode } from 'react';
import { LIBRARY_CREDIT, frameUrl, titleCase, type LibraryExercise } from '../lib/library';
import { Sheet } from './ui';
import { DumbbellIcon } from './Icons';

/**
 * "How to" animation: the start and end photos cross-fade in a loop.
 * Tap to pause. With reduced motion, both positions are shown side by side.
 */
export function ExerciseAnimation({ exercise }: { exercise: LibraryExercise }) {
  const [paused, setPaused] = useState(false);
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(0);

  if (!exercise.frames || failed) {
    return (
      <div className="exanim exanim-missing">
        <DumbbellIcon size={32} />
        <span className="small">{failed ? 'Images need an internet connection the first time.' : 'No images for this exercise.'}</span>
      </div>
    );
  }
  const twoFrames = exercise.frames > 1;
  return (
    <button
      type="button"
      className={`exanim${paused ? ' is-paused' : ''}${twoFrames ? ' two' : ''}${loaded >= Math.min(2, exercise.frames) ? ' is-ready' : ''}`}
      onClick={() => setPaused((p) => !p)}
      aria-label={paused ? 'Play exercise animation' : 'Pause exercise animation'}
    >
      <img src={frameUrl(exercise.id, 0)} alt={`${exercise.name}, start position`} onLoad={() => setLoaded((n) => n + 1)} onError={() => setFailed(true)} />
      {twoFrames && (
        <img className="exanim-b" src={frameUrl(exercise.id, 1)} alt={`${exercise.name}, end position`} onLoad={() => setLoaded((n) => n + 1)} onError={() => setFailed(true)} />
      )}
      {twoFrames && <span className="exanim-badge">{paused ? 'Paused · tap to play' : 'Tap to pause'}</span>}
    </button>
  );
}

export function LibraryThumb({ exercise }: { exercise: LibraryExercise }) {
  const [failed, setFailed] = useState(false);
  return exercise.frames && !failed ? (
    <img className="lib-thumb" src={frameUrl(exercise.id, 0)} alt="" loading="lazy" decoding="async" onError={() => setFailed(true)} />
  ) : (
    <span className="lib-thumb lib-thumb-empty" aria-hidden="true">
      <DumbbellIcon size={20} />
    </span>
  );
}

export function ExerciseTags({ exercise }: { exercise: LibraryExercise }) {
  const tags = [exercise.equipment, exercise.level, exercise.mechanic, exercise.category].filter(Boolean) as string[];
  return (
    <div className="tags">
      {tags.map((t) => (
        <span key={t} className="tag">
          {titleCase(t)}
        </span>
      ))}
    </div>
  );
}

export function ExerciseInfoSheet({ exercise, onClose, footer }: { exercise: LibraryExercise; onClose: () => void; footer?: ReactNode }) {
  return (
    <Sheet title={exercise.name} onClose={onClose} footer={footer}>
      <ExerciseAnimation exercise={exercise} />
      <ExerciseTags exercise={exercise} />
      <dl className="muscles">
        <div>
          <dt>Primary</dt>
          <dd>{exercise.primary.map(titleCase).join(', ') || '—'}</dd>
        </div>
        {exercise.secondary.length > 0 && (
          <div>
            <dt>Secondary</dt>
            <dd>{exercise.secondary.map(titleCase).join(', ')}</dd>
          </div>
        )}
      </dl>
      {exercise.steps.length > 0 && (
        <>
          <h3 className="howto-title">How to do it</h3>
          <ol className="howto">
            {exercise.steps.map((s, i) => (
              <li key={i}>
                <span className="step-num sm">{i + 1}</span>
                <span>{s}</span>
              </li>
            ))}
          </ol>
        </>
      )}
      <p className="muted small credit">{LIBRARY_CREDIT}</p>
    </Sheet>
  );
}
