import { describe, expect, it } from 'vitest';
import { NotFoundError, ValidationError } from '../../src/domain/shared/DomainError.ts';
import { Money } from '../../src/domain/shared/Money.ts';
import { Expense } from '../../src/domain/trip/Expense.ts';
import { Participant } from '../../src/domain/trip/Participant.ts';
import { Trip } from '../../src/domain/trip/Trip.ts';

describe('Trip Aggregate', () => {
  const ana = Participant.create('p1', 'Ana');
  const bruno = Participant.create('p2', 'Bruno');

  it('shouldCreateValidTripWithVersionOne', () => {
    const trip = Trip.create({
      id: 't1',
      name: 'Férias em Gramado',
      startDate: '2026-07-01',
      endDate: '2026-07-05',
      totalBudget: Money.fromBrl(3000),
      participants: [ana, bruno],
      createdAt: '2026-06-01T10:00:00Z',
    });

    expect(trip.version).toBe(1);
    expect(trip.expenses).toHaveLength(0);
    expect(trip.participants).toHaveLength(2);
  });

  it('shouldRejectCreation_WhenEndDateIsPriorToStartDate', () => {
    expect(() =>
      Trip.create({
        id: 't1',
        name: 'Viagem Inválida',
        startDate: '2026-07-10',
        endDate: '2026-07-05',
        totalBudget: Money.fromBrl(1000),
        participants: [ana],
        createdAt: '2026-06-01T10:00:00Z',
      })
    ).toThrow(ValidationError);
  });

  it('shouldRejectExpense_WhenPayerIsNotATripParticipant', () => {
    const trip = Trip.create({
      id: 't1',
      name: 'Rio',
      startDate: '2026-07-01',
      endDate: '2026-07-03',
      totalBudget: Money.fromBrl(1500),
      participants: [ana],
      createdAt: '2026-06-01T10:00:00Z',
    });

    const expense = Expense.create({
      id: 'e1',
      description: 'Jantar',
      amount: Money.fromBrl(120),
      category: 'alimentacao',
      date: '2026-07-01',
      paidByParticipantId: 'unknown',
      splits: [{ participantId: 'p1', amount: Money.fromBrl(120) }],
    });

    expect(() => trip.addExpense(expense)).toThrow(ValidationError);
  });

  it('shouldThrowNotFound_WhenRemovingNonExistentExpense', () => {
    const trip = Trip.create({
      id: 't1',
      name: 'Rio',
      startDate: '2026-07-01',
      endDate: '2026-07-03',
      totalBudget: Money.fromBrl(1500),
      participants: [ana],
      createdAt: '2026-06-01T10:00:00Z',
    });

    expect(() => trip.removeExpense('missing')).toThrow(NotFoundError);
  });

  it('shouldResolveSyncConflictsUsingLastWriteWins', () => {
    const trip = Trip.create({
      id: 't1',
      name: 'Rio',
      startDate: '2026-07-01',
      endDate: '2026-07-03',
      totalBudget: Money.fromBrl(1500),
      participants: [ana, bruno],
      createdAt: '2026-06-01T10:00:00Z',
    });

    trip.addExpense(
      Expense.create({
        id: 'e1',
        description: 'Almoço',
        amount: Money.fromBrl(80),
        category: 'alimentacao',
        date: '2026-07-01',
        paidByParticipantId: 'p1',
        splits: [{ participantId: 'p1', amount: Money.fromBrl(80) }],
        updatedAt: '2026-07-01T12:00:00Z',
      })
    );

    const newerEdit = Expense.create({
      id: 'e1',
      description: 'Almoço atualizado',
      amount: Money.fromBrl(95),
      category: 'alimentacao',
      date: '2026-07-01',
      paidByParticipantId: 'p1',
      splits: [{ participantId: 'p1', amount: Money.fromBrl(95) }],
      updatedAt: '2026-07-01T13:00:00Z',
    });

    trip.mergeFromSync([], [newerEdit]);
    expect(trip.activeExpenses[0]?.description).toBe('Almoço atualizado');
    expect(trip.activeExpenses[0]?.amount.brl).toBe(95);
  });

  it('shouldAllowOnlyAdminToRemoveMemberWithoutActiveExpenses', () => {
    const admin = Participant.create('p1', 'Ana', Money.zero(), {
      userId: 'u1',
      username: '@ana',
      role: 'admin',
    });
    const member = Participant.create('p2', 'Bruno', Money.zero(), {
      userId: 'u2',
      username: '@bruno',
      role: 'member',
    });

    const trip = Trip.create({
      id: 't1',
      adminUserId: 'u1',
      name: 'Rio',
      startDate: '2026-07-01',
      endDate: '2026-07-03',
      totalBudget: Money.fromBrl(1500),
      participants: [admin, member],
      createdAt: '2026-06-01T10:00:00Z',
    });

    expect(() => trip.removeParticipant('p2', 'u2')).toThrow(ValidationError);

    trip.removeParticipant('p2', 'u1');
    expect(trip.participants).toHaveLength(1);
  });
});
