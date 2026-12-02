import { describe, expect, it } from 'vitest';
import { Money } from '../../src/domain/shared/Money.ts';
import { Expense } from '../../src/domain/trip/Expense.ts';
import { Participant } from '../../src/domain/trip/Participant.ts';
import { DebtSettlementService } from '../../src/domain/trip/services/DebtSettlementService.ts';
import { Trip } from '../../src/domain/trip/Trip.ts';

describe('DebtSettlementService', () => {
  it('shouldMinimizeTransfers_WhenThreeParticipantsHaveMixedExpenses', () => {
    const ana = Participant.create('p1', 'Ana');
    const bruno = Participant.create('p2', 'Bruno');
    const carla = Participant.create('p3', 'Carla');

    const trip = Trip.create({
      id: 't1',
      name: 'Búzios',
      startDate: '2026-09-01',
      endDate: '2026-09-04',
      totalBudget: Money.fromBrl(2000),
      participants: [ana, bruno, carla],
      createdAt: '2026-08-01T10:00:00Z',
    });

    // Ana pays R$ 300 split equally (100 each) -> Ana +200, Bruno -100, Carla -100
    trip.addExpense(
      Expense.create({
        id: 'e1',
        description: 'Pousada',
        amount: Money.fromBrl(300),
        category: 'hospedagem',
        date: '2026-09-01',
        paidByParticipantId: 'p1',
        splits: Expense.buildEqualSplits(Money.fromBrl(300), ['p1', 'p2', 'p3']),
      })
    );

    // Bruno pays R$ 150 split equally (50 each) -> Ana +150, Bruno 0, Carla -150
    trip.addExpense(
      Expense.create({
        id: 'e2',
        description: 'Jantar',
        amount: Money.fromBrl(150),
        category: 'alimentacao',
        date: '2026-09-02',
        paidByParticipantId: 'p2',
        splits: Expense.buildEqualSplits(Money.fromBrl(150), ['p1', 'p2', 'p3']),
      })
    );

    const report = DebtSettlementService.calculate(trip);

    expect(report.transfers).toHaveLength(1);
    expect(report.transfers[0]).toMatchObject({
      fromParticipantId: 'p3',
      toParticipantId: 'p1',
    });
    expect(report.transfers[0]?.amount.cents).toBe(15000);
  });
});
