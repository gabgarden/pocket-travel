import { IsoDate } from '../../shared/Clock.ts';
import { Money } from '../../shared/Money.ts';
import { Trip } from '../Trip.ts';

export interface ParticipantBalance {
  readonly participantId: string;
  readonly name: string;
  readonly totalPaid: Money;
  readonly totalOwed: Money;
  readonly settledSent: Money;
  readonly settledReceived: Money;
  readonly netBalance: Money; // positive = should receive, negative = should pay
}

export interface TransferBreakdownItem {
  readonly id: string;
  readonly date: IsoDate | null;
  readonly description: string;
  readonly amount: Money; // positive = from owes to; negative = offset (to owes from or already settled)
  readonly kind: 'expense_owed' | 'expense_offset' | 'settlement_offset' | 'group_compensation';
}

export interface SettlementTransfer {
  readonly fromParticipantId: string;
  readonly fromName: string;
  readonly toParticipantId: string;
  readonly toName: string;
  readonly amount: Money;
  readonly breakdown: readonly TransferBreakdownItem[];
}

export interface TripSettlementReport {
  readonly balances: readonly ParticipantBalance[];
  readonly transfers: readonly SettlementTransfer[];
}

export class DebtSettlementService {
  static calculate(trip: Trip): TripSettlementReport {
    const paidCents = new Map<string, number>();
    const owedCents = new Map<string, number>();
    const settledSentCents = new Map<string, number>();
    const settledReceivedCents = new Map<string, number>();

    for (const p of trip.participants) {
      paidCents.set(p.id, 0);
      owedCents.set(p.id, 0);
      settledSentCents.set(p.id, 0);
      settledReceivedCents.set(p.id, 0);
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

    for (const settlement of trip.activeSettlements) {
      settledSentCents.set(
        settlement.fromParticipantId,
        (settledSentCents.get(settlement.fromParticipantId) ?? 0) + settlement.amount.cents
      );
      settledReceivedCents.set(
        settlement.toParticipantId,
        (settledReceivedCents.get(settlement.toParticipantId) ?? 0) + settlement.amount.cents
      );
    }

    const balances: ParticipantBalance[] = trip.participants.map((p) => {
      const paid = paidCents.get(p.id) ?? 0;
      const owed = owedCents.get(p.id) ?? 0;
      const sent = settledSentCents.get(p.id) ?? 0;
      const received = settledReceivedCents.get(p.id) ?? 0;
      return {
        participantId: p.id,
        name: p.name,
        totalPaid: Money.fromCents(paid),
        totalOwed: Money.fromCents(owed),
        settledSent: Money.fromCents(sent),
        settledReceived: Money.fromCents(received),
        netBalance: Money.fromCents(paid - owed + sent - received),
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
        const breakdown = buildPairBreakdown(trip, debtor.id, creditor.id);
        const directCents = breakdown.reduce((sum, item) => sum + item.amount.cents, 0);
        const compensationCents = transferCents - directCents;

        if (compensationCents !== 0) {
          breakdown.push({
            id: `comp-${debtor.id}-${creditor.id}`,
            date: null,
            description: 'Compensação com terceiros no grupo',
            amount: Money.fromCents(compensationCents),
            kind: 'group_compensation',
          });
        }

        transfers.push({
          fromParticipantId: debtor.id,
          fromName: debtor.name,
          toParticipantId: creditor.id,
          toName: creditor.name,
          amount: Money.fromCents(transferCents),
          breakdown,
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

function buildPairBreakdown(
  trip: Trip,
  fromId: string,
  toId: string
): TransferBreakdownItem[] {
  const items: TransferBreakdownItem[] = [];

  for (const expense of trip.activeExpenses) {
    if (expense.isPlanned()) continue;

    // Creditor (toId) paid, Debtor (fromId) has a share -> positive owed
    if (expense.paidByParticipantId === toId) {
      const share = expense.getShareForParticipant(fromId);
      if (share.isPositive()) {
        items.push({
          id: expense.id,
          date: expense.date,
          description: expense.description,
          amount: share,
          kind: 'expense_owed',
        });
      }
    }

    // Debtor (fromId) paid, Creditor (toId) has a share -> offset
    if (expense.paidByParticipantId === fromId) {
      const share = expense.getShareForParticipant(toId);
      if (share.isPositive()) {
        items.push({
          id: expense.id,
          date: expense.date,
          description: expense.description,
          amount: Money.fromCents(-share.cents),
          kind: 'expense_offset',
        });
      }
    }
  }

  for (const s of trip.activeSettlements) {
    if (s.fromParticipantId === fromId && s.toParticipantId === toId) {
      items.push({
        id: s.id,
        date: s.date,
        description: s.note ? `Acerto (${s.note})` : 'Acerto realizado',
        amount: Money.fromCents(-s.amount.cents),
        kind: 'settlement_offset',
      });
    } else if (s.fromParticipantId === toId && s.toParticipantId === fromId) {
      items.push({
        id: s.id,
        date: s.date,
        description: s.note ? `Acerto recebido (${s.note})` : 'Acerto recebido',
        amount: s.amount,
        kind: 'settlement_offset',
      });
    }
  }

  return items.sort((a, b) => {
    if (!a.date || !b.date) return 0;
    return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
  });
}
