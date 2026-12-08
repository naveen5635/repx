import { useMemo, useState } from 'react';
import type { BodyMetric, Measurement } from '../types';
import { useStore } from '../lib/store';
import { METRICS, dateToTs, metricDef, metricSeries, summarize, todayISO } from '../lib/body';
import { fmtDate, fmtNum, parseNum } from '../lib/stats';
import { EmptyState, Sheet, useConfirm } from '../components/ui';
import { LineChart } from '../components/LineChart';
import { ArrowDown, ArrowUp, ChevronRight, PlusIcon, RulerIcon, TrashIcon } from '../components/Icons';

const fmtVal = (v: number, unit: string) => `${fmtNum(v, 2)} ${unit}`;

function Change({ value, unit }: { value: number | null; unit: string }) {
  if (value === null) return <span className="muted small">first entry</span>;
  if (Math.abs(value) < 1e-9) return <span className="delta neutral">no change</span>;
  return (
    <span className="delta neutral">
      {value > 0 ? <ArrowUp size={14} /> : <ArrowDown size={14} />}
      {fmtNum(Math.abs(value), 2)} {unit}
    </span>
  );
}

export function Body() {
  const { data, deleteMeasurement, notify } = useStore();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<string | null>(null); // date being edited, '' = new
  const [metric, setMetric] = useState<BodyMetric>('weight');
  const list = data.measurements;
  const summary = useMemo(() => summarize(list), [list]);
  const sorted = useMemo(() => [...list].sort((a, b) => b.date.localeCompare(a.date)), [list]);

  const firstWithData = summary.find((s) => s.count > 0)?.def.key ?? 'weight';
  const selected = summary.find((s) => s.def.key === metric && s.count > 0) ? metric : firstWithData;
  const def = metricDef(selected);
  const series = metricSeries(list, selected);

  return (
    <div className="screen-inner">
      <header className="page-head">
        <h1>Body</h1>
        <button className="btn btn-primary btn-sm" onClick={() => setEditing('')}>
          <PlusIcon size={18} /> Log measurements
        </button>
      </header>

      {!list.length ? (
        <section className="card">
          <EmptyState icon={<RulerIcon size={36} />} title="No measurements recorded yet.">
            <p className="muted">Log your weight and body measurements (in inches) to see how they change over time.</p>
            <button className="btn btn-primary btn-block" onClick={() => setEditing('')}>
              <PlusIcon size={20} /> Log first measurements
            </button>
          </EmptyState>
        </section>
      ) : (
        <>
          <section className="metric-grid" aria-label="Latest measurements">
            {summary.map((s) => (
              <button
                key={s.def.key}
                className={`metric-tile${s.def.key === selected ? ' is-active' : ''}`}
                onClick={() => s.count && setMetric(s.def.key)}
                disabled={!s.count}
                aria-pressed={s.def.key === selected}
              >
                <span className="metric-label">{s.def.label}</span>
                <strong className="metric-value">{s.latest !== null ? fmtVal(s.latest, s.def.unit) : '—'}</strong>
                {s.count > 0 && <Change value={s.change} unit={s.def.unit} />}
              </button>
            ))}
          </section>

          <section className="card">
            <div className="chart-summary">
              <div>
                <span className="muted small">{def.label}</span>
                <strong className="big-num">{series.length ? fmtVal(series[series.length - 1].y, def.unit) : '—'}</strong>
              </div>
              {series.length > 1 && (
                <span className="muted small">
                  {series[series.length - 1].y - series[0].y >= 0 ? '+' : '−'}
                  {fmtVal(Math.abs(series[series.length - 1].y - series[0].y), def.unit)} since {fmtDate(series[0].x, { day: 'numeric', month: 'short' })}
                </span>
              )}
            </div>
            {series.length > 0 && <LineChart points={series} formatY={(v) => fmtVal(v, def.unit)} label={`${def.label} over time`} />}
            {series.length === 1 && <p className="muted small">One entry so far. Log again on another day to see the trend.</p>}
          </section>

          <section>
            <h2 className="section-title">All entries</h2>
            <ul className="list">
              {sorted.map((m) => (
                <li key={m.id}>
                  <div className="card entry-card">
                    <button className="entry-main" onClick={() => setEditing(m.date)} aria-label={`Edit measurements for ${fmtDate(dateToTs(m.date))}`}>
                      <strong>{fmtDate(dateToTs(m.date), { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</strong>
                      <span className="entry-values">
                        {METRICS.filter((d) => typeof m.values[d.key] === 'number').map((d) => (
                          <span key={d.key}>
                            <span className="muted">{d.label}</span> {fmtVal(m.values[d.key]!, d.unit)}
                          </span>
                        ))}
                      </span>
                    </button>
                    <button
                      className="icon-btn"
                      aria-label={`Delete measurements for ${fmtDate(dateToTs(m.date))}`}
                      onClick={async () => {
                        const ok = await confirm({
                          title: 'Delete this entry?',
                          message: `Measurements for ${fmtDate(dateToTs(m.date))} will be permanently deleted.`,
                          confirmLabel: 'Delete',
                          danger: true,
                        });
                        if (ok) {
                          deleteMeasurement(m.id);
                          notify('Entry deleted.');
                        }
                      }}
                    >
                      <TrashIcon size={18} />
                    </button>
                    <ChevronRight size={18} className="muted entry-chevron" />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}

      {editing !== null && <MeasurementForm initialDate={editing || todayISO()} onClose={() => setEditing(null)} />}
    </div>
  );
}

function MeasurementForm({ initialDate, onClose }: { initialDate: string; onClose: () => void }) {
  const { data, saveMeasurement, notify } = useStore();
  const valuesFor = (date: string): Record<BodyMetric, string> => {
    const m = data.measurements.find((x) => x.date === date);
    return Object.fromEntries(METRICS.map((d) => [d.key, m?.values[d.key] !== undefined ? fmtNum(m.values[d.key]!, 2) : ''])) as Record<BodyMetric, string>;
  };
  const [date, setDate] = useState(initialDate);
  const [values, setValues] = useState(() => valuesFor(initialDate));
  const [error, setError] = useState('');
  const existing: Measurement | undefined = data.measurements.find((x) => x.date === date);
  const today = todayISO();

  const save = () => {
    if (!date || date > today) return setError('Choose a date that is today or earlier.');
    const parsed: Partial<Record<BodyMetric, number>> = {};
    for (const d of METRICS) {
      const raw = values[d.key].trim();
      if (!raw) continue;
      const n = parseNum(raw);
      if (!Number.isFinite(n) || n <= 0 || n >= 1000) return setError(`${d.label}: enter a number greater than 0.`);
      parsed[d.key] = Math.round(n * 100) / 100;
    }
    if (!Object.keys(parsed).length) return setError('Enter at least one measurement.');
    saveMeasurement(date, parsed);
    notify(existing ? 'Measurements updated.' : 'Measurements saved.');
    onClose();
  };

  return (
    <Sheet
      title={existing ? 'Edit measurements' : 'Log measurements'}
      onClose={onClose}
      footer={
        <button className="btn btn-primary btn-block btn-lg" onClick={save}>
          Save
        </button>
      }
    >
      <label className="field">
        <span className="field-label">Date</span>
        <input
          className="text-input"
          type="date"
          value={date}
          max={today}
          onChange={(e) => {
            const d = e.target.value;
            setDate(d);
            setValues(valuesFor(d));
            setError('');
          }}
        />
      </label>
      {existing && <p className="muted small form-note">You already logged measurements on this date. Saving replaces that entry.</p>}
      <p className="muted small form-note">Fill in only what you measured. Body measurements are in inches.</p>
      <div className="measure-grid">
        {METRICS.map((d) => (
          <label key={d.key} className="field measure-field" data-metric={d.key}>
            <span className="field-label">
              {d.label} <span className="unit">({d.unit === 'in' ? 'inches' : 'kg'})</span>
            </span>
            <div className="input-unit">
              <input
                className="text-input"
                type="text"
                inputMode="decimal"
                pattern="[0-9]*[.,]?[0-9]*"
                autoComplete="off"
                placeholder="—"
                value={values[d.key]}
                onChange={(e) => {
                  setValues((v) => ({ ...v, [d.key]: e.target.value.replace(/[^0-9.,]/g, '').slice(0, 6) }));
                  setError('');
                }}
              />
              <span className="unit-suffix">{d.unit}</span>
            </div>
          </label>
        ))}
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </Sheet>
  );
}
