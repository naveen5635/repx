import { useState } from 'react';
import { StoreProvider, useStore } from './lib/store';
import { ShareCardSheet } from './components/ShareCard';
import { useRouter } from './lib/router';
import { ConfirmProvider } from './components/ui';
import { BottomNav, Sidebar, StatusBanners, Toasts } from './components/Chrome';
import { RestAlarm } from './components/RestTimer';
import { Home } from './screens/Home';
import { WorkoutScreen } from './screens/Workout';
import { History, WorkoutDetail } from './screens/History';
import { Progress } from './screens/Progress';
import { SettingsScreen } from './screens/Settings';
import { Body } from './screens/Body';
import { Library } from './screens/Library';
import { AchievementsScreen } from './screens/Achievements';
import { SupplementsScreen } from './screens/Supplements';
import type { Route } from './types';

/** Switches between strength progress and body measurements. */
function ProgressTabs({ route, navigate }: { route: Route; navigate: (r: Route) => void }) {
  return (
    <div className="segmented tabs-top" role="tablist" aria-label="Progress type">
      {(
        [
          ['progress', 'Strength'],
          ['body', 'Body'],
          ['achievements', 'Awards'],
        ] as const
      ).map(([r, label]) => (
        <button key={r} role="tab" aria-selected={route === r} className={route === r ? 'is-active' : ''} onClick={() => navigate(r)}>
          {label}
        </button>
      ))}
    </div>
  );
}

function Shell() {
  const { route, navigate } = useRouter();
  const [detailId, setDetailId] = useState<string | null>(null);
  const [finishedId, setFinishedId] = useState<string | null>(null);
  const { data } = useStore();
  const finished = finishedId ? data.workouts.find((w) => w.id === finishedId) : undefined;

  return (
    <div className={`app route-${route}`}>
      <Sidebar route={route} navigate={navigate} />
      <main className="main">
        <StatusBanners />
        {/* Keyed so each screen change plays the enter transition. */}
        <div key={route} className="screen">
          {route === 'home' && <Home navigate={navigate} onOpenWorkout={setDetailId} />}
          {route === 'workout' && <WorkoutScreen navigate={navigate} onFinished={setFinishedId} />}
          {route === 'history' && <History navigate={navigate} onOpenWorkout={setDetailId} />}
          {(route === 'progress' || route === 'body' || route === 'achievements') && <ProgressTabs route={route} navigate={navigate} />}
          {route === 'progress' && <Progress />}
          {route === 'body' && <Body />}
          {route === 'achievements' && <AchievementsScreen />}
          {route === 'supplements' && <SupplementsScreen />}
          {route === 'library' && <Library navigate={navigate} />}
          {route === 'settings' && <SettingsScreen />}
        </div>
      </main>
      <BottomNav route={route} navigate={navigate} />
      {detailId && <WorkoutDetail id={detailId} onClose={() => setDetailId(null)} />}
      {finished && <ShareCardSheet workout={finished} title="Workout complete!" onClose={() => setFinishedId(null)} />}
      <RestAlarm />
      <Toasts />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <ConfirmProvider>
        <Shell />
      </ConfirmProvider>
    </StoreProvider>
  );
}
