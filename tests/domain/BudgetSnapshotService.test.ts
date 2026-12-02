import { describe, expect, it } from 'vitest';
import { Money } from '../../src/domain/shared/Money.ts';
import { Expense } from '../../src/domain/trip/Expense.ts';
import { Participant } from '../../src/domain/trip/Participant.ts';
import { BudgetSnapshotService } from '../../src/domain/trip/services/BudgetSnapshotService.ts';
import { Trip } from '../../src/domain/trip/Trip.ts';

describe('BudgetSnapshotService', () => {
  const eu = Participant.create('p1', 'Eu', Money.fromBrl(1000));
  const amigo = Participant.create('p2', 'Amigo', Money.fromBrl(500));

  function makeTrip() {
    const trip = Trip.create({
      id: 't1',
      name: 'Floripa',
      startDate: '2026-08-01',
      endDate: '2026-08-05', // 5 days
      totalBudget: Money.fromBrl(1000), // R$ 200/day planned
      participants: [eu, amigo],
      createdAt: '2026-07-01T10:00:00Z',
    });

    trip.addExpense(
      Expense.create({
        id: 'e1',
        description: 'Almoço',
        amount: Money.fromBrl(100),
        category: 'alimentacao',
        date: '2026-08-01',
        paidByParticipantId: 'p1',
        splits: [{ participantId: 'p1', amount: Money.fromBrl(100) }],
      })
    );

    trip.addExpense(
      Expense.create({
        id: 'e2',
        description: 'Uber',
        amount: Money.fromBrl(50),
        category: 'transporte',
        date: '2026-08-02',
        paidByParticipantId: 'p1',
        splits: Expense.buildEqualSplits(Money.fromBrl(50), ['p1', 'p2']),
      })
    );

    return trip;
  }

  it('shouldCalculateRemainingDailyBudgetDeterministically_WhenMidTrip', () => {
    const trip = makeTrip();

    // As of day 2 (2026-08-02): elapsed = 2 days, remaining = 4 days (Aug 2..5 inclusive)
    const snapshot = BudgetSnapshotService.compute(trip, '2026-08-02');

    expect(snapshot.totalSpent.cents).toBe(15000);
    expect(snapshot.remainingBudget.cents).toBe(85000);
    expect(snapshot.totalDays).toBe(5);
    expect(snapshot.elapsedDays).toBe(2);
    expect(snapshot.remainingDays).toBe(4);
    expect(snapshot.plannedDailyBudget.cents).toBe(20000);
    expect(snapshot.averageDailySpent.cents).toBe(7500);
    expect(snapshot.remainingDailyBudget.cents).toBe(21250);
    expect(snapshot.byCategory).toHaveLength(2);
    expect(snapshot.byCategory[0]?.category).toBe('alimentacao');
    expect(snapshot.byDay).toHaveLength(2);
  });

  it('shouldCalculateIndividualBudgetSnapshot_WhenParticipantIdProvided', () => {
    const trip = makeTrip();

    // Amigo only owes half of Uber (R$ 25,00) against personal budget R$ 500,00
    const amigoSnapshot = BudgetSnapshotService.compute(trip, '2026-08-02', 'p2');
    expect(amigoSnapshot.totalBudget.brl).toBe(500);
    expect(amigoSnapshot.totalSpent.brl).toBe(25);
    expect(amigoSnapshot.remainingBudget.brl).toBe(475);
  });

  it('shouldIgnoreSoftDeletedExpensesInSnapshot', () => {
    const trip = makeTrip();
    trip.softRemoveExpense('e1', '2026-08-02T14:00:00Z');

    const snapshot = BudgetSnapshotService.compute(trip, '2026-08-02');
    expect(snapshot.totalSpent.brl).toBe(50);
  });

  it('shouldHandlePreTripAndPostTripDatesDeterministically', () => {
    const trip = makeTrip();

    const beforeTrip = BudgetSnapshotService.compute(trip, '2026-07-20');
    expect(beforeTrip.elapsedDays).toBe(0);
    expect(beforeTrip.remainingDays).toBe(5);
    expect(beforeTrip.averageDailySpent.cents).toBe(0);

    const afterTrip = BudgetSnapshotService.compute(trip, '2026-08-10');
    expect(afterTrip.elapsedDays).toBe(5);
    expect(afterTrip.remainingDays).toBe(0);
    expect(afterTrip.remainingDailyBudget.cents).toBe(0);
  });

  it('shouldIncludePlannedExpensesInSnapshotTotals', () => {
    const trip = makeTrip();
    trip.addExpense(
      Expense.create({
        id: 'e3',
        description: 'Passeio de barco previsto',
        amount: Money.fromBrl(200),
        category: 'passeios',
        date: '2026-08-03',
        paidByParticipantId: 'p1',
        splits: [{ participantId: 'p1', amount: Money.fromBrl(200) }],
        status: 'planned',
      })
    );

    const snapshot = BudgetSnapshotService.compute(trip, '2026-08-02');
    expect(snapshot.totalSpent.brl).toBe(350);
    expect(snapshot.completedTotal.brl).toBe(150);
    expect(snapshot.plannedTotal.brl).toBe(200);
    expect(snapshot.completedPercentUsed).toBe(15);
    expect(snapshot.plannedPercentUsed).toBe(20);
  });

  it('shouldExcludeSoloSelfPaidExpenses_WhenSharedOnlyIsTrue', () => {
    const trip = makeTrip();

    // e1 (Almoço R$ 100) is solo paid by p1 for p1; e2 (Uber R$ 50) is shared p1+p2
    const groupSnapshot = BudgetSnapshotService.compute(trip, '2026-08-02', undefined, true);
    expect(groupSnapshot.totalSpent.brl).toBe(50);
    expect(groupSnapshot.sharedExpenseCount).toBe(1);
    expect(groupSnapshot.averagePerParticipant.brl).toBe(25);
    expect(groupSnapshot.payerBreakdown[0]?.name).toBe('Eu');
  });
});
