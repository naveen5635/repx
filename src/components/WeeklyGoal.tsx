import { useState } from 'react';
import { Sheet } from './ui';

export const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function describeGoal(days: number[]): string {
  if (!days.length) return 'No weekly goal';
  return `${days.length}× a week · ${days.map((d) => DAY_SHORT[d]).join(', ')}`;
}

/** Seven toggle buttons, Monday first. */
export function TrainingDaysPicker({ value, onChange }: { value: number[]; onChange: (days: number[]) => void }) {
  return (
    <div className="day-picker" role="group" aria-label="Training days">
      {DAY_SHORT.map((label, i) => {
        const on = value.includes(i);
        return (
          <button
            key={i}
            type="button"
            className={`day-toggle${on ? ' is-on' : ''}`}
            aria-pressed={on}
            aria-label={DAY_NAMES[i]}
            onClick={() => onChange(on ? value.filter((d) => d !== i) : [...value, i].sort((a, b) => a - b))}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

/** Bottom sheet for choosing the weekly training days. */
export function WeeklyGoalSheet({ initial, onSave, onClose }: { initial: number[]; onSave: (days: number[]) => void; onClose: () => void }) {
  const [days, setDays] = useState(initial);
  return (
    <Sheet
      title="Weekly goal"
      onClose={onClose}
      footer={
        <div className="btn-row">
          {initial.length > 0 && (
            <button
              className="btn btn-ghost danger-text"
              onClick={() => {
                onSave([]);
                onClose();
              }}
            >
              Remove goal
            </button>
          )}
          <button
            className="btn btn-primary"
            disabled={!days.length}
            onClick={() => {
              onSave(days);
              onClose();
            }}
          >
            Save goal
          </button>
        </div>
      }
    >
      <p className="muted">Pick the days you plan to train. Your goal is that many training days each week.</p>
      <TrainingDaysPicker value={days} onChange={setDays} />
      <p className="goal-summary">
        {days.length ? (
          <>
            <strong>{days.length}</strong> training day{days.length === 1 ? '' : 's'} a week
          </>
        ) : (
          <span className="muted">Select at least one day.</span>
        )}
      </p>
      <p className="muted small">
        Training on a different day still counts toward the goal. A week keeps your streak going when you reach the goal.
      </p>
    </Sheet>
  );
}
