import { useMemo, useState } from 'react';
import type { Workout } from '../types';
import { dayKey, streaks } from '../lib/stats';
import { ChevronLeft, ChevronRight, FlameIcon } from './Icons';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** Month grid (Monday first) with training days highlighted, plus weekly streaks. */
export function TrainingCalendar({ workouts, onOpenWorkout }: { workouts: Workout[]; onOpenWorkout: (id: string) => void }) {
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const s = streaks(workouts);
  const byDay = useMemo(() => {
    const m = new Map<string, Workout[]>();
    for (const w of workouts) m.set(dayKey(w.startedAt), [...(m.get(dayKey(w.startedAt)) ?? []), w]);
    return m;
  }, [workouts]);

  const year = month.getFullYear();
  const mon = month.getMonth();
  const lead = (new Date(year, mon, 1).getDay() + 6) % 7;
  const days = new Date(year, mon + 1, 0).getDate();
  const today = dayKey(Date.now());
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const inMonth = [...byDay.keys()].filter((k) => k.startsWith(`${year}-${String(mon + 1).padStart(2, '0')}`)).length;
  const isCurrentMonth = year === new Date().getFullYear() && mon === new Date().getMonth();

  return (
    <section className="card calendar-card" aria-label="Training calendar">
      <div className="streak-row">
        <div className={`streak-main${s.current ? ' is-on' : ''}`}>
          <FlameIcon size={28} />
          <div>
            <strong>
              {s.current} week{s.current === 1 ? '' : 's'}
            </strong>
            <span className="muted small block">training streak</span>
          </div>
        </div>
        <div className="streak-side">
          <span>
            <strong>{s.thisWeek}</strong> <span className="muted small">this week</span>
          </span>
          <span>
            <strong>{s.longest}</strong> <span className="muted small">best streak</span>
          </span>
        </div>
      </div>
      {s.atRisk && <p className="streak-hint small">Train once this week to keep your {s.current}-week streak going.</p>}

      <div className="cal-head">
        <button className="icon-btn" aria-label="Previous month" onClick={() => setMonth(new Date(year, mon - 1, 1))}>
          <ChevronLeft size={20} />
        </button>
        <div className="cal-title">
          <strong>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</strong>
          <span className="muted small block">
            {inMonth} training day{inMonth === 1 ? '' : 's'}
          </span>
        </div>
        <button className="icon-btn" aria-label="Next month" disabled={isCurrentMonth} onClick={() => setMonth(new Date(year, mon + 1, 1))}>
          <ChevronRight size={20} />
        </button>
      </div>
      <div className="cal-grid" role="grid">
        {WEEKDAYS.map((d, i) => (
          <span key={i} className="cal-wd" aria-hidden="true">
            {d}
          </span>
        ))}
        {cells.map((d, i) => {
          if (!d) return <span key={`e${i}`} />;
          const key = `${year}-${String(mon + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          const ws = byDay.get(key);
          const label = new Date(year, mon, d).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
          return ws ? (
            <button
              key={key}
              className={`cal-day has-workout${key === today ? ' is-today' : ''}`}
              aria-label={`${label}: ${ws.map((w) => w.name).join(', ')}`}
              onClick={() => onOpenWorkout(ws[0].id)}
            >
              {d}
              {ws.length > 1 && <i className="cal-count">{ws.length}</i>}
            </button>
          ) : (
            <span key={key} className={`cal-day${key === today ? ' is-today' : ''}`} aria-label={label}>
              {d}
            </span>
          );
        })}
      </div>
    </section>
  );
}
