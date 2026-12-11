import { useMemo } from 'react';
import type { Route } from '../types';
import { useStore } from '../lib/store';
import { byNewest, fmtDate, fmtDuration, fmtVolume, totals, workoutSetCount, workoutVolume } from '../lib/stats';
import { StatTile } from '../components/ui';
import { InstallCard } from '../components/Chrome';
import { LineChart } from '../components/LineChart';
import { TrainingCalendar } from '../components/TrainingCalendar';
import { TrophyShelfCard } from '../components/Achievements';
import { RecapReadyCard } from '../components/Recap';
import { SupplementsTodayCard } from '../components/Supplements';
import { computeAchievements } from '../lib/achievements';
import { BookIcon, ChevronRight, DumbbellIcon, PlayIcon, PlusIcon, RulerIcon, PillIcon } from '../components/Icons';

export function Home({ navigate, onOpenWorkout }: { navigate: (r: Route) => void; onOpenWorkout: (id: string) => void }) {
  const { data, active, startWorkout, startFromTemplate } = useStore();
  const quickTemplates = [...data.templates].sort((a, b) => (b.lastUsedAt ?? b.createdAt) - (a.lastUsedAt ?? a.createdAt)).slice(0, 4);
  const t = totals(data.workouts);
  const achievements = useMemo(() => computeAchievements(data), [data]);
  const recent = [...data.workouts].sort(byNewest).slice(0, 4);
  const isEmpty = data.workouts.length === 0;
  const volumePoints = [...data.workouts]
    .sort((a, b) => a.startedAt - b.startedAt)
    .slice(-12)
    .map((w) => ({ x: w.startedAt, y: workoutVolume(w) }));

  const start = () => {
    startWorkout();
    navigate('workout');
  };

  return (
    <div className="screen-inner">
      <header className="page-head">
        <h1>{isEmpty ? 'Welcome' : 'Dashboard'}</h1>
      </header>

      {active && (
        <button className="card resume-card" onClick={() => navigate('workout')}>
          <span className="live-dot inline" />
          <div className="grow">
            <strong>{active.name}</strong>
            <span className="muted small">
              In progress · {active.exercises.reduce((n, e) => n + e.sets.length, 0)} sets logged
            </span>
          </div>
          <span className="resume-cta">
            Resume <ChevronRight size={18} />
          </span>
        </button>
      )}

      {isEmpty && !active && (
        <section className="card hero">
          <div className="hero-icon">
            <DumbbellIcon size={40} />
          </div>
          <h2>Ready to get stronger?</h2>
          <p className="muted">Start your first workout and your progress will appear here.</p>
          <button className="btn btn-primary btn-lg btn-block" onClick={start}>
            <PlusIcon size={22} /> Start Your First Workout
          </button>
        </section>
      )}

      <section className="stats-grid" aria-label="Totals">
        <StatTile label="Total Workouts" value={String(t.workouts)} />
        <StatTile label="Total Exercises" value={String(t.exercises)} />
        <StatTile label="Total Sets" value={String(t.sets)} />
        <StatTile label="Total Training Volume" value={fmtVolume(t.volume)} unit="kg-reps" />
      </section>

      <section className="quick-grid" aria-label="Shortcuts">
        <button className="card quick" onClick={() => navigate('body')}>
          <RulerIcon size={22} />
          <span>
            <strong>Body measurements</strong>
            <span className="muted small block">
              {data.measurements.length ? `Last logged ${fmtDate(Math.max(...data.measurements.map((m) => new Date(m.date + 'T00:00').getTime())), { day: 'numeric', month: 'short' })}` : 'Weight, chest, arms, waist…'}
            </span>
          </span>
        </button>
        <button className="card quick" onClick={() => navigate('library')}>
          <BookIcon size={22} />
          <span>
            <strong>Exercise library</strong>
            <span className="muted small block">How-to animations</span>
          </span>
        </button>
        {data.supplements.length === 0 && (
          <button className="card quick" onClick={() => navigate('supplements')}>
            <PillIcon size={22} />
            <span>
              <strong>Supplements</strong>
              <span className="muted small block">Track daily intake</span>
            </span>
          </button>
        )}
      </section>

      <RecapReadyCard />

      <SupplementsTodayCard navigate={navigate} />

      <InstallCard />

      {!isEmpty && !active && (
        <button className="btn btn-primary btn-lg btn-block" onClick={start}>
          <PlusIcon size={22} /> Start Workout
        </button>
      )}

      {!active && quickTemplates.length > 0 && (
        <section aria-label="Start from a template">
          <h2 className="section-title">Quick start</h2>
          <div className="quick-templates">
            {quickTemplates.map((t) => (
              <button
                key={t.id}
                className="card quick-tpl"
                onClick={() => {
                  if (startFromTemplate(t.id)) navigate('workout');
                }}
              >
                <PlayIcon size={18} />
                <span className="grow min0">
                  <strong className="block truncate">{t.name}</strong>
                  <span className="muted small">
                    {t.exercises.length} exercises · {t.exercises.reduce((n, e) => n + e.sets, 0)} sets
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {!isEmpty && <TrainingCalendar workouts={data.workouts} onOpenWorkout={onOpenWorkout} />}
      {!isEmpty && <TrophyShelfCard states={achievements} navigate={navigate} />}

      {!isEmpty && (
        <div className="home-grid">
          <section>
            <div className="section-head">
              <h2>Recent workouts</h2>
              <button className="link-btn" onClick={() => navigate('history')}>
                See all
              </button>
            </div>
            <ul className="list">
              {recent.map((w) => (
                <li key={w.id}>
                  <button className="card list-card" onClick={() => onOpenWorkout(w.id)}>
                    <div className="grow">
                      <strong>{w.name}</strong>
                      <span className="muted small">
                        {fmtDate(w.startedAt, { weekday: 'short', day: 'numeric', month: 'short' })} · {fmtDuration(w.finishedAt - w.startedAt)} ·{' '}
                        {w.exercises.length} exercises
                      </span>
                    </div>
                    <div className="list-metric">
                      <strong>{workoutSetCount(w)}</strong>
                      <span className="muted small">sets</span>
                    </div>
                    <div className="list-metric hide-xs">
                      <strong>{fmtVolume(workoutVolume(w))}</strong>
                      <span className="muted small">kg-reps</span>
                    </div>
                    <ChevronRight size={18} className="muted" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
          <section className="card">
            <div className="section-head">
              <h2>Training volume</h2>
              <button className="link-btn" onClick={() => navigate('progress')}>
                Progress
              </button>
            </div>
            <p className="muted small">kg-reps per workout, last {volumePoints.length}</p>
            <LineChart points={volumePoints} formatY={fmtVolume} label="Training volume per workout" height={190} />
          </section>
        </div>
      )}
    </div>
  );
}
