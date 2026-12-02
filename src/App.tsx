import { useState } from 'react';
import { TripDashboardPage } from './presentation/pages/TripDashboardPage.tsx';
import { TripsListPage } from './presentation/pages/TripsListPage.tsx';

export function App() {
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);

  if (selectedTripId) {
    return (
      <TripDashboardPage
        tripId={selectedTripId}
        onBack={() => setSelectedTripId(null)}
      />
    );
  }

  return <TripsListPage onSelectTrip={setSelectedTripId} />;
}

export default App;
