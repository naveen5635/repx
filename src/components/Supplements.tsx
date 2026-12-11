import { useState } from 'react';
import type { Route, Supplement, SupplementTiming, SupplementUnit } from '../types';
import { useStore } from '../lib/store';
import { PRESETS, TIMINGS, UNITS, dayChecklist, describeSupplement, type DayItem } from '../lib/supplements';
import { dayKey, fmtNum, parseNum } from '../lib/stats';
import { Sheet, Switch, useConfirm } from './ui';
import { CheckIcon, ChevronRight, MinusIcon, PlusIcon, TrashIcon } from './Icons';

/* ------------------------------------------------------------ Checklist row */

/** One supplement on a day: tap the big button to log the next dose; tap again when complete to undo. */
export function DoseRow({ item, date }: { item: DayItem; date: string }) {
  const { logDose, undoDose } = useStore();
  const { s, due, taken } = item;
  const done = due > 0 && taken >= due;
  const multi = s.timesPerDay > 1;
  const label = done ? `Undo ${s.name}` : `Mark ${s.name} taken${multi ? ` (dose ${taken + 1} of ${due})` : ''}`;
  return (
    <li className={`dose-row${done ? ' is-done' : ''}`} data-supplement={s.name}>
      <div className="dose-text">
        <strong>{s.name}</strong>
        <span className="muted small block">{describeSupplement(s) || 'No dose set'}</span>
      </div>
      {multi && (
        <span className="dose-count" aria-label={`${taken} of ${due} doses taken`}>
          {taken}/{due}
        </span>
      )}
      {multi && taken > 0 && !done && (
        <button className="icon-btn dose-undo" aria-label={`Undo one ${s.name} dose`} onClick={() => undoDose(s.id, date)}>
          <MinusIcon size={20} />
        </button>
      )}
      <button
        className={`dose-btn${done ? ' is-done' : ''}`}
        aria-label={label}
        aria-pressed={done}
        onClick={() => {
          if (done) undoDose(s.id, date);
          else {
            logDose(s.id, date);
            navigator.vibrate?.(10);
          }
        }}
      >
        {done ? <CheckIcon size={24} /> : multi && taken > 0 ? <PlusIcon size={22} /> : <CheckIcon size={24} />}
      </button>
    </li>
  );
}

/* ------------------------------------------------------------ Home card */

export function SupplementsTodayCard({ navigate }: { navigate: (r: Route) => void }) {
  const { data } = useStore();
  const today = dayKey(Date.now());
  const items = dayChecklist(data, today);
  if (!data.supplements.length) return null;
  const due = items.reduce((n, i) => n + i.due, 0);
  const taken = items.reduce((n, i) => n + Math.min(i.taken, i.due), 0);
  return (
    <section className="card supp-today" aria-labelledby="supp-today-title">
      <div className="supp-today-head">
        <div>
          <h2 className="card-title" id="supp-today-title">
            Supplements today
          </h2>
          <span className="muted small">{due ? `${taken} of ${due} doses taken` : 'Nothing due today'}</span>
        </div>
        <button className="link-btn supp-all" onClick={() => navigate('supplements')}>
          All <ChevronRight size={18} />
        </button>
      </div>
      {due > 0 && (
        <div className="goal-bar" aria-hidden="true">
          <span style={{ width: `${(taken / due) * 100}%` }} />
        </div>
      )}
      {items.length > 0 && (
        <ul className="dose-list">
          {items.map((i) => (
            <DoseRow key={i.s.id} item={i} date={today} />
          ))}
        </ul>
      )}
    </section>
  );
}

/* ------------------------------------------------------------ Editor */

interface Draft {
  name: string;
  dose: string;
  unit: SupplementUnit;
  timesPerDay: number;
  timing?: SupplementTiming;
  trainingDaysOnly: boolean;
  paused: boolean;
}

const toDraft = (s?: Partial<Supplement>): Draft => ({
  name: s?.name ?? '',
  dose: s?.dose !== undefined ? fmtNum(s.dose) : '',
  unit: s?.unit ?? 'g',
  timesPerDay: s?.timesPerDay ?? 1,
  timing: s?.timing,
  trainingDaysOnly: !!s?.trainingDaysOnly,
  paused: !!s?.paused,
});

export function SupplementEditor({ supplement, onClose }: { supplement?: Supplement; onClose: () => void }) {
  const { data, saveSupplement, deleteSupplement, notify } = useStore();
  const confirm = useConfirm();
  const [d, setD] = useState<Draft>(() => toDraft(supplement));
  const [error, setError] = useState('');
  const set = (patch: Partial<Draft>) => {
    setD((x) => ({ ...x, ...patch }));
    setError('');
  };
  const existingNames = new Set(data.supplements.filter((s) => s.id !== supplement?.id).map((s) => s.name.trim().toLowerCase()));
  const presets = PRESETS.filter((p) => !existingNames.has(p.name.toLowerCase()));

  const save = () => {
    const name = d.name.trim();
    if (!name) return setError('Enter a name.');
    if (existingNames.has(name.toLowerCase())) return setError(`You already track “${name}”.`);
    const dose = d.dose.trim() ? parseNum(d.dose) : undefined;
    if (dose !== undefined && !(dose > 0)) return setError('Enter a dose above 0, or leave it empty.');
    saveSupplement({
      id: supplement?.id,
      name: name.slice(0, 60),
      ...(dose !== undefined ? { dose } : {}),
      unit: d.unit,
      timesPerDay: d.timesPerDay,
      ...(d.timing ? { timing: d.timing } : {}),
      ...(d.trainingDaysOnly ? { trainingDaysOnly: true } : {}),
      ...(d.paused ? { paused: true } : {}),
    });
    notify(supplement ? 'Supplement updated.' : `Added ${name}.`);
    onClose();
  };

  const logged = supplement ? data.supplementLogs.filter((l) => l.supplementId === supplement.id).length : 0;

  return (
    <Sheet
      title={supplement ? 'Edit supplement' : 'Add supplement'}
      onClose={onClose}
      footer={
        <div className="btn-row">
          {supplement && (
            <button
              className="btn btn-ghost danger-text"
              onClick={async () => {
                const ok = await confirm({
                  title: `Delete ${supplement.name}?`,
                  message: logged
                    ? `This also permanently deletes ${logged} logged dose${logged === 1 ? '' : 's'}. To keep the history, pause it instead.`
                    : 'It has no logged doses yet.',
                  confirmLabel: 'Delete',
                  danger: true,
                });
                if (ok) {
                  deleteSupplement(supplement.id);
                  notify(`Deleted ${supplement.name}.`);
                  onClose();
                }
              }}
            >
              <TrashIcon size={18} /> Delete
            </button>
          )}
          <button className="btn btn-primary" onClick={save}>
            {supplement ? 'Save' : 'Add supplement'}
          </button>
        </div>
      }
    >
      {!supplement && presets.length > 0 && (
        <div className="supp-presets" role="group" aria-label="Common supplements">
          <span className="field-label">Quick pick</span>
          <div className="chip-wrap">
            {presets.map((p) => (
              <button key={p.name} type="button" className={`chip${d.name === p.name ? ' chip-strong' : ''}`} onClick={() => set(toDraft(p))}>
                {p.name}
              </button>
            ))}
          </div>
        </div>
      )}
      <label className="field">
        <span className="field-label">Name</span>
        <input className="text-input" value={d.name} maxLength={60} placeholder="e.g. Creatine" onChange={(e) => set({ name: e.target.value })} />
      </label>
      <div className="supp-dose-row">
        <label className="field">
          <span className="field-label">Dose (optional)</span>
          <input
            className="text-input"
            type="text"
            inputMode="decimal"
            pattern="[0-9]*[.,]?[0-9]*"
            autoComplete="off"
            placeholder="—"
            value={d.dose}
            onChange={(e) => set({ dose: e.target.value.replace(/[^0-9.,]/g, '').slice(0, 7) })}
          />
        </label>
        <label className="field">
          <span className="field-label">Unit</span>
          <select className="select" value={d.unit} onChange={(e) => set({ unit: e.target.value as SupplementUnit })}>
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="row-setting">
        <span className="row-text">
          <span>Times per day</span>
        </span>
        <div className="mini-stepper">
          <button className="icon-btn" aria-label="Fewer times per day" disabled={d.timesPerDay <= 1} onClick={() => set({ timesPerDay: d.timesPerDay - 1 })}>
            <MinusIcon size={20} />
          </button>
          <strong aria-live="polite">{d.timesPerDay}</strong>
          <button className="icon-btn" aria-label="More times per day" disabled={d.timesPerDay >= 6} onClick={() => set({ timesPerDay: d.timesPerDay + 1 })}>
            <PlusIcon size={20} />
          </button>
        </div>
      </div>
      <div className="field">
        <span className="field-label">When (optional)</span>
        <div className="chip-wrap" role="group" aria-label="When to take it">
          {TIMINGS.map((t) => (
            <button
              key={t.value}
              type="button"
              className={`chip${d.timing === t.value ? ' chip-strong' : ''}`}
              aria-pressed={d.timing === t.value}
              onClick={() => set({ timing: d.timing === t.value ? undefined : t.value })}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <Switch
        label="Only on training days"
        hint="Your weekly-goal days, or any day you log a workout"
        checked={d.trainingDaysOnly}
        onChange={(v) => set({ trainingDaysOnly: v })}
      />
      {supplement && <Switch label="Paused" hint="Hide from the daily checklist but keep the history" checked={d.paused} onChange={(v) => set({ paused: v })} />}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </Sheet>
  );
}
