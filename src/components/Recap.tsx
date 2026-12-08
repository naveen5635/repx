import { useMemo, useState } from 'react';
import { useStore } from '../lib/store';
import { monthKey, monthRecap, pendingRecap } from '../lib/recap';
import { recapFileName, renderRecapCard } from '../lib/shareCard';
import { fmtDuration, fmtNum, fmtVolume } from '../lib/stats';
import { ImageShareSheet } from './ShareCard';
import { MedalBadge } from './Achievements';
import { CalendarIcon, CloseIcon } from './Icons';

const SEEN_KEY = 'gym-tracker:v1:recap-seen';

function readSeen(): string | null {
  try {
    return localStorage.getItem(SEEN_KEY);
  } catch {
    return null;
  }
}
function markSeen(key: string) {
  try {
    localStorage.setItem(SEEN_KEY, key);
  } catch {
    /* not critical */
  }
}

/** Month summary with a shareable image. */
export function RecapSheet({ year, month, onClose }: { year: number; month: number; onClose: () => void }) {
  const { data } = useStore();
  const r = useMemo(() => monthRecap(data, year, month), [data, year, month]);
  return (
    <ImageShareSheet
      title={`${r.label} recap`}
      onClose={onClose}
      renderKey={monthKey(year, month)}
      render={() => renderRecapCard(r)}
      filename={recapFileName(r)}
      shareTitle={`My ${r.label} training`}
      alt={`Training recap for ${r.label}`}
    >
      <div className="recap-stats">
        <div>
          <strong>{r.workouts}</strong>
          <span className="muted small">{r.workouts === 1 ? 'workout' : 'workouts'}</span>
        </div>
        <div>
          <strong>{r.trainingDays}</strong>
          <span className="muted small">{r.trainingDays === 1 ? 'training day' : 'training days'}</span>
        </div>
        <div>
          <strong>{fmtVolume(r.volume)}</strong>
          <span className="muted small">kg volume</span>
        </div>
        <div>
          <strong>{r.prs}</strong>
          <span className="muted small">{r.prs === 1 ? 'PR' : 'PRs'}</span>
        </div>
      </div>
      <ul className="recap-list">
        {r.volumeChange !== null && (
          <li>
            <span className="muted">Volume vs last month</span>
            <strong className={r.volumeChange >= 0 ? 'up' : 'down'}>
              {r.volumeChange >= 0 ? '+' : ''}
              {r.volumeChange}%
            </strong>
          </li>
        )}
        {r.topExercise && (
          <li>
            <span className="muted">Most trained</span>
            <strong>
              {r.topExercise.name} · {r.topExercise.sets} set{r.topExercise.sets === 1 ? '' : 's'}
            </strong>
          </li>
        )}
        {r.heaviest && (
          <li>
            <span className="muted">Heaviest set</span>
            <strong>
              {r.heaviest.name} · {fmtNum(r.heaviest.weight)} kg × {r.heaviest.reps}
            </strong>
          </li>
        )}
        <li>
          <span className="muted">Time training</span>
          <strong>{fmtDuration(r.durationMs)}</strong>
        </li>
      </ul>
      {r.achievements.length > 0 && (
        <section className="earned" aria-label="Achievements unlocked this month">
          <h3 className="earned-title">Unlocked this month</h3>
          <ul className="earned-list">
            {r.achievements.map((a) => (
              <li key={a.def.id}>
                <MedalBadge tier={a.def.tier} unlocked size={40} />
                <span>
                  <strong>{a.def.title}</strong>
                  <span className="muted small block">{a.def.desc}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </ImageShareSheet>
  );
}

/** Home banner offering last month's recap during the first week of a new month. */
export function RecapReadyCard() {
  const { data } = useStore();
  const pending = pendingRecap(data);
  const [seen, setSeen] = useState(readSeen);
  const [open, setOpen] = useState(false);
  if (!pending) return null;
  const key = monthKey(pending.year, pending.month);
  const label = new Date(pending.year, pending.month, 1).toLocaleDateString(undefined, { month: 'long' });
  return (
    <>
      {seen !== key && (
        <div className="card recap-ready">
          <button
            className="recap-open"
            onClick={() => {
              setOpen(true);
              markSeen(key);
              setSeen(key);
            }}
          >
            <CalendarIcon size={24} />
            <span>
              <strong>Your {label} recap is ready</strong>
              <span className="muted small block">Workouts, volume, PRs and badges — ready to share</span>
            </span>
          </button>
          <button
            className="icon-btn"
            aria-label="Dismiss recap"
            onClick={() => {
              markSeen(key);
              setSeen(key);
            }}
          >
            <CloseIcon size={20} />
          </button>
        </div>
      )}
      {open && <RecapSheet year={pending.year} month={pending.month} onClose={() => setOpen(false)} />}
    </>
  );
}
