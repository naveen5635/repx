import { useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import { byNewest, exerciseSeries, fmtDate, fmtNum, fmtVolume, personalRecords, trainedExercises, workoutVolume } from '../lib/stats';
import { EmptyState } from '../components/ui';
import { LineChart } from '../components/LineChart';
import { ChartIcon, TrophyIcon } from '../components/Icons';

type Metric = 'bestWeight' | 'est1RM' | 'volume';
const METRICS: { id: Metric; label: string; fmt: (v: number) => string }[] = [
  { id: 'bestWeight', label: 'Top weight', fmt: (v) => `${fmtNum(v, 1)} kg` },
  { id: 'est1RM', label: 'Est. 1RM', fmt: (v) => `${fmtNum(v, 1)} kg` },
  { id: 'volume', label: 'Volume', fmt: (v) => fmtVolume(v) },
];

export function Progress() {
  const { data } = useStore();
  const trained = useMemo(() => trainedExercises(data.workouts, data.exercises), [data]);
  const [exerciseId, setExerciseId] = useState<string>('');
  const [metric, setMetric] = useState<Metric>('bestWeight');
  const [showTable, setShowTable] = useState(false);

  if (!data.workouts.length || !trained.length) {
    return (
      <div className="screen-inner">
        <header className="page-head">
          <h1>Progress</h1>
        </header>
        <section className="card">
          <EmptyState icon={<ChartIcon size={36} />} title="Complete your first workout to start tracking your progress.">
            <p className="muted">Charts and personal records are built only from workouts you log.</p>
          </EmptyState>
        </section>
      </div>
    );
  }

  const selected = trained.find((e) => e.id === exerciseId) ?? trained[0];
  const series = exerciseSeries(data.workouts, selected.id);
  const m = METRICS.find((x) => x.id === metric)!;
  const points = series.map((p) => ({ x: p.date, y: p[metric] }));
  const first = points[0]?.y ?? 0;
  const latest = points[points.length - 1]?.y ?? 0;
  const change = latest - first;

  const sessions = [...data.workouts].sort((a, b) => a.startedAt - b.startedAt).slice(-20);
  const volumePoints = sessions.map((w) => ({ x: w.startedAt, y: workoutVolume(w) }));
  const prs = personalRecords(data.workouts, data.exercises);

  const now = Date.now();
  const last30 = data.workouts.filter((w) => now - w.startedAt < 30 * 864e5).length;
  const lastWorkout = [...data.workouts].sort(byNewest)[0];

  return (
    <div className="screen-inner">
      <header className="page-head">
        <h1>Progress</h1>
      </header>

      <div className="mini-stats card">
        <div>
          <strong>{last30}</strong>
          <span className="muted small">last 30 days</span>
        </div>
        <div>
          <strong>{prs.length}</strong>
          <span className="muted small">exercises</span>
        </div>
        <div>
          <strong>{fmtDate(lastWorkout.startedAt, { day: 'numeric', month: 'short' })}</strong>
          <span className="muted small">last workout</span>
        </div>
      </div>

      <div className="progress-grid">
        <section className="card">
          <label className="field">
            <span className="field-label">Exercise</span>
            <select className="select" value={selected.id} onChange={(e) => setExerciseId(e.target.value)}>
              {trained.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </select>
          </label>
          <div className="segmented" role="radiogroup" aria-label="Metric">
            {METRICS.map((x) => (
              <button key={x.id} role="radio" aria-checked={metric === x.id} className={metric === x.id ? 'is-active' : ''} onClick={() => setMetric(x.id)}>
                {x.label}
              </button>
            ))}
          </div>
          <div className="chart-summary">
            <div>
              <span className="muted small">{m.label}, latest</span>
              <strong className="big-num">{m.fmt(latest)}</strong>
            </div>
            {points.length > 1 && (
              <span className={`delta ${change > 0 ? 'up' : change < 0 ? 'down' : 'same'}`}>
                {change > 0 ? '+' : change < 0 ? '−' : ''}
                {m.fmt(Math.abs(change))} since {fmtDate(points[0].x, { day: 'numeric', month: 'short' })}
              </span>
            )}
          </div>
          <LineChart points={points} formatY={m.fmt} label={`${selected.name} ${m.label}`} />
          {points.length === 1 && <p className="muted small">One session so far. Log this exercise again to see a trend.</p>}
          <button className="link-btn" onClick={() => setShowTable((v) => !v)} aria-expanded={showTable}>
            {showTable ? 'Hide data table' : 'Show data table'}
          </button>
          {showTable && (
            <table className="table compact">
              <thead>
                <tr>
                  <th>Date</th>
                  <th className="num">Top weight</th>
                  <th className="num">Est. 1RM</th>
                  <th className="num">Volume</th>
                </tr>
              </thead>
              <tbody>
                {[...series].reverse().map((p) => (
                  <tr key={p.workoutId}>
                    <td>{fmtDate(p.date)}</td>
                    <td className="num">{fmtNum(p.bestWeight)} kg</td>
                    <td className="num">{fmtNum(p.est1RM, 1)} kg</td>
                    <td className="num">{fmtVolume(p.volume)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="card">
          <h2 className="card-title">Training volume per workout</h2>
          <p className="muted small">kg-reps, last {volumePoints.length} workout{volumePoints.length === 1 ? '' : 's'}</p>
          <LineChart points={volumePoints} formatY={fmtVolume} label="Training volume per workout" height={200} />
        </section>
      </div>

      <section className="card">
        <h2 className="card-title">
          <TrophyIcon size={20} /> Personal records
        </h2>
        <ul className="pr-list">
          {prs.map((pr) => (
            <li key={pr.exercise.id}>
              <span className="grow truncate">{pr.exercise.name}</span>
              <span className="pr-val">
                <strong>{fmtNum(pr.bestWeight)} kg</strong> × {pr.bestWeightReps}
              </span>
              <span className="muted small pr-date">{fmtDate(pr.date, { day: 'numeric', month: 'short', year: '2-digit' })}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
