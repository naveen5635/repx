import { useEffect, useRef, useState } from 'react';
import { useStore } from '../lib/store';
import { fmtClock } from '../lib/stats';
import { TimerIcon } from './Icons';

let audioCtx: AudioContext | null = null;

/** Browsers only allow sound after a user gesture; call this from a tap handler. */
export function unlockAudio() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    audioCtx ??= new AC();
    if (audioCtx.state === 'suspended') void audioCtx.resume();
  } catch {
    /* sound is optional */
  }
}

function beep() {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime;
  [0, 0.22, 0.44].forEach((offset, i) => {
    const osc = audioCtx!.createOscillator();
    const gain = audioCtx!.createGain();
    osc.frequency.value = i === 2 ? 1175 : 880;
    gain.gain.setValueAtTime(0.0001, t0 + offset);
    gain.gain.exponentialRampToValueAtTime(0.35, t0 + offset + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + offset + 0.18);
    osc.connect(gain).connect(audioCtx!.destination);
    osc.start(t0 + offset);
    osc.stop(t0 + offset + 0.2);
  });
}

/** Mounted once at app level so the alarm fires whichever screen is open. */
export function RestAlarm() {
  const { active, data, stopRest, notify } = useStore();
  const rest = active?.rest ?? null;
  const [now, setNow] = useState(Date.now());
  const firstCheck = useRef(true);

  useEffect(() => {
    if (!rest) return;
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [rest]);

  useEffect(() => {
    if (!rest || Date.now() < rest.endsAt) {
      firstCheck.current = false;
      return;
    }
    // A timer that ran out while the app was closed ends quietly.
    const silent = firstCheck.current;
    firstCheck.current = false;
    stopRest();
    if (silent) return;
    if (data.settings.vibrate) navigator.vibrate?.([250, 120, 250, 120, 400]);
    if (data.settings.sound) beep();
    notify('Rest over. Time for your next set!');
  }, [now, rest, stopRest, notify, data.settings.vibrate, data.settings.sound]);

  return null;
}

export function RestTimer() {
  const { active, adjustRest, stopRest, startRest } = useStore();
  const rest = active?.rest ?? null;
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!rest) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [rest]);

  if (!rest) {
    return (
      <div className="rest rest-idle">
        <TimerIcon size={20} />
        <span className="muted">Rest timer</span>
        <div className="rest-quick">
          {[60, 90, 120, 180].map((s) => (
            <button
              key={s}
              className="chip"
              onClick={() => {
                unlockAudio();
                startRest(s);
              }}
            >
              {fmtClock(s)}
            </button>
          ))}
        </div>
      </div>
    );
  }

  const remaining = Math.max(0, (rest.endsAt - now) / 1000);
  const pct = Math.min(100, Math.max(0, (remaining / rest.duration) * 100));

  return (
    <div className="rest rest-running" role="timer" aria-live="off">
      <div className="rest-bar" style={{ width: `${pct}%` }} aria-hidden="true" />
      <div className="rest-content">
        <div className="rest-time">
          <span className="muted small">Rest</span>
          <strong>{fmtClock(remaining)}</strong>
        </div>
        <div className="rest-actions">
          <button className="chip" onClick={() => adjustRest(-15)} aria-label="Subtract 15 seconds">
            −15s
          </button>
          <button className="chip" onClick={() => adjustRest(15)} aria-label="Add 15 seconds">
            +15s
          </button>
          <button className="chip chip-strong" onClick={stopRest}>
            Skip
          </button>
        </div>
      </div>
    </div>
  );
}

/** Keeps the screen awake during a workout where the Screen Wake Lock API exists. */
export function useWakeLock(enabled: boolean) {
  useEffect(() => {
    if (!enabled || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      try {
        lock = await navigator.wakeLock.request('screen');
        if (cancelled) void lock.release();
      } catch {
        /* denied or unsupported: fine */
      }
    };
    const onVisible = () => document.visibilityState === 'visible' && void acquire();
    void acquire();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      void lock?.release().catch(() => {});
    };
  }, [enabled]);
}

/** Short rising fanfare for personal records. */
export function playFanfare() {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime;
  [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
    const osc = audioCtx!.createOscillator();
    const gain = audioCtx!.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const at = t0 + i * 0.12;
    const len = i === 3 ? 0.45 : 0.14;
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(0.3, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + len);
    osc.connect(gain).connect(audioCtx!.destination);
    osc.start(at);
    osc.stop(at + len + 0.02);
  });
}
