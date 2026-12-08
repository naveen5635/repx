import type { Route } from '../types';
import type { AchievementState, Tier } from '../lib/achievements';
import { ChevronRight } from './Icons';

const TIER = {
  bronze: { fill: '#e0a06a', ring: '#a8683a', ribbon: '#c7793f' },
  silver: { fill: '#d9dee5', ring: '#8d96a3', ribbon: '#7aa2d6' },
  gold: { fill: '#ffc94d', ring: '#c9921a', ribbon: '#b4f03c' },
} as const;

/** Round medal with a ribbon, coloured by tier. Greyed out (with a lock) while locked. */
export function MedalBadge({ tier, unlocked, size = 56 }: { tier: Tier; unlocked: boolean; size?: number }) {
  const c = TIER[tier];
  return (
    <svg className={`medal${unlocked ? ' is-on' : ''}`} width={size} height={size} viewBox="0 0 56 56" aria-hidden="true">
      <path d="M17 2h9l5 16h-9z" fill={unlocked ? c.ribbon : '#4a515c'} />
      <path d="M39 2h-9l-5 16h9z" fill={unlocked ? c.ribbon : '#555d69'} opacity={0.85} />
      <circle cx="28" cy="34" r="19" fill={unlocked ? c.ring : '#3a4049'} />
      <circle cx="28" cy="34" r="15" fill={unlocked ? c.fill : '#30353d'} />
      {unlocked ? (
        <path d="M28 25.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" fill={c.ring} />
      ) : (
        <g fill="none" stroke="#7b8490" strokeWidth="2.2" strokeLinecap="round">
          <rect x="22" y="32" width="12" height="9" rx="2" />
          <path d="M24.5 32v-3a3.5 3.5 0 0 1 7 0v3" />
        </g>
      )}
    </svg>
  );
}

/** Home card: count plus the latest few medals. */
export function TrophyShelfCard({ states, navigate }: { states: AchievementState[]; navigate: (r: Route) => void }) {
  const unlocked = states.filter((a) => a.unlockedAt !== undefined).sort((a, b) => b.unlockedAt! - a.unlockedAt!);
  const next = states
    .filter((a) => a.unlockedAt === undefined && a.def.target > 1)
    .sort((a, b) => b.value / b.def.target - a.value / a.def.target)[0];
  return (
    <button className="card trophy-card" onClick={() => navigate('achievements')} aria-label={`Achievements: ${unlocked.length} of ${states.length} unlocked`}>
      <div className="trophy-head">
        <div>
          <strong>Achievements</strong>
          <span className="muted small block">
            {unlocked.length} of {states.length} unlocked
          </span>
        </div>
        <ChevronRight size={20} />
      </div>
      <div className="trophy-row" aria-hidden="true">
        {unlocked.slice(0, 5).map((a) => (
          <MedalBadge key={a.def.id} tier={a.def.tier} unlocked size={44} />
        ))}
        {unlocked.length === 0 && <MedalBadge tier="bronze" unlocked={false} size={44} />}
        <span className="trophy-latest small">
          {unlocked[0] ? (
            <>
              Latest: <strong>{unlocked[0].def.title}</strong>
            </>
          ) : next ? (
            <>Next: {next.def.title}</>
          ) : (
            'Finish a workout to earn your first badge'
          )}
        </span>
      </div>
    </button>
  );
}
