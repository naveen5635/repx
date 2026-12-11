import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import type { Route } from '../types';
import { useStore } from '../lib/store';
import { describeProblem } from '../lib/storage';
import { useInstall } from '../lib/install';
import { AddSquareIcon, BookIcon, ChartIcon, CloseIcon, DownloadIcon, DumbbellIcon, HistoryIcon, HomeIcon, RulerIcon, SettingsIcon, ShareIcon, WarningIcon, TrophyIcon, PillIcon } from './Icons';
import { Sheet } from './ui';

const NAV: { route: Route; label: string; Icon: typeof HomeIcon }[] = [
  { route: 'home', label: 'Home', Icon: HomeIcon },
  { route: 'workout', label: 'Workout', Icon: DumbbellIcon },
  { route: 'history', label: 'History', Icon: HistoryIcon },
  { route: 'progress', label: 'Progress', Icon: ChartIcon },
  { route: 'settings', label: 'Settings', Icon: SettingsIcon },
];

/** Screens without their own tab highlight the tab they belong to. */
const TAB_FOR: Partial<Record<Route, Route>> = { body: 'progress', achievements: 'progress', library: 'workout', supplements: 'home' };
const SIDE_EXTRA: { route: Route; label: string; Icon: typeof HomeIcon; after: Route }[] = [
  { route: 'supplements', label: 'Supplements', Icon: PillIcon, after: 'home' },
  { route: 'library', label: 'Exercise library', Icon: BookIcon, after: 'workout' },
  { route: 'body', label: 'Body', Icon: RulerIcon, after: 'progress' },
  { route: 'achievements', label: 'Achievements', Icon: TrophyIcon, after: 'progress' },
];

interface NavProps {
  route: Route;
  navigate: (r: Route) => void;
}

export function BottomNav({ route: current, navigate }: NavProps) {
  const { active } = useStore();
  const route = TAB_FOR[current] ?? current;
  return (
    <nav className="bottom-nav" aria-label="Main">
      {NAV.map(({ route: r, label, Icon }) => (
        <button
          key={r}
          className={`nav-item${route === r ? ' is-active' : ''}`}
          aria-current={route === r ? 'page' : undefined}
          onClick={() => navigate(r)}
        >
          <span className="nav-icon">
            <Icon size={24} />
            {r === 'workout' && active && <span className="live-dot" aria-label="Workout in progress" />}
          </span>
          <span className="nav-label">{label}</span>
        </button>
      ))}
    </nav>
  );
}

export function Sidebar({ route, navigate }: NavProps) {
  const { active } = useStore();
  return (
    <aside className="sidebar">
      <div className="brand">
        <img src="/icons/icon-192.png" alt="" width={36} height={36} />
        <span>REPX</span>
      </div>
      <nav aria-label="Main">
        {NAV.flatMap((n) => [n, ...SIDE_EXTRA.filter((x) => x.after === n.route)]).map(({ route: r, label, Icon }) => (
          <button
            key={r}
            className={`side-item${route === r ? ' is-active' : ''}`}
            aria-current={route === r ? 'page' : undefined}
            onClick={() => navigate(r)}
          >
            <Icon size={20} />
            <span>{r === 'workout' && active ? 'Active workout' : label}</span>
            {r === 'workout' && active && <span className="live-dot inline" />}
          </button>
        ))}
      </nav>
      <p className="sidebar-foot muted small">Data is stored on this device only.</p>
    </aside>
  );
}

/* --------------------------------------------------------------- Install */

export function IosInstallGuide({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="Install on iPhone or iPad" onClose={onClose}>
      <ol className="steps">
        <li>
          <span className="step-num">1</span>
          <div>
            Open this website in <strong>Safari</strong>.
          </div>
        </li>
        <li>
          <span className="step-num">2</span>
          <div>
            Tap the <strong>Share</strong> button <ShareIcon size={18} className="inline-icon" /> in the toolbar.
          </div>
        </li>
        <li>
          <span className="step-num">3</span>
          <div>
            Scroll down and select <strong>Add to Home Screen</strong> <AddSquareIcon size={18} className="inline-icon" />.
          </div>
        </li>
        <li>
          <span className="step-num">4</span>
          <div>
            Tap <strong>Add</strong>. REPX then opens full-screen from your home screen and works offline.
          </div>
        </li>
      </ol>
    </Sheet>
  );
}

/** Shown on Home until installed or dismissed. Hidden entirely when already installed. */
export function InstallCard({ dismissible = true }: { dismissible?: boolean }) {
  const { canPrompt, needsIosGuide, promptInstall, installed } = useInstall();
  const { notify } = useStore();
  const [dismissed, setDismissed] = useState(() => {
    try {
      return dismissible && localStorage.getItem('gym-tracker:v1:install-dismissed') === '1';
    } catch {
      return false;
    }
  });
  const [guide, setGuide] = useState(false);

  if (installed || dismissed || (!canPrompt && !needsIosGuide)) return null;

  const dismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem('gym-tracker:v1:install-dismissed', '1');
    } catch {
      /* not critical */
    }
  };

  return (
    <div className="card install-card">
      <img src="/icons/icon-192.png" alt="" width={48} height={48} className="install-icon" />
      <div className="install-text">
        <strong>Install REPX</strong>
        <span className="muted small">Full-screen, home-screen icon, works offline at the gym.</span>
      </div>
      <button
        className="btn btn-primary btn-sm"
        onClick={async () => {
          if (canPrompt) {
            if (await promptInstall()) notify('Installing REPX…');
          } else setGuide(true);
        }}
      >
        <DownloadIcon size={18} /> {canPrompt ? 'Install App' : 'How to install'}
      </button>
      {dismissible && (
        <button className="icon-btn install-close" aria-label="Dismiss install suggestion" onClick={dismiss}>
          <CloseIcon size={18} />
        </button>
      )}
      {guide && <IosInstallGuide onClose={() => setGuide(false)} />}
    </div>
  );
}

/* --------------------------------------------------------------- Banners */

export function StatusBanners() {
  const { problem, dismissProblem } = useStore();
  const [online, setOnline] = useState(navigator.onLine);
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      // Check for a new version every hour while the app is open.
      if (reg) setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
    },
  });

  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  useEffect(() => {
    if (!offlineReady) return;
    const t = setTimeout(() => setOfflineReady(false), 4000);
    return () => clearTimeout(t);
  }, [offlineReady, setOfflineReady]);

  return (
    <div className="banners" aria-live="polite">
      {problem && (
        <div className="banner banner-warn" role="alert">
          <WarningIcon size={20} />
          <span>{describeProblem(problem)}</span>
          <button className="icon-btn" aria-label="Dismiss" onClick={dismissProblem}>
            <CloseIcon size={18} />
          </button>
        </div>
      )}
      {!online && <div className="banner banner-info">Offline: everything still works and saves on this device.</div>}
      {needRefresh && (
        <div className="banner banner-info">
          <span>A new version is available.</span>
          <button className="btn btn-primary btn-sm" onClick={() => updateServiceWorker(true)}>
            Update
          </button>
          <button className="icon-btn" aria-label="Later" onClick={() => setNeedRefresh(false)}>
            <CloseIcon size={18} />
          </button>
        </div>
      )}
      {offlineReady && <div className="banner banner-ok">Ready to work offline.</div>}
    </div>
  );
}

export function Toasts() {
  const { toasts } = useStore();
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="toast">
          {t.message}
        </div>
      ))}
    </div>
  );
}
