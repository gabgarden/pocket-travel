import { AuthUser } from '../persistence/AuthStore.ts';
import { PersistedTripRecord } from '../persistence/TripPersistenceMapper.ts';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(options?.headers ?? {}),
    },
  });

  const data = (await res.json().catch(() => ({}))) as { error?: string } & T;
  if (!res.ok) {
    throw new Error(data.error ?? `Erro na requisição (${res.status})`);
  }
  return data;
}

export const apiSyncClient = {
  register(payload: { username: string; name: string; password: string }) {
    return requestJson<{ user: AuthUser; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  login(payload: { username: string; password: string }) {
    return requestJson<{ user: AuthUser; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  listTrips(token: string) {
    return requestJson<{ trips: PersistedTripRecord[] }>('/api/trips', {
      headers: { Authorization: `Bearer ${token}` },
    });
  },

  publishTrip(token: string, trip: PersistedTripRecord) {
    return requestJson<{ trip: PersistedTripRecord }>('/api/trips', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ trip }),
    });
  },

  joinByInviteCode(token: string, inviteCode: string, personalBudgetCents?: number) {
    return requestJson<{ trip: PersistedTripRecord }>('/api/trips/join', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify({ inviteCode, personalBudgetCents }),
    });
  },

  syncTrip(
    token: string,
    tripId: string,
    payload: {
      participants: PersistedTripRecord['participants'];
      expenses: PersistedTripRecord['expenses'];
      settlements?: PersistedTripRecord['settlements'];
    }
  ) {
    return requestJson<{ trip: PersistedTripRecord }>(
      `/api/trips/${encodeURIComponent(tripId)}/sync`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: JSON.stringify(payload),
      }
    );
  },

  removeParticipant(token: string, tripId: string, participantId: string) {
    return requestJson<{ trip: PersistedTripRecord }>(
      `/api/trips/${encodeURIComponent(tripId)}/participants/${encodeURIComponent(participantId)}`,
      {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      }
    );
  },
};
