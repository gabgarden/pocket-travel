import { Clock } from '../../domain/shared/Clock.ts';
import { TripRepository } from '../../domain/trip/TripRepository.ts';
import { SessionStore, TripSession } from '../persistence/SessionStore.ts';
import { TripPersistenceMapper } from '../persistence/TripPersistenceMapper.ts';
import { apiSyncClient } from './ApiSyncClient.ts';

export class SyncManager {
  constructor(
    private readonly repo: TripRepository,
    private readonly sessions: SessionStore,
    private readonly clock: Clock
  ) {}

  async publishTrip(tripId: string, creatorParticipantId: string, creatorPin: string): Promise<TripSession> {
    const trip = await this.repo.findById(tripId);
    if (!trip) throw new Error('Viagem não encontrada.');

    const record = TripPersistenceMapper.toRecord(trip);
    const { trip: serverRecord, token } = await apiSyncClient.publishTrip({
      trip: record,
      creatorParticipantId,
      creatorPin,
    });

    const merged = TripPersistenceMapper.toDomain(serverRecord);
    await this.repo.save(merged);

    const session: TripSession = {
      tripId: merged.id,
      participantId: creatorParticipantId,
      token,
      dirty: false,
      lastSyncedAt: this.clock.nowIso(),
    };
    await this.sessions.save(session);
    return session;
  }

  async joinTripWithPin(payload: {
    tripId: string;
    participantId?: string;
    newParticipantName?: string;
    personalBudgetBrl?: number;
    pin: string;
  }): Promise<TripSession> {
    const { trip: serverRecord, participantId, token } = await apiSyncClient.authenticateProfile(
      payload.tripId,
      {
        participantId: payload.participantId,
        newParticipantName: payload.newParticipantName,
        personalBudgetCents:
          payload.personalBudgetBrl !== undefined
            ? Math.round(payload.personalBudgetBrl * 100)
            : undefined,
        pin: payload.pin,
      }
    );

    const domainTrip = TripPersistenceMapper.toDomain(serverRecord);
    await this.repo.save(domainTrip);

    const session: TripSession = {
      tripId: domainTrip.id,
      participantId,
      token,
      dirty: false,
      lastSyncedAt: this.clock.nowIso(),
    };
    await this.sessions.save(session);
    return session;
  }

  async syncTrip(tripId: string): Promise<TripSession | null> {
    const session = await this.sessions.get(tripId);
    if (!session || !session.token) return session;
    if (typeof navigator !== 'undefined' && !navigator.onLine) return session;

    const localTrip = await this.repo.findById(tripId);
    if (!localTrip) return session;

    const record = TripPersistenceMapper.toRecord(localTrip);
    const { trip: serverRecord } = await apiSyncClient.syncTrip(tripId, session.token, {
      participants: record.participants,
      expenses: record.expenses,
    });

    const serverTrip = TripPersistenceMapper.toDomain(serverRecord);
    await this.repo.save(serverTrip);

    const updatedSession: TripSession = {
      ...session,
      dirty: false,
      lastSyncedAt: this.clock.nowIso(),
    };
    await this.sessions.save(updatedSession);
    return updatedSession;
  }

  async syncAllPending(): Promise<void> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const all = await this.sessions.getAll();
    for (const s of all) {
      if (s.token) {
        try {
          await this.syncTrip(s.tripId);
        } catch {
          // Keep dirty flag so next online event retries
        }
      }
    }
  }
}
