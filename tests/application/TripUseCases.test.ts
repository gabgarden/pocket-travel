import { describe, expect, it } from 'vitest';
import { BackupTripsUseCase, RestoreTripsUseCase } from '../../src/application/trip/BackupUseCases.ts';
import {
  AddExpenseUseCase,
  CreateTripUseCase,
  DeleteExpenseUseCase,
  ExportTripCsvUseCase,
  GetTripDashboardUseCase,
} from '../../src/application/trip/TripUseCases.ts';
import { Clock, IsoDate } from '../../src/domain/shared/Clock.ts';
import { ConcurrencyError } from '../../src/domain/shared/DomainError.ts';
import { Trip } from '../../src/domain/trip/Trip.ts';
import { TripRepository } from '../../src/domain/trip/TripRepository.ts';
import {
  PersistedTripRecord,
  TripPersistenceMapper,
} from '../../src/infra/persistence/TripPersistenceMapper.ts';

class FakeClock implements Clock {
  constructor(private readonly fixedDate: IsoDate) {}
  today(): IsoDate {
    return this.fixedDate;
  }
  nowIso(): string {
    return `${this.fixedDate}T12:00:00.000Z`;
  }
}

class InMemoryTripRepository implements TripRepository {
  private readonly store = new Map<string, PersistedTripRecord>();

  async findAll(): Promise<Trip[]> {
    return Array.from(this.store.values()).map(TripPersistenceMapper.toDomain);
  }

  async findById(id: string): Promise<Trip | null> {
    const record = this.store.get(id);
    return record ? TripPersistenceMapper.toDomain(record) : null;
  }

  async save(trip: Trip, expectedVersion?: number): Promise<void> {
    const existing = this.store.get(trip.id);
    if (expectedVersion !== undefined && existing && existing.version !== expectedVersion) {
      throw new ConcurrencyError('Version mismatch');
    }
    this.store.set(trip.id, TripPersistenceMapper.toRecord(trip));
  }

  async delete(id: string): Promise<void> {
    this.store.delete(id);
  }

  async replaceAll(trips: Trip[]): Promise<void> {
    this.store.clear();
    for (const t of trips) {
      this.store.set(t.id, TripPersistenceMapper.toRecord(t));
    }
  }
}

describe('Trip Use Cases', () => {
  function setup() {
    let seq = 0;
    const nextId = () => `id-${++seq}`;
    const repo = new InMemoryTripRepository();
    const clock = new FakeClock('2026-10-02');
    return {
      repo,
      clock,
      createTrip: new CreateTripUseCase(repo, clock, nextId),
      addExpense: new AddExpenseUseCase(repo, nextId, clock),
      deleteExpense: new DeleteExpenseUseCase(repo, clock),
      getDashboard: new GetTripDashboardUseCase(repo, clock),
      exportCsv: new ExportTripCsvUseCase(repo),
      backup: new BackupTripsUseCase(repo, clock),
      restore: new RestoreTripsUseCase(repo),
    };
  }

  it('shouldCreateTripAddExpenseAndComputeDashboard', async () => {
    const ctx = setup();
    const trip = await ctx.createTrip.execute({
      name: 'Curitiba',
      startDate: '2026-10-01',
      endDate: '2026-10-04',
      totalBudgetBrl: 1200,
      participantNames: ['Ana', 'Bruno'],
    });

    const updated = await ctx.addExpense.execute({
      tripId: trip.id,
      expectedVersion: trip.version,
      description: 'Jantar no Batel',
      amountBrl: 200,
      category: 'alimentacao',
      date: '2026-10-02',
      paidByParticipantId: trip.participants[0]!.id,
      splitMode: 'equal',
    });

    expect(updated.version).toBe(2);

    const dashboard = await ctx.getDashboard.execute(trip.id);
    expect(dashboard.snapshot.totalSpent.brl).toBe(200);
    expect(dashboard.snapshot.remainingBudget.brl).toBe(1000);
    expect(dashboard.settlements.transfers).toHaveLength(1);
    expect(dashboard.settlements.transfers[0]?.amount.brl).toBe(100);
  });

  it('shouldThrowConcurrencyError_WhenExpectedVersionIsStale', async () => {
    const ctx = setup();
    const trip = await ctx.createTrip.execute({
      name: 'Salvador',
      startDate: '2026-10-01',
      endDate: '2026-10-05',
      totalBudgetBrl: 2000,
      participantNames: ['Eu'],
    });

    await ctx.addExpense.execute({
      tripId: trip.id,
      expectedVersion: 1,
      description: 'Táxi',
      amountBrl: 45,
      category: 'transporte',
      date: '2026-10-01',
      paidByParticipantId: trip.participants[0]!.id,
      splitMode: 'equal',
    });

    await expect(
      ctx.addExpense.execute({
        tripId: trip.id,
        expectedVersion: 1, // stale!
        description: 'Água',
        amountBrl: 10,
        category: 'alimentacao',
        date: '2026-10-01',
        paidByParticipantId: trip.participants[0]!.id,
        splitMode: 'equal',
      })
    ).rejects.toThrow(ConcurrencyError);
  });

  it('shouldExportCsvAndRoundtripBackupRestore', async () => {
    const ctx = setup();
    const trip = await ctx.createTrip.execute({
      name: 'Campos do Jordão',
      startDate: '2026-10-01',
      endDate: '2026-10-03',
      totalBudgetBrl: 1500,
      participantNames: ['Eu'],
    });

    await ctx.addExpense.execute({
      tripId: trip.id,
      expectedVersion: 1,
      description: 'Fondue',
      amountBrl: 180.5,
      category: 'alimentacao',
      date: '2026-10-01',
      paidByParticipantId: trip.participants[0]!.id,
      splitMode: 'equal',
      note: 'Restaurante centro',
    });

    const csv = await ctx.exportCsv.execute(trip.id);
    expect(csv.filename).toBe('gastos-campos-do-jord-o.csv');
    expect(csv.content).toContain('"Fondue"');
    expect(csv.content).toContain('180,50');

    const backup = await ctx.backup.execute();
    await ctx.repo.delete(trip.id);
    expect(await ctx.repo.findAll()).toHaveLength(0);

    const restoredCount = await ctx.restore.execute(backup.content);
    expect(restoredCount).toBe(1);
    const restored = await ctx.repo.findById(trip.id);
    expect(restored?.expenses[0]?.amount.cents).toBe(18050);
  });
});
