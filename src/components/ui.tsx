import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CloseIcon, MinusIcon, PlusIcon } from './Icons';
import { fmtNum, parseNum } from '../lib/stats';

/* ------------------------------------------------------------------ Sheet */

let openSheets = 0;
/** Close handlers of open bottom sheets; the back button closes the top one. */
const backStack: Array<() => void> = [];
/** popstate events caused by our own history.back() calls, which must not close anything. */
let ignoredPops = 0;
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    if (ignoredPops > 0) {
      ignoredPops--;
      return;
    }
    backStack[backStack.length - 1]?.();
  });
}

interface SheetProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  variant?: 'sheet' | 'dialog';
}

/**
 * Bottom sheet on phones, centred dialog on larger screens.
 * Pushes a history entry so the Android back button / gesture closes it.
 */
export function Sheet({ title, onClose, children, footer, variant = 'sheet' }: SheetProps) {
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Only bottom sheets claim the back button; confirm dialogs can open on top of them.
    const trapBack = variant === 'sheet';
    let closedByBack = false;
    const myDepth = ++openSheets;
    if (trapBack) history.pushState({ ...(history.state ?? {}), sheet: myDepth }, '');
    const onBack = () => {
      closedByBack = true;
      onCloseRef.current();
    };
    if (trapBack) backStack.push(onBack);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && myDepth === openSheets && onCloseRef.current();
    window.addEventListener('keydown', onKey);
    document.body.classList.add('modal-open');
    const prevFocus = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    return () => {
      openSheets--;
      const i = backStack.indexOf(onBack);
      if (i >= 0) backStack.splice(i, 1);
      window.removeEventListener('keydown', onKey);
      if (!openSheets) document.body.classList.remove('modal-open');
      // Closed by a button: remove our history entry without triggering other sheets.
      if (trapBack && !closedByBack && history.state?.sheet === myDepth) {
        ignoredPops++;
        history.back();
      }
      prevFocus?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return createPortal(
    <div className={`overlay overlay-${variant}`} onClick={onClose}>
      <div
        ref={panelRef}
        className={`panel panel-${variant}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        {variant === 'sheet' && <div className="grabber" aria-hidden="true" />}
        <div className="panel-head">
          <h2 id={titleId}>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <CloseIcon />
          </button>
        </div>
        <div className="panel-body">{children}</div>
        {footer && <div className="panel-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}

/* --------------------------------------------------------------- Confirm */

interface ConfirmOptions {
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

type ConfirmFn = (o: ConfirmOptions) => Promise<boolean>;
const ConfirmContext = createContext<ConfirmFn>(async () => false);
export const useConfirm = () => useContext(ConfirmContext);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const confirm = useCallback<ConfirmFn>((o) => new Promise((resolve) => setState({ ...o, resolve })), []);
  const close = (v: boolean) => {
    state?.resolve(v);
    setState(null);
  };
  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {state && (
        <Sheet
          title={state.title}
          variant="dialog"
          onClose={() => close(false)}
          footer={
            <div className="btn-row">
              <button className="btn btn-ghost" onClick={() => close(false)}>
                {state.cancelLabel ?? 'Cancel'}
              </button>
              <button className={`btn ${state.danger ? 'btn-danger' : 'btn-primary'}`} onClick={() => close(true)}>
                {state.confirmLabel ?? 'Confirm'}
              </button>
            </div>
          }
        >
          <div className="confirm-msg">{state.message}</div>
        </Sheet>
      )}
    </ConfirmContext.Provider>
  );
}

/* --------------------------------------------------------------- Stepper */

interface StepperProps {
  label: string;
  unit?: string;
  value: string;
  onChange: (v: string) => void;
  step: number;
  min?: number;
  decimal?: boolean;
  id?: string;
}

/** Large ±-buttons around a numeric field; opens the numeric keypad on phones. */
export function Stepper({ label, unit, value, onChange, step, min = 0, decimal = false, id }: StepperProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const bump = (dir: 1 | -1) => {
    const cur = parseNum(value);
    const base = Number.isFinite(cur) ? cur : 0;
    const next = Math.max(min, base + dir * step);
    onChange(decimal ? fmtNum(next) : String(Math.round(next)));
    navigator.vibrate?.(8);
  };
  return (
    <div className="stepper">
      <label htmlFor={inputId} className="stepper-label">
        {label}
        {unit && <span className="muted"> ({unit})</span>}
      </label>
      <div className="stepper-row">
        <button type="button" className="step-btn" onClick={() => bump(-1)} aria-label={`Decrease ${label} by ${step}`}>
          <MinusIcon size={26} />
        </button>
        <input
          id={inputId}
          className="step-input"
          type="text"
          inputMode={decimal ? 'decimal' : 'numeric'}
          pattern={decimal ? '[0-9]*[.,]?[0-9]*' : '[0-9]*'}
          autoComplete="off"
          enterKeyHint="done"
          placeholder="0"
          value={value}
          onFocus={(e) => e.currentTarget.select()}
          onChange={(e) => {
            const v = e.target.value.replace(decimal ? /[^0-9.,]/g : /[^0-9]/g, '');
            onChange(v.slice(0, 7));
          }}
        />
        <button type="button" className="step-btn" onClick={() => bump(1)} aria-label={`Increase ${label} by ${step}`}>
          <PlusIcon size={26} />
        </button>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- Misc */

export function EmptyState({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon">{icon}</div>
      <p className="empty-title">{title}</p>
      {children}
    </div>
  );
}

export function StatTile({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="stat">
      <div className="stat-value">
        {value}
        {unit && <span className="stat-unit"> {unit}</span>}
      </div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

export function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  const id = useId();
  return (
    <div className="row-setting">
      <label htmlFor={id} className="row-text">
        <span>{label}</span>
        {hint && <span className="muted small">{hint}</span>}
      </label>
      <input id={id} type="checkbox" role="switch" className="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </div>
  );
}
