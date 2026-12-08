import { useRef, useState } from 'react';
import type { AppData } from '../types';
import { useStore } from '../lib/store';
import { useInstall } from '../lib/install';
import { dateStamp, makeBackup, mergeData, parseBackup, saveFile } from '../lib/backup';
import { fmtDate } from '../lib/stats';
import { Sheet, Switch, useConfirm } from '../components/ui';
import { IosInstallGuide } from '../components/Chrome';
import { TrainingDaysPicker } from '../components/WeeklyGoal';
import { exportPdf } from './History';
import { CheckIcon, DownloadIcon, EditIcon, FileIcon, PhoneIcon, TrashIcon, UploadIcon } from '../components/Icons';

function storageUsedKb(): number | null {
  try {
    let bytes = 0;
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i)!;
      if (k.startsWith('gym-tracker:')) bytes += (k.length + (localStorage.getItem(k)?.length ?? 0)) * 2;
    }
    return Math.round(bytes / 1024);
  } catch {
    return null;
  }
}

export function SettingsScreen() {
  const { data, updateSettings, notify } = useStore();
  const s = data.settings;
  return (
    <div className="screen-inner narrow">
      <header className="page-head">
        <h1>Settings</h1>
      </header>

      <InstallSection />

      <section className="card settings-group">
        <h2 className="card-title">Workout</h2>
        <div className="row-setting">
          <label htmlFor="rest" className="row-text">
            <span>Default rest time</span>
            <span className="muted small">Starts after each completed set</span>
          </label>
          <select id="rest" className="select select-sm" value={s.restSeconds} onChange={(e) => updateSettings({ restSeconds: Number(e.target.value) })}>
            {[30, 45, 60, 75, 90, 120, 150, 180, 240, 300].map((v) => (
              <option key={v} value={v}>
                {Math.floor(v / 60)}:{String(v % 60).padStart(2, '0')}
              </option>
            ))}
          </select>
        </div>
        <div className="row-setting">
          <label htmlFor="step" className="row-text">
            <span>Weight increment</span>
            <span className="muted small">Used by the + / − buttons</span>
          </label>
          <select id="step" className="select select-sm" value={s.weightStep} onChange={(e) => updateSettings({ weightStep: Number(e.target.value) })}>
            {[0.5, 1, 1.25, 2, 2.5, 5, 10].map((v) => (
              <option key={v} value={v}>
                {v} kg
              </option>
            ))}
          </select>
        </div>
        <Switch label="Auto-start rest timer" checked={s.autoStartRest} onChange={(v) => updateSettings({ autoStartRest: v })} />
        <Switch label="Vibrate when rest ends" hint="Android devices" checked={s.vibrate} onChange={(v) => updateSettings({ vibrate: v })} />
        <Switch label="Sound when rest ends" checked={s.sound} onChange={(v) => updateSettings({ sound: v })} />
        <Switch label="Keep screen on during workouts" checked={s.keepAwake} onChange={(v) => updateSettings({ keepAwake: v })} />
      </section>

      <section className="card settings-group" aria-labelledby="goal-title">
        <h2 className="card-title" id="goal-title">
          Weekly goal
        </h2>
        <p className="muted small">
          {s.trainingDays.length
            ? `${s.trainingDays.length} training day${s.trainingDays.length === 1 ? '' : 's'} a week. Home shows your progress and streak.`
            : 'Choose the days you plan to train. Home will track your progress toward the goal.'}
        </p>
        <TrainingDaysPicker value={s.trainingDays} onChange={(days) => updateSettings({ trainingDays: days })} />
      </section>

      <ExerciseLibrary />

      <DataSection />

      <section className="card settings-group">
        <h2 className="card-title">About</h2>
        <p className="muted small">
          REPX v1.0 · All data is stored only on this device (LocalStorage) and never sent anywhere. Export a JSON backup
          regularly, and before clearing browser data or changing phones.
        </p>
        <button className="link-btn" onClick={() => notify(`Storage used: ${storageUsedKb() ?? '?'} KB`)}>
          Show storage usage
        </button>
      </section>
    </div>
  );
}

function InstallSection() {
  const { installed, canPrompt, needsIosGuide, promptInstall } = useInstall();
  const [guide, setGuide] = useState(false);
  return (
    <section className="card settings-group">
      <h2 className="card-title">
        <PhoneIcon size={20} /> App
      </h2>
      {installed ? (
        <p className="row-text">
          <span>
            <CheckIcon size={18} className="ok inline-icon" /> Installed. You are using the app version.
          </span>
        </p>
      ) : (
        <>
          <p className="muted small">Install REPX for a full-screen app with its own icon that works offline.</p>
          {canPrompt && (
            <button className="btn btn-primary btn-block" onClick={() => void promptInstall()}>
              <DownloadIcon size={20} /> Install App
            </button>
          )}
          {needsIosGuide && (
            <button className="btn btn-primary btn-block" onClick={() => setGuide(true)}>
              <PhoneIcon size={20} /> Add to Home Screen (iPhone)
            </button>
          )}
          {!canPrompt && !needsIosGuide && (
            <p className="muted small">
              To install, use your browser menu: <strong>Install app</strong> or <strong>Add to Home screen</strong>. On iPhone, open this site in
              Safari, tap Share, then Add to Home Screen.
            </p>
          )}
        </>
      )}
      {guide && <IosInstallGuide onClose={() => setGuide(false)} />}
    </section>
  );
}

function ExerciseLibrary() {
  const { data, renameExercise, deleteExercise, notify } = useStore();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<string | null>(null);
  const counts = new Map<string, number>();
  for (const w of data.workouts) for (const we of w.exercises) counts.set(we.exerciseId, (counts.get(we.exerciseId) ?? 0) + 1);
  const list = [...data.exercises].sort((a, b) => a.name.localeCompare(b.name));

  return (
    <section className="card settings-group">
      <h2 className="card-title">My exercises</h2>
      {!list.length ? (
        <p className="muted small">No exercises yet. Exercises you add during a workout appear here.</p>
      ) : (
        <ul className="lib-list">
          {list.map((e) => (
            <li key={e.id}>
              {editing === e.id ? (
                <input
                  className="text-input"
                  autoFocus
                  defaultValue={e.name}
                  maxLength={60}
                  enterKeyHint="done"
                  aria-label={`Rename ${e.name}`}
                  onBlur={(ev) => {
                    const name = ev.target.value.trim();
                    if (name && data.exercises.some((x) => x.id !== e.id && x.name.toLowerCase() === name.toLowerCase())) {
                      notify('An exercise with that name already exists.');
                    } else renameExercise(e.id, name);
                    setEditing(null);
                  }}
                  onKeyDown={(ev) => ev.key === 'Enter' && (ev.target as HTMLInputElement).blur()}
                />
              ) : (
                <>
                  <span className="grow truncate">{e.name}</span>
                  <span className="muted small">{counts.get(e.id) ? `${counts.get(e.id)} workouts` : 'unused'}</span>
                  <button className="icon-btn" aria-label={`Rename ${e.name}`} onClick={() => setEditing(e.id)}>
                    <EditIcon size={18} />
                  </button>
                  <button
                    className="icon-btn"
                    aria-label={`Delete ${e.name}`}
                    onClick={async () => {
                      if (counts.get(e.id)) {
                        notify('This exercise is part of your workout history, so it cannot be deleted. You can rename it.');
                        return;
                      }
                      const ok = await confirm({ title: `Delete ${e.name}?`, message: 'It has no logged sets.', confirmLabel: 'Delete', danger: true });
                      if (ok && !deleteExercise(e.id)) notify('This exercise is in your current workout.');
                    }}
                  >
                    <TrashIcon size={18} />
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function DataSection() {
  const { data, active, replaceAllData, eraseAllData, notify } = useStore();
  const confirm = useConfirm();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<AppData | null>(null);

  const exportJson = async () => {
    const blob = new Blob([JSON.stringify(makeBackup(data), null, 2)], { type: 'application/json' });
    await saveFile(blob, `repx-backup-${dateStamp()}.json`);
    notify('Backup exported.');
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const res = parseBackup(await file.text());
    if (fileRef.current) fileRef.current.value = '';
    if (!res.ok) return notify(res.error);
    setPending(res.data);
  };

  return (
    <section className="card settings-group">
      <h2 className="card-title">Data & backup</h2>
      <p className="muted small">
        {data.workouts.length} workouts · {data.exercises.length} exercises · {data.measurements.length} body measurement entries saved on this device.
      </p>
      <div className="btn-stack">
        <button className="btn btn-ghost btn-block" onClick={exportJson}>
          <DownloadIcon size={20} /> Export backup (JSON)
        </button>
        <button className="btn btn-ghost btn-block" onClick={() => fileRef.current?.click()}>
          <UploadIcon size={20} /> Restore from backup
        </button>
        <button className="btn btn-ghost btn-block" onClick={() => exportPdf('all', notify, data)}>
          <FileIcon size={20} /> Export workout history (PDF)
        </button>
        <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      </div>

      <button
        className="btn btn-ghost btn-block danger-text erase-btn"
        onClick={async () => {
          const ok = await confirm({
            title: 'Erase all data?',
            message: (
              <>
                This permanently deletes <strong>{data.workouts.length} workouts</strong>, {data.measurements.length} body measurement entries, your exercise list{active ? ', the workout in progress' : ''} and settings from this device.
                It cannot be undone. Export a backup first if you might need it.
              </>
            ),
            confirmLabel: 'Erase everything',
            danger: true,
          });
          if (ok) {
            eraseAllData();
            notify('All data erased.');
          }
        }}
      >
        <TrashIcon size={18} /> Erase all data
      </button>

      {pending && (
        <Sheet title="Restore backup" onClose={() => setPending(null)}>
          <p>
            This backup contains <strong>{pending.workouts.length} workouts</strong>, <strong>{pending.exercises.length} exercises</strong> and{' '}
            <strong>{pending.measurements.length} body measurement entries</strong>
            {pending.workouts.length
              ? ` (${fmtDate(Math.min(...pending.workouts.map((w) => w.startedAt)))} to ${fmtDate(Math.max(...pending.workouts.map((w) => w.startedAt)))})`
              : ''}
            .
          </p>
          <div className="btn-stack">
            <button
              className="btn btn-primary btn-block"
              onClick={() => {
                const res = mergeData(data, pending);
                replaceAllData(res.data);
                setPending(null);
                notify(`Added ${res.addedWorkouts} workouts, ${res.addedExercises} exercises and ${res.addedMeasurements} measurement entries.`);
              }}
            >
              Merge with my data
            </button>
            <p className="muted small">Keeps everything you have and adds workouts that are not already here.</p>
            <button
              className="btn btn-ghost btn-block danger-text"
              onClick={async () => {
                const ok = await confirm({
                  title: 'Replace all data?',
                  message: `Your current ${data.workouts.length} workouts and exercise list will be replaced by the backup. A safety copy of your current data is kept on this device.`,
                  confirmLabel: 'Replace',
                  danger: true,
                });
                if (!ok) return;
                replaceAllData({ ...pending, settings: pending.settings });
                setPending(null);
                notify('Backup restored.');
              }}
            >
              Replace my data
            </button>
          </div>
        </Sheet>
      )}
    </section>
  );
}
