import { Clock, IsoDate } from '../../domain/shared/Clock.ts';
import { ConcurrencyError, NotFoundError, ValidationError } from '../../domain/shared/DomainError.ts';
import { Money } from '../../domain/shared/Money.ts';
import { ExpenseCategory, getCategoryMeta } from '../../domain/trip/Category.ts';
import { Expense, ExpenseSplit, ExpenseStatus } from '../../domain/trip/Expense.ts';
import { Participant } from '../../domain/trip/Participant.ts';
import { Settlement } from '../../domain/trip/Settlement.ts';
import {
  BudgetSnapshotService,
  TripBudgetSnapshot,
} from '../../domain/trip/services/BudgetSnapshotService.ts';
import {
  DebtSettlementService,
  TripSettlementReport,
} from '../../domain/trip/services/DebtSettlementService.ts';
import { Trip } from '../../domain/trip/Trip.ts';
import { TripRepository } from '../../domain/trip/TripRepository.ts';

export type IdGenerator = () => string;

export interface CreateTripInput {
  name: string;
  startDate: IsoDate;
  endDate: IsoDate;
  totalBudgetBrl: number;
  participantNames: string[];
  adminUser?: { userId: string; username: string; name: string };
}

export class CreateTripUseCase {
  constructor(
    private readonly repo: TripRepository,
    private readonly clock: Clock,
    private readonly nextId: IdGenerator
  ) {}

  async execute(input: CreateTripInput): Promise<Trip> {
    const names = input.participantNames.map((n) => n.trim()).filter(Boolean);
    const defaultBudget = Money.fromBrl(input.totalBudgetBrl);

    const participants: Participant[] = [];
    if (input.adminUser) {
      participants.push(
        Participant.create(this.nextId(), input.adminUser.name, defaultBudget, {
          userId: input.adminUser.userId,
          username: input.adminUser.username,
          role: 'admin',
        })
      );
      for (const extraName of names) {
        if (extraName.toLowerCase() !== input.adminUser.name.toLowerCase()) {
          participants.push(Participant.create(this.nextId(), extraName, defaultBudget));
        }
      }
    } else if (names.length > 0) {
      names.forEach((name, idx) =>
        participants.push(
          Participant.create(this.nextId(), name, defaultBudget, {
            role: idx === 0 ? 'admin' : 'member',
          })
        )
      );
    } else {
      participants.push(Participant.create(this.nextId(), 'Eu', defaultBudget, { role: 'admin' }));
    }

    const id = this.nextId();
    const prefix = input.name
      .replace(/[^a-zA-Z]/g, '')
      .slice(0, 3)
      .toUpperCase()
      .padEnd(3, 'V');
    const suffix = id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase();

    const trip = Trip.create({
      id,
      inviteCode: `${prefix}-${suffix}`,
      adminUserId: input.adminUser?.userId,
      name: input.name,
      startDate: input.startDate,
      endDate: input.endDate,
      totalBudget: defaultBudget,
      participants,
      createdAt: this.clock.nowIso(),
    });

    await this.repo.save(trip);
    return trip;
  }
}

export interface UpdateTripInput {
  tripId: string;
  expectedVersion: number;
  name: string;
  startDate: IsoDate;
  endDate: IsoDate;
  totalBudgetBrl: number;
}

export class UpdateTripUseCase {
  constructor(private readonly repo: TripRepository) {}

  async execute(input: UpdateTripInput): Promise<Trip> {
    const trip = await loadTripOrThrow(this.repo, input.tripId, input.expectedVersion);
    trip.updateDetails({
      name: input.name,
      startDate: input.startDate,
      endDate: input.endDate,
      totalBudget: Money.fromBrl(input.totalBudgetBrl),
    });
    trip.bumpVersion();
    await this.repo.save(trip, input.expectedVersion);
    return trip;
  }
}

export class DeleteTripUseCase {
  constructor(private readonly repo: TripRepository) {}

  async execute(tripId: string): Promise<void> {
    await this.repo.delete(tripId);
  }
}

export interface AddExpenseInput {
  tripId: string;
  expectedVersion: number;
  description: string;
  amountBrl: number;
  category: ExpenseCategory;
  date: IsoDate;
  paidByParticipantId: string;
  createdByParticipantId?: string;
  splitMode: 'equal' | 'exact';
  splitParticipantIds?: string[];
  exactSplitsBrl?: Array<{ participantId: string; amountBrl: number }>;
  status?: ExpenseStatus;
  note?: string;
}

export class AddExpenseUseCase {
  constructor(
    private readonly repo: TripRepository,
    private readonly nextId: IdGenerator,
    private readonly clock: Clock
  ) {}

  async execute(input: AddExpenseInput): Promise<Trip> {
    const trip = await loadTripOrThrow(this.repo, input.tripId, input.expectedVersion);
    const amount = Money.fromBrl(input.amountBrl);
    const splits = buildSplits(trip, amount, input);

    const expense = Expense.create({
      id: this.nextId(),
      description: input.description,
      amount,
      category: input.category,
      date: input.date,
      paidByParticipantId: input.paidByParticipantId,
      createdByParticipantId: input.createdByParticipantId ?? input.paidByParticipantId,
      splits,
      status: input.status ?? 'completed',
      note: input.note,
      updatedAt: this.clock.nowIso(),
    });

    trip.addExpense(expense);
    trip.bumpVersion();
    await this.repo.save(trip, input.expectedVersion);
    return trip;
  }
}

export interface UpdateExpenseInput extends AddExpenseInput {
  expenseId: string;
}

export class UpdateExpenseUseCase {
  constructor(
    private readonly repo: TripRepository,
    private readonly clock: Clock
  ) {}

  async execute(input: UpdateExpenseInput): Promise<Trip> {
    const trip = await loadTripOrThrow(this.repo, input.tripId, input.expectedVersion);
    const amount = Money.fromBrl(input.amountBrl);
    const splits = buildSplits(trip, amount, input);

    const updated = Expense.create({
      id: input.expenseId,
      description: input.description,
      amount,
      category: input.category,
      date: input.date,
      paidByParticipantId: input.paidByParticipantId,
      createdByParticipantId: input.createdByParticipantId ?? input.paidByParticipantId,
      splits,
      status: input.status ?? 'completed',
      note: input.note,
      updatedAt: this.clock.nowIso(),
    });

    trip.updateExpense(updated);
    trip.bumpVersion();
    await this.repo.save(trip, input.expectedVersion);
    return trip;
  }
}

export class DeleteExpenseUseCase {
  constructor(
    private readonly repo: TripRepository,
    private readonly clock: Clock
  ) {}

  async execute(input: {
    tripId: string;
    expenseId: string;
    expectedVersion: number;
  }): Promise<Trip> {
    const trip = await loadTripOrThrow(this.repo, input.tripId, input.expectedVersion);
    trip.softRemoveExpense(input.expenseId, this.clock.nowIso());
    trip.bumpVersion();
    await this.repo.save(trip, input.expectedVersion);
    return trip;
  }
}

export interface RecordSettlementInput {
  tripId: string;
  expectedVersion: number;
  fromParticipantId: string;
  toParticipantId: string;
  amountBrl: number;
  date: IsoDate;
  relatedExpenseId?: string | null;
  note?: string;
  createdByParticipantId?: string;
}

export class RecordSettlementUseCase {
  constructor(
    private readonly repo: TripRepository,
    private readonly nextId: IdGenerator,
    private readonly clock: Clock
  ) {}

  async execute(input: RecordSettlementInput): Promise<Trip> {
    const trip = await loadTripOrThrow(this.repo, input.tripId, input.expectedVersion);
    const settlement = Settlement.create({
      id: this.nextId(),
      fromParticipantId: input.fromParticipantId,
      toParticipantId: input.toParticipantId,
      amount: Money.fromBrl(input.amountBrl),
      date: input.date,
      relatedExpenseId: input.relatedExpenseId,
      note: input.note,
      createdByParticipantId: input.createdByParticipantId ?? input.toParticipantId,
      updatedAt: this.clock.nowIso(),
    });
    trip.addSettlement(settlement);
    trip.bumpVersion();
    await this.repo.save(trip, input.expectedVersion);
    return trip;
  }
}

export class DeleteSettlementUseCase {
  constructor(
    private readonly repo: TripRepository,
    private readonly clock: Clock
  ) {}

  async execute(input: {
    tripId: string;
    settlementId: string;
    expectedVersion: number;
  }): Promise<Trip> {
    const trip = await loadTripOrThrow(this.repo, input.tripId, input.expectedVersion);
    trip.softRemoveSettlement(input.settlementId, this.clock.nowIso());
    trip.bumpVersion();
    await this.repo.save(trip, input.expectedVersion);
    return trip;
  }
}

export class AddParticipantUseCase {
  constructor(
    private readonly repo: TripRepository,
    private readonly nextId: IdGenerator
  ) {}

  async execute(input: {
    tripId: string;
    expectedVersion: number;
    name: string;
    personalBudgetBrl?: number;
  }): Promise<Trip> {
    const trip = await loadTripOrThrow(this.repo, input.tripId, input.expectedVersion);
    const budget = Money.fromBrl(input.personalBudgetBrl ?? trip.totalBudget.brl);
    trip.addParticipant(Participant.create(this.nextId(), input.name, budget));
    trip.bumpVersion();
    await this.repo.save(trip, input.expectedVersion);
    return trip;
  }
}

export class RemoveParticipantUseCase {
  constructor(private readonly repo: TripRepository) {}

  async execute(input: {
    tripId: string;
    expectedVersion: number;
    participantId: string;
    requesterUserId: string;
  }): Promise<Trip> {
    const trip = await loadTripOrThrow(this.repo, input.tripId, input.expectedVersion);
    trip.removeParticipant(input.participantId, input.requesterUserId);
    trip.bumpVersion();
    await this.repo.save(trip, input.expectedVersion);
    return trip;
  }
}

export class UpdateParticipantBudgetUseCase {
  constructor(private readonly repo: TripRepository) {}

  async execute(input: {
    tripId: string;
    expectedVersion: number;
    participantId: string;
    personalBudgetBrl: number;
  }): Promise<Trip> {
    const trip = await loadTripOrThrow(this.repo, input.tripId, input.expectedVersion);
    trip.updateParticipantBudget(input.participantId, Money.fromBrl(input.personalBudgetBrl));
    trip.bumpVersion();
    await this.repo.save(trip, input.expectedVersion);
    return trip;
  }
}

export interface TripDashboardOutput {
  trip: Trip;
  snapshot: TripBudgetSnapshot;
  groupSnapshot: TripBudgetSnapshot;
  settlements: TripSettlementReport;
}

export class GetTripDashboardUseCase {
  constructor(
    private readonly repo: TripRepository,
    private readonly clock: Clock
  ) {}

  async execute(tripId: string, participantId?: string): Promise<TripDashboardOutput> {
    const trip = await this.repo.findById(tripId);
    if (!trip) {
      throw new NotFoundError('Viagem não encontrada.');
    }
    const today = this.clock.today();
    const groupSnapshot = BudgetSnapshotService.compute(trip, today, undefined, true);
    const snapshot = participantId
      ? BudgetSnapshotService.compute(trip, today, participantId)
      : groupSnapshot;
    const settlements = DebtSettlementService.calculate(trip);
    return { trip, snapshot, groupSnapshot, settlements };
  }
}

export class ListTripsUseCase {
  constructor(
    private readonly repo: TripRepository,
    private readonly clock: Clock
  ) {}

  async execute(userId?: string): Promise<Array<{ trip: Trip; snapshot: TripBudgetSnapshot }>> {
    const trips = await this.repo.findAll();
    const today = this.clock.today();
    return trips
      .sort((a, b) => (a.startDate < b.startDate ? 1 : -1))
      .map((trip) => {
        const myParticipant = userId ? trip.findParticipantByUserId(userId) : undefined;
        return {
          trip,
          snapshot: BudgetSnapshotService.compute(trip, today, myParticipant?.id),
        };
      });
  }
}

export class ExportTripCsvUseCase {
  constructor(private readonly repo: TripRepository) {}

  async execute(tripId: string): Promise<{ filename: string; content: string }> {
    const trip = await this.repo.findById(tripId);
    if (!trip) {
      throw new NotFoundError('Viagem não encontrada.');
    }

    const participantById = new Map(trip.participants.map((p) => [p.id, p.name]));
    const header = [
      'Data',
      'Descrição',
      'Categoria',
      'Valor (R$)',
      'Pago por',
      'Dividido entre',
      'Observação',
    ].join(';');

    const rows = [...trip.activeExpenses]
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
      .map((e) => {
        const payer = participantById.get(e.paidByParticipantId) ?? '';
        const splitNames = e.splits
          .map((s) => `${participantById.get(s.participantId) ?? ''} (${s.amount.formatBrl()})`)
          .join(', ');
        const brlValue = e.amount.brl.toFixed(2).replace('.', ',');
        return [
          e.date,
          escapeCsv(e.description),
          escapeCsv(getCategoryMeta(e.category).label),
          brlValue,
          escapeCsv(payer),
          escapeCsv(splitNames),
          escapeCsv(e.note),
        ].join(';');
      });

    const slug = trip.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    return {
      filename: `gastos-${slug || 'viagem'}.csv`,
      content: '\uFEFF' + [header, ...rows].join('\r\n'),
    };
  }
}

async function loadTripOrThrow(
  repo: TripRepository,
  tripId: string,
  expectedVersion: number
): Promise<Trip> {
  const trip = await repo.findById(tripId);
  if (!trip) {
    throw new NotFoundError('Viagem não encontrada.');
  }
  // Moment 1 OCC (Law 5): Fail-fast version check in application layer
  if (trip.version !== expectedVersion) {
    throw new ConcurrencyError(
      'Esta viagem foi alterada em outro momento. Recarregue antes de salvar.'
    );
  }
  return trip;
}

function buildSplits(
  trip: Trip,
  amount: Money,
  input: Pick<AddExpenseInput, 'splitMode' | 'splitParticipantIds' | 'exactSplitsBrl'>
): ExpenseSplit[] {
  if (input.splitMode === 'equal') {
    const ids =
      input.splitParticipantIds && input.splitParticipantIds.length > 0
        ? input.splitParticipantIds
        : trip.participants.map((p) => p.id);
    return Expense.buildEqualSplits(amount, ids);
  }

  if (!input.exactSplitsBrl || input.exactSplitsBrl.length === 0) {
    throw new ValidationError('Informe os valores da divisão exata.');
  }

  return input.exactSplitsBrl.map((item) => ({
    participantId: item.participantId,
    amount: Money.fromBrl(item.amountBrl),
  }));
}

function escapeCsv(value: string): string {
  const clean = value.replace(/"/g, '""');
  return `"${clean}"`;
}
