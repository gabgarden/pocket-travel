import { Clock } from '../../domain/shared/Clock.ts';
import { TripRepository } from '../../domain/trip/TripRepository.ts';
import { AuthStore } from '../persistence/AuthStore.ts';
import { SessionStore } from '../persistence/SessionStore.ts';
import { TripPersistenceMapper } from '../persistence/TripPersistenceMapper.ts';
import { apiSyncClient } from './ApiSyncClient.ts';

export class SyncManager {
  constructor(
    private readonly repo: TripRepository,
    private readonly sessions: SessionStore,
    private readonly authStore: AuthStore,
    private readonly clock: Clock
  ) {}

  async pullUserTrips(): Promise<void> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const auth = await this.authStore.get();
    if (!auth) return;

    const { trips: serverRecords } = await apiSyncClient.listTrips(auth.token);
    for (const record of serverRecords) {
      const serverTrip = TripPersistenceMapper.toDomain(record);
      await this.repo.save(serverTrip);

      const myParticipant = serverTrip.findParticipantByUserId(auth.user.id);
      if (myParticipant) {
        await this.sessions.save({
          tripId: serverTrip.id,
          participantId: myParticipant.id,
          token: auth.token,
          dirty: false,
          lastSyncedAt: this.clock.nowIso(),
        });
      }
    }
  }

  async publishTrip(tripId: string): Promise<void> {
    const auth = await this.authStore.get();
    if (!auth) throw new Error('Faça login para publicar na nuvem.');

    const trip = await this.repo.findById(tripId);
    if (!trip) throw new Error('Viagem não encontrada.');

    const record = TripPersistenceMapper.toRecord(trip);
    const { trip: serverRecord } = await apiSyncClient.publishTrip(auth.token, record);
    const merged = TripPersistenceMapper.toDomain(serverRecord);
    await this.repo.save(merged);

    const myParticipant = merged.findParticipantByUserId(auth.user.id) ?? merged.participants[0]!;
    await this.sessions.save({
      tripId: merged.id,
      participantId: myParticipant.id,
      token: auth.token,
      dirty: false,
      lastSyncedAt: this.clock.nowIso(),
    });
  }

  async joinTrip(inviteCode: string, personalBudgetBrl?: number): Promise<string> {
    const auth = await this.authStore.get();
    if (!auth) throw new Error('Faça login para entrar em uma viagem.');

    const budgetCents =
      personalBudgetBrl !== undefined ? Math.round(personalBudgetBrl * 100) : undefined;
    const { trip: serverRecord } = await apiSyncClient.joinByInviteCode(
      auth.token,
      inviteCode,
      budgetCents
    );

    const domainTrip = TripPersistenceMapper.toDomain(serverRecord);
    await this.repo.save(domainTrip);

    const myParticipant = domainTrip.findParticipantByUserId(auth.user.id);
    if (myParticipant) {
      await this.sessions.save({
        tripId: domainTrip.id,
        participantId: myParticipant.id,
        token: auth.token,
        dirty: false,
        lastSyncedAt: this.clock.nowIso(),
      });
    }
    return domainTrip.id;
  }

  async syncTrip(tripId: string): Promise<void> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const auth = await this.authStore.get();
    if (!auth) return;

    const localTrip = await this.repo.findById(tripId);
    if (!localTrip) return;

    const record = TripPersistenceMapper.toRecord(localTrip);
    try {
      const { trip: serverRecord } = await apiSyncClient.syncTrip(auth.token, tripId, {
        participants: record.participants,
        expenses: record.expenses,
        settlements: record.settlements,
      });
      const serverTrip = TripPersistenceMapper.toDomain(serverRecord);
      await this.repo.save(serverTrip);

      const myParticipant = serverTrip.findParticipantByUserId(auth.user.id);
      if (myParticipant) {
        await this.sessions.save({
          tripId: serverTrip.id,
          participantId: myParticipant.id,
          token: auth.token,
          dirty: false,
          lastSyncedAt: this.clock.nowIso(),
        });
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('404')) {
        // Trip was created offline and not published yet
        await this.publishTrip(tripId);
        return;
      }
      throw err;
    }
  }

  async removeParticipant(tripId: string, participantId: string): Promise<void> {
    const auth = await this.authStore.get();
    if (!auth) throw new Error('Faça login para remover participantes.');

    const { trip: serverRecord } = await apiSyncClient.removeParticipant(
      auth.token,
      tripId,
      participantId
    );
    const updatedTrip = TripPersistenceMapper.toDomain(serverRecord);
    await this.repo.save(updatedTrip);
  }

  async syncAllPending(): Promise<void> {
    if (typeof navigator !== 'undefined' && !navigator.onLine) return;
    const auth = await this.authStore.get();
    if (!auth) return;

    const allSessions = await this.sessions.getAll();
    for (const s of allSessions) {
      if (s.dirty) {
        try {
          await this.syncTrip(s.tripId);
        } catch {
          // Keep dirty for next retry
        }
      }
    }
    try {
      await this.pullUserTrips();
    } catch {
      // Ignore transient network errors
    }
  }
}
