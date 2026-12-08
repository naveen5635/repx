import { useMemo, useState } from "react";
import type { Workout } from "../types";
import { dayKey, streaks, weekStart } from "../lib/stats";
import { useStore } from "../lib/store";
import { ChevronLeft, ChevronRight, FlameIcon } from "./Icons";
import { DAY_NAMES, WeeklyGoalSheet, describeGoal } from "./WeeklyGoal";

const WEEKDAYS = ["M", "T", "W", "T", "F", "S", "S"];

/** Month grid (Monday first) with training days highlighted, plus weekly streaks. */
export function TrainingCalendar({
  workouts,
  onOpenWorkout,
}: {
  workouts: Workout[];
  onOpenWorkout: (id: string) => void;
}) {
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const { data, updateSettings } = useStore();
  const goalDays = data.settings.trainingDays;
  const hasGoal = goalDays.length > 0;
  const [editGoal, setEditGoal] = useState(false);
  const s = streaks(workouts, Date.now(), hasGoal ? goalDays.length : 1);
  const byDay = useMemo(() => {
    const m = new Map<string, Workout[]>();
    for (const w of workouts)
      m.set(dayKey(w.startedAt), [...(m.get(dayKey(w.startedAt)) ?? []), w]);
    return m;
  }, [workouts]);

  const year = month.getFullYear();
  const mon = month.getMonth();
  const lead = (new Date(year, mon, 1).getDay() + 6) % 7;
  const days = new Date(year, mon + 1, 0).getDate();
  const today = dayKey(Date.now());
  const cells: (number | null)[] = [
    ...Array(lead).fill(null),
    ...Array.from({ length: days }, (_, i) => i + 1),
  ];
  const inMonth = [...byDay.keys()].filter((k) =>
    k.startsWith(`${year}-${String(mon + 1).padStart(2, "0")}`),
  ).length;
  const monday = weekStart(Date.now());
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(d.getDate() + i);
    const key = dayKey(d.getTime());
    const done = byDay.has(key);
    const planned = goalDays.includes(i);
    const past = key < today;
    const state = done
      ? "is-done"
      : planned
        ? past
          ? "is-missed"
          : "is-planned"
        : "";
    const status = done
      ? "trained"
      : planned
        ? past
          ? "missed"
          : "planned"
        : "rest day";
    return { i, key, state, status, isToday: key === today, date: d.getDate() };
  });
  const todayIdx = (new Date().getDay() + 6) % 7;
  const left = Math.max(0, s.goal - s.thisWeek);
  const hint = !hasGoal
    ? null
    : left === 0
      ? "Goal reached this week. Nice work!"
      : !byDay.has(today) && goalDays.includes(todayIdx)
        ? `Today is a training day · ${left} more to reach your goal.`
        : `${left} more training day${left === 1 ? "" : "s"} to reach your goal this week.`;
  const isCurrentMonth =
    year === new Date().getFullYear() && mon === new Date().getMonth();

  return (
    <section className="card calendar-card" aria-label="Training calendar">
      <div className="streak-row">
        <div className={`streak-main${s.current ? " is-on" : ""}`}>
          <FlameIcon size={28} />
          <div>
            <strong>
              {s.current} week{s.current === 1 ? "" : "s"}
            </strong>
            <span className="muted small block">
              {hasGoal ? "goal streak" : "training streak"}
            </span>
          </div>
        </div>
        <div className="streak-side">
          <span>
            <strong>{hasGoal ? `${s.thisWeek}/${s.goal}` : s.thisWeek}</strong>{" "}
            <span className="muted small">this week</span>
          </span>
          <span>
            <strong>{s.longest}</strong>{" "}
            <span className="muted small">best streak</span>
          </span>
        </div>
      </div>
      {hasGoal ? (
        <div className="goal-box">
          <div
            className="goal-bar"
            role="progressbar"
            aria-label="Weekly goal progress"
            aria-valuemin={0}
            aria-valuemax={s.goal}
            aria-valuenow={Math.min(s.thisWeek, s.goal)}
          >
            <span
              style={{
                width: `${Math.min(100, (s.thisWeek / s.goal) * 100)}%`,
              }}
            />
          </div>
          <ol className="week-strip" aria-label="This week">
            {week.map((d) => (
              <li
                key={d.key}
                className={`week-day ${d.state}${d.isToday ? " is-today" : ""}`}
                aria-label={`${DAY_NAMES[d.i]} ${d.date}: ${d.status}`}
              >
                <span aria-hidden="true">{DAY_NAMES[d.i][0]}</span>
                <b aria-hidden="true">{d.date}</b>
              </li>
            ))}
          </ol>
          <p className={`streak-hint small${left === 0 ? " is-met" : ""}`}>
            {hint}
          </p>
          <button
            className="link-btn goal-edit"
            onClick={() => setEditGoal(true)}
          >
            Edit goal · {describeGoal(goalDays)}
          </button>
        </div>
      ) : (
        <>
          {s.atRisk && (
            <p className="streak-hint small">
              Train once this week to keep your {s.current}-week streak going.
            </p>
          )}
          <button
            className="btn btn-ghost btn-block goal-set"
            onClick={() => setEditGoal(true)}
          >
            Set a weekly goal
          </button>
        </>
      )}
      {editGoal && (
        <WeeklyGoalSheet
          initial={goalDays}
          onClose={() => setEditGoal(false)}
          onSave={(days) => updateSettings({ trainingDays: days })}
        />
      )}

      <div className="cal-head">
        <button
          className="icon-btn"
          aria-label="Previous month"
          onClick={() => setMonth(new Date(year, mon - 1, 1))}
        >
          <ChevronLeft size={20} />
        </button>
        <div className="cal-title">
          <strong>
            {month.toLocaleDateString(undefined, {
              month: "long",
              year: "numeric",
            })}
          </strong>
          <span className="muted small block">
            {inMonth} training day{inMonth === 1 ? "" : "s"}
          </span>
        </div>
        <button
          className="icon-btn"
          aria-label="Next month"
          disabled={isCurrentMonth}
          onClick={() => setMonth(new Date(year, mon + 1, 1))}
        >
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
          const key = `${year}-${String(mon + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
          const ws = byDay.get(key);
          const label = new Date(year, mon, d).toLocaleDateString(undefined, {
            weekday: "long",
            day: "numeric",
            month: "long",
          });
          return ws ? (
            <button
              key={key}
              className={`cal-day has-workout${key === today ? " is-today" : ""}`}
              aria-label={`${label}: ${ws.map((w) => w.name).join(", ")}`}
              onClick={() => onOpenWorkout(ws[0].id)}
            >
              {d}
              {ws.length > 1 && <i className="cal-count">{ws.length}</i>}
            </button>
          ) : (
            <span
              key={key}
              className={`cal-day${key === today ? " is-today" : ""}${key >= today && goalDays.includes(i % 7) ? " is-planned" : ""}`}
              aria-label={
                key >= today && goalDays.includes(i % 7)
                  ? `${label}: planned`
                  : label
              }
            >
              {d}
            </span>
          );
        })}
      </div>
    </section>
  );
}
