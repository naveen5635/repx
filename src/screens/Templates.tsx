import { useState } from 'react';
import type { Template } from '../types';
import { useStore } from '../lib/store';
import { fmtDate } from '../lib/stats';
import { Sheet, useConfirm } from '../components/ui';
import { ArrowDown, ArrowUp, EditIcon, MinusIcon, PlayIcon, PlusIcon, TrashIcon } from '../components/Icons';
import { ExercisePicker } from './Workout';

/** Saved routines on the Workout start screen. */
export function TemplatesSection() {
  const { data, startFromTemplate, notify } = useStore();
  const [editing, setEditing] = useState<Template | 'new' | null>(null);
  const names = new Map(data.exercises.map((e) => [e.id, e.name]));
  const templates = [...data.templates].sort((a, b) => (b.lastUsedAt ?? b.createdAt) - (a.lastUsedAt ?? a.createdAt));

  return (
    <section className="templates">
      <div className="section-head">
        <h2>Templates</h2>
        {templates.length > 0 && (
          <button className="link-btn" onClick={() => setEditing('new')}>
            <PlusIcon size={16} /> New
          </button>
        )}
      </div>
      {!templates.length ? (
        <div className="card template-empty">
          <p className="muted">Save routines like “Push Day” and start them with one tap. You can also save any finished workout as a template from History.</p>
          <button className="btn btn-ghost btn-block" onClick={() => setEditing('new')}>
            <PlusIcon size={20} /> Create template
          </button>
        </div>
      ) : (
        <ul className="list">
          {templates.map((t) => (
            <li key={t.id} className="card template-card">
              <div className="grow min0">
                <strong className="block truncate">{t.name}</strong>
                <span className="muted small block truncate">{t.exercises.map((e) => names.get(e.exerciseId)).filter(Boolean).join(', ')}</span>
                <span className="muted small">
                  {t.exercises.length} exercises · {t.exercises.reduce((n, e) => n + e.sets, 0)} sets
                  {t.lastUsedAt ? ` · last used ${fmtDate(t.lastUsedAt, { day: 'numeric', month: 'short' })}` : ''}
                </span>
              </div>
              <button className="icon-btn" aria-label={`Edit template ${t.name}`} onClick={() => setEditing(t)}>
                <EditIcon size={18} />
              </button>
              <button
                className="btn btn-primary btn-sm"
                aria-label={`Start ${t.name}`}
                onClick={() => {
                  if (!startFromTemplate(t.id)) notify('Finish or discard your current workout first.');
                }}
              >
                <PlayIcon size={16} /> Start
              </button>
            </li>
          ))}
        </ul>
      )}
      {editing && <TemplateEditor template={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </section>
  );
}

export function TemplateEditor({ template, onClose }: { template?: Template; onClose: () => void }) {
  const { data, saveTemplate, deleteTemplate, notify } = useStore();
  const confirm = useConfirm();
  const [name, setName] = useState(template?.name ?? '');
  const [rows, setRows] = useState(template?.exercises ?? []);
  const [picker, setPicker] = useState(false);
  const [error, setError] = useState('');
  const names = new Map(data.exercises.map((e) => [e.id, e.name]));

  const update = (i: number, patch: Partial<(typeof rows)[number]>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, dir: -1 | 1) =>
    setRows((r) => {
      const next = [...r];
      [next[i], next[i + dir]] = [next[i + dir], next[i]];
      return next;
    });

  const save = () => {
    if (!name.trim()) return setError('Give the template a name.');
    if (!rows.length) return setError('Add at least one exercise.');
    saveTemplate({ id: template?.id, name: name.trim(), exercises: rows });
    notify(template ? 'Template updated.' : 'Template saved.');
    onClose();
  };

  return (
    <Sheet
      title={template ? 'Edit template' : 'New template'}
      onClose={onClose}
      footer={
        <div className="btn-row">
          {template && (
            <button
              className="btn btn-ghost danger-text"
              onClick={async () => {
                const ok = await confirm({
                  title: `Delete “${template.name}”?`,
                  message: 'Only the template is deleted. Workouts you did with it stay in your history.',
                  confirmLabel: 'Delete template',
                  danger: true,
                });
                if (ok) {
                  deleteTemplate(template.id);
                  notify('Template deleted.');
                  onClose();
                }
              }}
            >
              <TrashIcon size={18} /> Delete
            </button>
          )}
          <button className="btn btn-primary" onClick={save}>
            Save template
          </button>
        </div>
      }
    >
      <label className="field">
        <span className="field-label">Template name</span>
        <input
          className="text-input"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
          placeholder="e.g. Push Day"
          maxLength={60}
          enterKeyHint="done"
        />
      </label>
      <ol className="tpl-rows">
        {rows.map((r, i) => (
          <li key={r.exerciseId} className="tpl-row">
            <div className="tpl-move">
              <button className="icon-btn" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)}>
                <ArrowUp size={18} />
              </button>
              <button className="icon-btn" aria-label="Move down" disabled={i === rows.length - 1} onClick={() => move(i, 1)}>
                <ArrowDown size={18} />
              </button>
            </div>
            <strong className="grow min0 tpl-name">{names.get(r.exerciseId) ?? 'Exercise'}</strong>
            <div className="tpl-sets" aria-label={`${r.sets} sets`}>
              <button className="icon-btn" aria-label="Fewer sets" disabled={r.sets <= 1} onClick={() => update(i, { sets: r.sets - 1 })}>
                <MinusIcon size={18} />
              </button>
              <span>
                <strong>{r.sets}</strong> <span className="muted small">sets</span>
              </span>
              <button className="icon-btn" aria-label="More sets" disabled={r.sets >= 20} onClick={() => update(i, { sets: r.sets + 1 })}>
                <PlusIcon size={18} />
              </button>
            </div>
            <button className="icon-btn" aria-label={`Remove ${names.get(r.exerciseId)}`} onClick={() => setRows((x) => x.filter((_, j) => j !== i))}>
              <TrashIcon size={18} />
            </button>
          </li>
        ))}
      </ol>
      <button className="btn btn-ghost btn-block" onClick={() => setPicker(true)}>
        <PlusIcon size={20} /> Add exercise
      </button>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {picker && (
        <ExercisePicker
          onClose={() => setPicker(false)}
          selectedIds={rows.map((r) => r.exerciseId)}
          onPick={(id) => {
            setRows((x) => (x.some((r) => r.exerciseId === id) ? x : [...x, { exerciseId: id, sets: 3 }]));
            setError('');
          }}
        />
      )}
    </Sheet>
  );
}
