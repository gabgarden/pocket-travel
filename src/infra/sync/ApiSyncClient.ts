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
  publishTrip(payload: {
    trip: PersistedTripRecord;
    creatorParticipantId: string;
    creatorPin: string;
  }) {
    return requestJson<{ trip: PersistedTripRecord; token: string }>('/api/trips', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  lookupByInviteCode(inviteCode: string) {
    return requestJson<{ trip: PersistedTripRecord }>(
      `/api/trips/code/${encodeURIComponent(inviteCode.trim())}`
    );
  },

  authenticateProfile(
    tripId: string,
    payload: {
      participantId?: string;
      newParticipantName?: string;
      personalBudgetCents?: number;
      pin: string;
    }
  ) {
    return requestJson<{ trip: PersistedTripRecord; participantId: string; token: string }>(
      `/api/trips/${encodeURIComponent(tripId)}/auth`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    );
  },

  syncTrip(
    tripId: string,
    token: string,
    payload: {
      participants: PersistedTripRecord['participants'];
      expenses: PersistedTripRecord['expenses'];
    }
  ) {
    return requestJson<{ trip: PersistedTripRecord }>(
      `/api/trips/${encodeURIComponent(tripId)}/sync`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      }
    );
  },
};
