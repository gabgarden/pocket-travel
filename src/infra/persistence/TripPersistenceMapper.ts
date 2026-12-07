import { Money } from '../../domain/shared/Money.ts';
import { ExpenseCategory } from '../../domain/trip/Category.ts';
import { Expense, ExpenseStatus } from '../../domain/trip/Expense.ts';
import { Participant, ParticipantRole } from '../../domain/trip/Participant.ts';
import { Settlement } from '../../domain/trip/Settlement.ts';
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
  status?: ExpenseStatus;
  note: string;
  updatedAt?: string;
  deletedAt?: string | null;
}

export interface PersistedSettlement {
  id: string;
  fromParticipantId: string;
  toParticipantId: string;
  amountCents: number;
  date: string;
  relatedExpenseId?: string | null;
  note: string;
  createdByParticipantId?: string;
  updatedAt?: string;
  deletedAt?: string | null;
}

export interface PersistedParticipant {
  id: string;
  userId?: string;
  username?: string;
  name: string;
  role?: ParticipantRole;
  personalBudgetCents?: number;
}

export interface PersistedTripRecord {
  id: string;
  inviteCode?: string;
  adminUserId?: string;
  name: string;
  startDate: string;
  endDate: string;
  totalBudgetCents: number;
  participants: PersistedParticipant[];
  expenses: PersistedExpense[];
  settlements?: PersistedSettlement[];
  version: number;
  createdAt: string;
}

export class TripPersistenceMapper {
  static toRecord(trip: Trip): PersistedTripRecord {
    return {
      id: trip.id,
      inviteCode: trip.inviteCode,
      adminUserId: trip.adminUserId,
      name: trip.name,
      startDate: trip.startDate,
      endDate: trip.endDate,
      totalBudgetCents: trip.totalBudget.cents,
      participants: trip.participants.map((p) => ({
        id: p.id,
        userId: p.userId,
        username: p.username,
        name: p.name,
        role: p.role,
        personalBudgetCents: p.personalBudget.cents,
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
        status: e.status,
        note: e.note,
        updatedAt: e.updatedAt,
        deletedAt: e.deletedAt,
      })),
      settlements: trip.settlements.map((s) => ({
        id: s.id,
        fromParticipantId: s.fromParticipantId,
        toParticipantId: s.toParticipantId,
        amountCents: s.amount.cents,
        date: s.date,
        relatedExpenseId: s.relatedExpenseId,
        note: s.note,
        createdByParticipantId: s.createdByParticipantId,
        updatedAt: s.updatedAt,
        deletedAt: s.deletedAt,
      })),
      version: trip.version,
      createdAt: trip.createdAt,
    };
  }

  static toDomain(record: PersistedTripRecord): Trip {
    const participants = record.participants.map((p) =>
      Participant.reconstitute({
        id: p.id,
        userId: p.userId,
        username: p.username,
        name: p.name,
        role: p.role ?? 'member',
        personalBudget: Money.fromCents(p.personalBudgetCents ?? 0),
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
        status: e.status ?? 'completed',
        note: e.note,
        updatedAt: e.updatedAt,
        deletedAt: e.deletedAt ?? null,
      })
    );

    const settlements = (record.settlements ?? []).map((s) =>
      Settlement.reconstitute({
        id: s.id,
        fromParticipantId: s.fromParticipantId,
        toParticipantId: s.toParticipantId,
        amount: Money.fromCents(s.amountCents),
        date: s.date,
        relatedExpenseId: s.relatedExpenseId ?? null,
        note: s.note,
        createdByParticipantId: s.createdByParticipantId ?? s.toParticipantId,
        updatedAt: s.updatedAt,
        deletedAt: s.deletedAt ?? null,
      })
    );

    return Trip.reconstitute({
      id: record.id,
      inviteCode: record.inviteCode,
      adminUserId: record.adminUserId,
      name: record.name,
      startDate: record.startDate,
      endDate: record.endDate,
      totalBudget: Money.fromCents(record.totalBudgetCents),
      participants,
      expenses,
      settlements,
      version: record.version,
      createdAt: record.createdAt,
    });
  }
}
