import { describe, expect, it } from 'vitest';
import { HttpError, TripSyncService } from '../src/application/TripSyncService.js';
import { openSqliteDatabase } from '../src/infra/sqlite/SqliteDatabase.js';
import { SqliteTripRepository } from '../src/infra/sqlite/SqliteTripRepository.js';

describe('TripSyncService (SQLite)', () => {
  function setup() {
    const db = openSqliteDatabase(':memory:');
    const repo = new SqliteTripRepository(db);
    return new TripSyncService(repo, 'test-secret');
  }

  it('shouldPublishJoinVerifyPinAndMergeOfflineExpensesLWW', () => {
    const service = setup();

    const { trip } = service.publishTrip({
      trip: {
        id: 't1',
        inviteCode: 'RIO-1234',
        name: 'Rio',
        startDate: '2026-12-10',
        endDate: '2026-12-15',
        totalBudgetCents: 200000,
        participants: [
          { id: 'p1', name: 'Ana', personalBudgetCents: 200000, hasPin: true },
          { id: 'p2', name: 'Bruno', personalBudgetCents: 150000, hasPin: false },
        ],
        expenses: [],
        version: 1,
        createdAt: '2026-12-01T10:00:00Z',
      },
      creatorParticipantId: 'p1',
      creatorPin: '1234',
    });

    expect(service.lookupByInviteCode('rio-1234').id).toBe(trip.id);

    // Bruno sets PIN on first login
    const brunoAuth = service.authenticateProfile({
      tripId: 't1',
      participantId: 'p2',
      pin: '5678',
    });
    expect(brunoAuth.token).toBeTruthy();

    // Wrong PIN fails
    expect(() =>
      service.authenticateProfile({
        tripId: 't1',
        participantId: 'p2',
        pin: '0000',
      })
    ).toThrow(HttpError);

    // Sync offline expenses from Ana and Bruno
    const merged = service.syncTrip({
      tripId: 't1',
      participants: trip.participants,
      expenses: [
        {
          id: 'e1',
          description: 'Uber',
          amountCents: 4000,
          category: 'transporte',
          date: '2026-12-10',
          paidByParticipantId: 'p1',
          createdByParticipantId: 'p1',
          splits: [
            { participantId: 'p1', amountCents: 2000 },
            { participantId: 'p2', amountCents: 2000 },
          ],
          note: '',
          updatedAt: '2026-12-10T12:00:00Z',
          deletedAt: null,
        },
      ],
    });

    expect(merged.expenses).toHaveLength(1);
    expect(merged.expenses[0]?.description).toBe('Uber');
  });
});
