import { Money } from '../../domain/shared/Money.ts';
import { ExpenseCategory } from '../../domain/trip/Category.ts';
import { Expense } from '../../domain/trip/Expense.ts';
import { Participant } from '../../domain/trip/Participant.ts';
import { Trip } from '../../domain/trip/Trip.ts';

export interface PersistedExpenseSplit {
  participantId: string;
  amountCents: number;
}

export interface PersistedExpense {
  id: string;
  description: string;
  amountCents: number;
  category: ExpenseCategory;
  date: string;
  paidByParticipantId: string;
  createdByParticipantId?: string;
  splits: PersistedExpenseSplit[];
  note: string;
  updatedAt?: string;
  deletedAt?: string | null;
}

export interface PersistedParticipant {
  id: string;
  name: string;
  personalBudgetCents?: number;
  hasPin?: boolean;
}

export interface PersistedTripRecord {
  id: string;
  inviteCode?: string;
  name: string;
  startDate: string;
  endDate: string;
  totalBudgetCents: number;
  participants: PersistedParticipant[];
  expenses: PersistedExpense[];
  version: number;
  createdAt: string;
}

export class TripPersistenceMapper {
  static toRecord(trip: Trip): PersistedTripRecord {
    return {
      id: trip.id,
      inviteCode: trip.inviteCode,
      name: trip.name,
      startDate: trip.startDate,
      endDate: trip.endDate,
      totalBudgetCents: trip.totalBudget.cents,
      participants: trip.participants.map((p) => ({
        id: p.id,
        name: p.name,
        personalBudgetCents: p.personalBudget.cents,
        hasPin: p.hasPin,
      })),
      expenses: trip.expenses.map((e) => ({
        id: e.id,
        description: e.description,
        amountCents: e.amount.cents,
        category: e.category,
        date: e.date,
        paidByParticipantId: e.paidByParticipantId,
        createdByParticipantId: e.createdByParticipantId,
        splits: e.splits.map((s) => ({
          participantId: s.participantId,
          amountCents: s.amount.cents,
        })),
        note: e.note,
        updatedAt: e.updatedAt,
        deletedAt: e.deletedAt,
      })),
      version: trip.version,
      createdAt: trip.createdAt,
    };
  }

  static toDomain(record: PersistedTripRecord): Trip {
    const participants = record.participants.map((p) =>
      Participant.reconstitute({
        id: p.id,
        name: p.name,
        personalBudget: Money.fromCents(p.personalBudgetCents ?? 0),
        hasPin: p.hasPin ?? false,
      })
    );
    const expenses = record.expenses.map((e) =>
      Expense.reconstitute({
        id: e.id,
        description: e.description,
        amount: Money.fromCents(e.amountCents),
        category: e.category,
        date: e.date,
        paidByParticipantId: e.paidByParticipantId,
        createdByParticipantId: e.createdByParticipantId ?? e.paidByParticipantId,
        splits: e.splits.map((s) => ({
          participantId: s.participantId,
          amount: Money.fromCents(s.amountCents),
        })),
        note: e.note,
        updatedAt: e.updatedAt,
        deletedAt: e.deletedAt ?? null,
      })
    );

    return Trip.reconstitute({
      id: record.id,
      inviteCode: record.inviteCode,
      name: record.name,
      startDate: record.startDate,
      endDate: record.endDate,
      totalBudget: Money.fromCents(record.totalBudgetCents),
      participants,
      expenses,
      version: record.version,
      createdAt: record.createdAt,
    });
  }
}
