import { useState } from 'react';
import { StoreProvider } from './lib/store';
import { useRouter } from './lib/router';
import { ConfirmProvider } from './components/ui';
import { BottomNav, Sidebar, StatusBanners, Toasts } from './components/Chrome';
import { RestAlarm } from './components/RestTimer';
import { Home } from './screens/Home';
import { WorkoutScreen } from './screens/Workout';
import { History, WorkoutDetail } from './screens/History';
import { Progress } from './screens/Progress';
import { SettingsScreen } from './screens/Settings';

function Shell() {
  const { route, navigate } = useRouter();
  const [detailId, setDetailId] = useState<string | null>(null);

  return (
    <div className={`app route-${route}`}>
      <Sidebar route={route} navigate={navigate} />
      <main className="main">
        <StatusBanners />
        {/* Keyed so each screen change plays the enter transition. */}
        <div key={route} className="screen">
          {route === 'home' && <Home navigate={navigate} onOpenWorkout={setDetailId} />}
          {route === 'workout' && <WorkoutScreen navigate={navigate} />}
          {route === 'history' && <History navigate={navigate} onOpenWorkout={setDetailId} />}
          {route === 'progress' && <Progress />}
          {route === 'settings' && <SettingsScreen />}
        </div>
      </main>
      <BottomNav route={route} navigate={navigate} />
      {detailId && <WorkoutDetail id={detailId} onClose={() => setDetailId(null)} />}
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
