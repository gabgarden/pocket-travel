import { useState } from 'react';
import { useAuth } from './presentation/hooks/useAuth.ts';
import { AuthPage } from './presentation/pages/AuthPage.tsx';
import { TripDashboardPage } from './presentation/pages/TripDashboardPage.tsx';
import { TripsListPage } from './presentation/pages/TripsListPage.tsx';

export function App() {
  const { user, loading, error, clearError, login, register, logout } = useAuth();
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <p className="text-sm text-slate-400">Carregando...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthPage
        error={error}
        onClearError={clearError}
        onLogin={login}
        onRegister={register}
      />
    );
  }

  if (selectedTripId) {
    return (
      <TripDashboardPage
        tripId={selectedTripId}
        onBack={() => setSelectedTripId(null)}
      />
    );
  }

  return (
    <TripsListPage
      user={user}
      onLogout={async () => {
        setSelectedTripId(null);
        await logout();
      }}
      onSelectTrip={setSelectedTripId}
    />
  );
}

export default App;
