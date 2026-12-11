import { useState } from 'react';
import type { Supplement } from '../types';
import { useStore } from '../lib/store';
import { adherence, dayChecklist, describeSupplement, dosesDue, logsFor, parseDay, shiftDay, sortSupplements, supplementStreak } from '../lib/supplements';
import { dayKey } from '../lib/stats';
import { EmptyState } from '../components/ui';
import { DoseRow, SupplementEditor } from '../components/Supplements';
import { ChevronLeft, ChevronRight, FlameIcon, PillIcon, PlusIcon } from '../components/Icons';

function dayLabel(date: string, today: string): string {
  if (date === today) return 'Today';
  if (date === shiftDay(today, -1)) return 'Yesterday';
  return parseDay(date).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' });
}

export function SupplementsScreen() {
  const { data } = useStore();
  const today = dayKey(Date.now());
  const [date, setDate] = useState(today);
  const [editing, setEditing] = useState<Supplement | 'new' | null>(null);
  const items = dayChecklist(data, date);
  const due = items.reduce((n, i) => n + i.due, 0);
  const taken = items.reduce((n, i) => n + Math.min(i.taken, i.due), 0);
  const streak = supplementStreak(data, today);
  const week = Array.from({ length: 7 }, (_, i) => shiftDay(today, i - 6));

  return (
    <div className="screen-inner narrow">
      <header className="page-head">
        <h1>Supplements</h1>
      </header>

      {data.supplements.length === 0 ? (
        <div className="card">
          <EmptyState icon={<PillIcon size={32} />} title="No supplements yet.">
            <p className="muted">Add what you take, like creatine, protein or vitamins, then tick each dose off every day.</p>
            <button className="btn btn-primary btn-lg" onClick={() => setEditing('new')}>
              <PlusIcon size={20} /> Add supplement
            </button>
          </EmptyState>
        </div>
      ) : (
        <>
          <section className="card supp-day" aria-label="Daily checklist">
            <div className="supp-day-nav">
              <button className="icon-btn" aria-label="Previous day" onClick={() => setDate(shiftDay(date, -1))}>
                <ChevronLeft size={22} />
              </button>
              <div className="supp-day-title">
                <strong>{dayLabel(date, today)}</strong>
                <span className="muted small block">{due ? `${taken} of ${due} doses taken` : 'Nothing due'}</span>
              </div>
              <button className="icon-btn" aria-label="Next day" disabled={date >= today} onClick={() => setDate(shiftDay(date, 1))}>
                <ChevronRight size={22} />
              </button>
            </div>
            {due > 0 && (
              <div className="goal-bar" role="progressbar" aria-label="Doses taken" aria-valuemin={0} aria-valuemax={due} aria-valuenow={taken}>
                <span style={{ width: `${(taken / due) * 100}%` }} />
              </div>
            )}
            {items.length ? (
              <ul className="dose-list">
                {items.map((i) => (
                  <DoseRow key={i.s.id} item={i} date={date} />
                ))}
              </ul>
            ) : (
              <p className="muted small supp-none">Nothing is due on this day (rest day or paused supplements).</p>
            )}
            {date !== today && (
              <button className="link-btn supp-back" onClick={() => setDate(today)}>
                Back to today
              </button>
            )}
          </section>

          {streak > 1 && (
            <p className="supp-streak">
              <FlameIcon size={20} /> {streak}-day streak of taking everything
            </p>
          )}

          <section aria-labelledby="my-supps">
            <div className="section-head">
              <h2 className="section-title" id="my-supps">
                My supplements
              </h2>
            </div>
            <ul className="supp-list">
              {sortSupplements(data.supplements).map((s) => {
                const pct = adherence(data, s, 30, today);
                return (
                  <li key={s.id}>
                    <button className={`card supp-card${s.paused ? ' is-paused' : ''}`} onClick={() => setEditing(s)} aria-label={`Edit ${s.name}`}>
                      <div className="supp-card-main">
                        <strong>
                          {s.name} {s.paused && <span className="pill">Paused</span>}
                        </strong>
                        <span className="muted small block">{describeSupplement(s) || 'No dose set'}</span>
                        <ol className="supp-week" aria-label="Last 7 days">
                          {week.map((d) => {
                            const n = dosesDue(s, d, data);
                            const t = logsFor(data.supplementLogs, s.id, d).length;
                            const state = !n ? (t ? 'is-done' : 'is-off') : t >= n ? 'is-done' : t > 0 ? 'is-part' : d === today ? 'is-open' : 'is-missed';
                            return (
                              <li key={d} className={state} title={`${parseDay(d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' })}: ${t}/${n || 0}`}>
                                {parseDay(d).toLocaleDateString(undefined, { weekday: 'narrow' })}
                              </li>
                            );
                          })}
                        </ol>
                      </div>
                      <div className="supp-card-side">
                        <strong>{pct === null ? '—' : `${pct}%`}</strong>
                        <span className="muted small">30 days</span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
            <button className="btn btn-ghost btn-block" onClick={() => setEditing('new')}>
              <PlusIcon size={20} /> Add supplement
            </button>
            <p className="muted small supp-disclaimer">Doses in the quick picks are common label amounts, not advice. Follow your product label or your doctor.</p>
          </section>
        </>
      )}

      {editing && <SupplementEditor supplement={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
