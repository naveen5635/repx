import { useMemo } from 'react';
import { useStore } from '../lib/store';
import { GROUPS, computeAchievements, progressText } from '../lib/achievements';
import { fmtDate } from '../lib/stats';
import { MedalBadge } from '../components/Achievements';

/** Trophy shelf: every achievement, earned ones in colour with the date. */
export function AchievementsScreen() {
  const { data } = useStore();
  const states = useMemo(() => computeAchievements(data), [data]);
  const unlocked = states.filter((a) => a.unlockedAt !== undefined).length;

  return (
    <div className="screen-inner">
      <header className="page-head">
        <h1>Achievements</h1>
      </header>
      <section className="card shelf-summary">
        <div className="shelf-count">
          <strong>{unlocked}</strong>
          <span className="muted"> of {states.length} unlocked</span>
        </div>
        <div className="goal-bar" role="progressbar" aria-label="Achievements unlocked" aria-valuemin={0} aria-valuemax={states.length} aria-valuenow={unlocked}>
          <span style={{ width: `${(unlocked / states.length) * 100}%` }} />
        </div>
        <p className="muted small">Badges unlock automatically from your workouts, records and measurements.</p>
      </section>

      {GROUPS.map((g) => {
        const list = states.filter((a) => a.def.group === g);
        return (
          <section key={g} aria-labelledby={`grp-${g}`}>
            <h2 className="section-title" id={`grp-${g}`}>
              {g} <span className="muted small">· {list.filter((a) => a.unlockedAt !== undefined).length}/{list.length}</span>
            </h2>
            <ul className="shelf">
              {list.map((a) => {
                const on = a.unlockedAt !== undefined;
                return (
                  <li key={a.def.id} className={`shelf-item${on ? ' is-on' : ''}`} data-achievement={a.def.id}>
                    <MedalBadge tier={a.def.tier} unlocked={on} />
                    <div className="shelf-text">
                      <strong>{a.def.title}</strong>
                      <span className="muted small block">{a.def.desc}</span>
                      {on ? (
                        <span className="shelf-date small">Unlocked {fmtDate(a.unlockedAt!)}</span>
                      ) : a.def.target > 1 ? (
                        <>
                          <div className="mini-bar" aria-hidden="true">
                            <span style={{ width: `${(a.value / a.def.target) * 100}%` }} />
                          </div>
                          <span className="muted small">{progressText(a)}</span>
                        </>
                      ) : (
                        <span className="muted small">Locked</span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
