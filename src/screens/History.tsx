import { useState } from "react";
import type { Route } from "../types";
import { useStore } from "../lib/store";
import {
  byNewest,
  fmtDate,
  fmtDuration,
  fmtNum,
  fmtTime,
  fmtVolume,
  workoutSetCount,
  workoutVolume,
} from "../lib/stats";
import { EmptyState, Sheet, useConfirm } from "../components/ui";
import {
  ChevronRight,
  FileIcon,
  HistoryIcon,
  PlayIcon,
  PlusIcon,
  ShareIcon,
  TrashIcon,
  TrophyIcon,
} from "../components/Icons";
import { ShareCardSheet } from "../components/ShareCard";

export async function exportPdf(
  kind: "all" | string,
  notify: (m: string) => void,
  data: ReturnType<typeof useStore>["data"],
) {
  try {
    const pdf = await import("../lib/pdf");
    if (kind === "all") await pdf.exportHistoryPdf(data);
    else {
      const w = data.workouts.find((x) => x.id === kind);
      if (w) await pdf.exportWorkoutPdf(data, w);
    }
  } catch (e) {
    console.error(e);
    notify("Could not create the PDF. Please try again.");
  }
}

export function History({
  navigate,
  onOpenWorkout,
}: {
  navigate: (r: Route) => void;
  onOpenWorkout: (id: string) => void;
}) {
  const { data, notify, startWorkout, active } = useStore();
  const workouts = [...data.workouts].sort(byNewest);
  const names = new Map(data.exercises.map((e) => [e.id, e.name]));

  if (!workouts.length) {
    return (
      <div className="screen-inner">
        <header className="page-head">
          <h1>History</h1>
        </header>
        <section className="card">
          <EmptyState
            icon={<HistoryIcon size={36} />}
            title="No workouts recorded yet."
          >
            <p className="muted">
              Finished workouts are listed here with every set you logged.
            </p>
            <button
              className="btn btn-primary btn-block"
              onClick={() => {
                if (!active) startWorkout();
                navigate("workout");
              }}
            >
              <PlusIcon size={20} />{" "}
              {active ? "Resume workout" : "Start a workout"}
            </button>
          </EmptyState>
        </section>
      </div>
    );
  }

  const groups = new Map<string, typeof workouts>();
  for (const w of workouts) {
    const key = fmtDate(w.startedAt, { month: "long", year: "numeric" });
    groups.set(key, [...(groups.get(key) ?? []), w]);
  }

  return (
    <div className="screen-inner">
      <header className="page-head">
        <h1>History</h1>
        <button
          className="btn btn-ghost btn-sm"
          onClick={() => exportPdf("all", notify, data)}
        >
          <FileIcon size={18} /> Export PDF
        </button>
      </header>

      {/* Phone: cards grouped by month */}
      <div className="only-mobile">
        {[...groups].map(([month, ws]) => (
          <section key={month}>
            <h2 className="month">{month}</h2>
            <ul className="list">
              {ws.map((w) => (
                <li key={w.id}>
                  <button
                    className="card list-card"
                    onClick={() => onOpenWorkout(w.id)}
                  >
                    <div className="date-badge" aria-hidden="true">
                      <strong>{new Date(w.startedAt).getDate()}</strong>
                      <span>{fmtDate(w.startedAt, { weekday: "short" })}</span>
                    </div>
                    <div className="grow min0">
                      <strong className="truncate block">{w.name}</strong>
                      <span className="muted small truncate block">
                        {w.exercises
                          .map((we) => names.get(we.exerciseId))
                          .join(", ")}
                      </span>
                      <span className="muted small">
                        {workoutSetCount(w)} sets ·{" "}
                        {fmtVolume(workoutVolume(w))} kg-reps ·{" "}
                        {fmtDuration(w.finishedAt - w.startedAt)}
                      </span>
                    </div>
                    <ChevronRight size={18} className="muted" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {/* Desktop: full table */}
      <div className="only-desktop card table-card">
        <table className="table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Workout</th>
              <th>Exercises</th>
              <th className="num">Sets</th>
              <th className="num">Volume (kg-reps)</th>
              <th className="num">Duration</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {workouts.map((w) => (
              <tr
                key={w.id}
                onClick={() => onOpenWorkout(w.id)}
                className="clickable"
              >
                <td>
                  {fmtDate(w.startedAt, {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  })}
                  <div className="muted small">{fmtTime(w.startedAt)}</div>
                </td>
                <td>
                  <strong>{w.name}</strong>
                </td>
                <td className="muted">
                  {w.exercises.map((we) => names.get(we.exerciseId)).join(", ")}
                </td>
                <td className="num">{workoutSetCount(w)}</td>
                <td className="num">{fmtVolume(workoutVolume(w))}</td>
                <td className="num">
                  {fmtDuration(w.finishedAt - w.startedAt)}
                </td>
                <td className="num">
                  <button
                    className="link-btn"
                    onClick={() => onOpenWorkout(w.id)}
                  >
                    View
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function WorkoutDetail({
  id,
  onClose,
}: {
  id: string;
  onClose: () => void;
}) {
  const { data, deleteWorkout, notify, saveTemplate } = useStore();
  const confirm = useConfirm();
  const [savedTpl, setSavedTpl] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sharing, setSharing] = useState(false);
  const w = data.workouts.find((x) => x.id === id);
  if (!w) return null;
  const names = new Map(data.exercises.map((e) => [e.id, e.name]));

  return (
    <Sheet
      title={w.name}
      onClose={onClose}
      footer={
        <div className="btn-row">
          <button
            className="btn btn-ghost danger-text"
            onClick={async () => {
              const ok = await confirm({
                title: "Delete this workout?",
                message: `“${w.name}” from ${fmtDate(w.startedAt)} and its ${workoutSetCount(w)} sets will be permanently deleted. Export a backup first if you might need it.`,
                confirmLabel: "Delete workout",
                danger: true,
              });
              if (ok) {
                deleteWorkout(w.id);
                notify("Workout deleted.");
                onClose();
              }
            }}
          >
            <TrashIcon size={18} /> Delete
          </button>
          <button
            className="btn btn-primary"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              await exportPdf(w.id, notify, data);
              setBusy(false);
            }}
          >
            <FileIcon size={18} /> {busy ? "Creating…" : "Export PDF"}
          </button>
        </div>
      }
    >
      <p className="muted small detail-meta">
        {fmtDate(w.startedAt, {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        })}{" "}
        · {fmtTime(w.startedAt)} · {fmtDuration(w.finishedAt - w.startedAt)}
      </p>
      <div className="mini-stats">
        <div>
          <strong>{w.exercises.length}</strong>
          <span className="muted small">exercises</span>
        </div>
        <div>
          <strong>{workoutSetCount(w)}</strong>
          <span className="muted small">sets</span>
        </div>
        <div>
          <strong>{fmtVolume(workoutVolume(w))}</strong>
          <span className="muted small">kg-reps</span>
        </div>
      </div>
      <div className="detail-actions">
        <button
          className="btn btn-ghost share-btn"
          onClick={() => setSharing(true)}
        >
          <ShareIcon size={18} /> Share
        </button>
        <button
          className="btn btn-ghost tpl-save"
          disabled={savedTpl}
          onClick={() => {
            saveTemplate({
              name: w.name,
              exercises: w.exercises.map((we) => ({
                exerciseId: we.exerciseId,
                sets: Math.max(1, we.sets.length),
              })),
            });
            setSavedTpl(true);
            notify(`Saved “${w.name}” as a template.`);
          }}
        >
          <PlayIcon size={18} />{" "}
          {savedTpl ? "Saved as template" : "Save as template"}
        </button>
      </div>
      {sharing && (
        <ShareCardSheet workout={w} onClose={() => setSharing(false)} />
      )}
      {w.exercises.map((we) => (
        <section key={we.id} className="detail-ex">
          <h3>{names.get(we.exerciseId) ?? "Exercise"}</h3>
          <ol className="set-list compact">
            {we.sets.map((s, i) => (
              <li key={s.id} className="set-row">
                <span className="set-num">{i + 1}</span>
                <span className="set-main">
                  <strong>{fmtNum(s.weight)}</strong> kg ×{" "}
                  <strong>{s.reps}</strong>
                  {s.pr && (
                    <span className="pr-badge">
                      <TrophyIcon size={13} /> PR
                    </span>
                  )}
                </span>
                <span className="muted small">
                  {fmtVolume(s.weight * s.reps)} kg-reps
                </span>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </Sheet>
  );
}
