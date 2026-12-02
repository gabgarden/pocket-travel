import { describe, expect, it } from 'vitest';
import { HttpError, TripSyncService } from '../src/application/TripSyncService.js';
import { verifyUserToken } from '../src/infra/security/pinCrypto.js';
import { openSqliteDatabase } from '../src/infra/sqlite/SqliteDatabase.js';
import { SqliteTripRepository } from '../src/infra/sqlite/SqliteTripRepository.js';

describe('TripSyncService v3 (@username + Admin)', () => {
  const SECRET = 'test-secret';

  function setup() {
    const db = openSqliteDatabase(':memory:');
    const repo = new SqliteTripRepository(db);
    return new TripSyncService(repo, SECRET);
  }

  it('shouldRegisterLoginJoinByCodeAndAllowOnlyAdminToRemoveMember', () => {
    const service = setup();

    const ana = service.registerUser({
      username: 'AnaClara',
      name: 'Ana Clara',
      password: '1234',
    });
    expect(ana.user.username).toBe('@anaclara');

    const bruno = service.registerUser({
      username: '@bruno',
      name: 'Bruno',
      password: 'abcd',
    });

    const anaClaims = verifyUserToken(ana.token, SECRET)!;
    const brunoClaims = verifyUserToken(bruno.token, SECRET)!;

    const trip = service.publishTrip(
      {
        id: 't1',
        inviteCode: 'RIO-1234',
        adminUserId: ana.user.id,
        name: 'Rio de Janeiro',
        startDate: '2026-12-10',
        endDate: '2026-12-15',
        totalBudgetCents: 200000,
        participants: [
          {
            id: 'p1',
            userId: ana.user.id,
            username: ana.user.username,
            name: ana.user.name,
            role: 'admin',
            personalBudgetCents: 200000,
          },
        ],
        expenses: [],
        version: 1,
        createdAt: '2026-12-01T10:00:00Z',
      },
      anaClaims
    );

    // Bruno joins with invite code using his already logged-in account
    const joined = service.joinByInviteCode({
      inviteCode: 'rio-1234',
      personalBudgetCents: 150000,
      user: brunoClaims,
    });
    expect(joined.participants).toHaveLength(2);
    const brunoParticipant = joined.participants.find((p) => p.userId === bruno.user.id)!;

    // Non-admin Bruno cannot remove Ana
    expect(() =>
      service.removeParticipant({
        tripId: trip.id,
        participantId: 'p1',
        requesterUserId: bruno.user.id,
      })
    ).toThrow(HttpError);

    // Admin Ana removes Bruno
    const afterRemove = service.removeParticipant({
      tripId: trip.id,
      participantId: brunoParticipant.id,
      requesterUserId: ana.user.id,
    });
    expect(afterRemove.participants).toHaveLength(1);
    expect(service.listUserTrips(bruno.user.id)).toHaveLength(0);
  });
});
