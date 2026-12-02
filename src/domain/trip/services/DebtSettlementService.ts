import { Money } from '../../shared/Money.ts';
import { Trip } from '../Trip.ts';

export interface ParticipantBalance {
  readonly participantId: string;
  readonly name: string;
  readonly totalPaid: Money;
  readonly totalOwed: Money;
  readonly netBalance: Money; // positive = should receive, negative = should pay
}

export interface SettlementTransfer {
  readonly fromParticipantId: string;
  readonly fromName: string;
  readonly toParticipantId: string;
  readonly toName: string;
  readonly amount: Money;
}

export interface TripSettlementReport {
  readonly balances: readonly ParticipantBalance[];
  readonly transfers: readonly SettlementTransfer[];
}

export class DebtSettlementService {
  static calculate(trip: Trip): TripSettlementReport {
    const paidCents = new Map<string, number>();
    const owedCents = new Map<string, number>();

    for (const p of trip.participants) {
      paidCents.set(p.id, 0);
      owedCents.set(p.id, 0);
    }

    for (const expense of trip.activeExpenses) {
      if (expense.isPlanned()) continue;
      paidCents.set(
        expense.paidByParticipantId,
        (paidCents.get(expense.paidByParticipantId) ?? 0) + expense.amount.cents
      );
      for (const split of expense.splits) {
        owedCents.set(
          split.participantId,
          (owedCents.get(split.participantId) ?? 0) + split.amount.cents
        );
      }
    }

    const balances: ParticipantBalance[] = trip.participants.map((p) => {
      const paid = paidCents.get(p.id) ?? 0;
      const owed = owedCents.get(p.id) ?? 0;
      return {
        participantId: p.id,
        name: p.name,
        totalPaid: Money.fromCents(paid),
        totalOwed: Money.fromCents(owed),
        netBalance: Money.fromCents(paid - owed),
      };
    });

    const debtors = balances
      .filter((b) => b.netBalance.cents < 0)
      .map((b) => ({ id: b.participantId, name: b.name, amount: -b.netBalance.cents }))
      .sort((a, b) => b.amount - a.amount);

    const creditors = balances
      .filter((b) => b.netBalance.cents > 0)
      .map((b) => ({ id: b.participantId, name: b.name, amount: b.netBalance.cents }))
      .sort((a, b) => b.amount - a.amount);

    const transfers: SettlementTransfer[] = [];
    let i = 0;
    let j = 0;

    while (i < debtors.length && j < creditors.length) {
      const debtor = debtors[i]!;
      const creditor = creditors[j]!;
      const transferCents = Math.min(debtor.amount, creditor.amount);

      if (transferCents > 0) {
        transfers.push({
          fromParticipantId: debtor.id,
          fromName: debtor.name,
          toParticipantId: creditor.id,
          toName: creditor.name,
          amount: Money.fromCents(transferCents),
        });
      }

      debtor.amount -= transferCents;
      creditor.amount -= transferCents;

      if (debtor.amount === 0) i++;
      if (creditor.amount === 0) j++;
    }

    return { balances, transfers };
  }
}
