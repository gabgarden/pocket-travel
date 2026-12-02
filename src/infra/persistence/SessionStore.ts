import { getAppDb, STORE_SESSIONS } from './indexedDbClient.ts';

export interface TripSession {
  tripId: string;
  participantId: string;
  token: string | null;
  dirty: boolean;
  lastSyncedAt: string | null;
}

export class SessionStore {
  async get(tripId: string): Promise<TripSession | null> {
    const db = await getAppDb();
    const row = (await db.get(STORE_SESSIONS, tripId)) as TripSession | undefined;
    return row ?? null;
  }

  async getAll(): Promise<TripSession[]> {
    const db = await getAppDb();
    return (await db.getAll(STORE_SESSIONS)) as TripSession[];
  }

  async save(session: TripSession): Promise<void> {
    const db = await getAppDb();
    await db.put(STORE_SESSIONS, session);
  }

  async markDirty(tripId: string): Promise<void> {
    const existing = await this.get(tripId);
    if (!existing) return;
    await this.save({ ...existing, dirty: true });
  }

  async delete(tripId: string): Promise<void> {
    const db = await getAppDb();
    await db.delete(STORE_SESSIONS, tripId);
  }
}
