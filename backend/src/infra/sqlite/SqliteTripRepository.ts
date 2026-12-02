import { DatabaseSync } from 'node:sqlite';

export interface BackendParticipantDTO {
  id: string;
  name: string;
  personalBudgetCents: number;
  hasPin: boolean;
}

export interface BackendExpenseDTO {
  id: string;
  description: string;
  amountCents: number;
  category: string;
  date: string;
  paidByParticipantId: string;
  createdByParticipantId: string;
  splits: Array<{ participantId: string; amountCents: number }>;
  note: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface BackendTripDTO {
  id: string;
  inviteCode: string;
  name: string;
  startDate: string;
  endDate: string;
  totalBudgetCents: number;
  participants: BackendParticipantDTO[];
  expenses: BackendExpenseDTO[];
  version: number;
  createdAt: string;
}

export class SqliteTripRepository {
  constructor(private readonly db: DatabaseSync) {}

  findById(tripId: string): BackendTripDTO | null {
    const row = this.db
      .prepare('SELECT * FROM trips WHERE id = ?')
      .get(tripId) as Record<string, unknown> | undefined;
    if (!row) return null;
    return this.hydrateTrip(row);
  }

  findByInviteCode(inviteCode: string): BackendTripDTO | null {
    const row = this.db
      .prepare('SELECT * FROM trips WHERE UPPER(invite_code) = UPPER(?)')
      .get(inviteCode.trim()) as Record<string, unknown> | undefined;
    if (!row) return null;
    return this.hydrateTrip(row);
  }

  getParticipantPinHash(tripId: string, participantId: string): string | null {
    const row = this.db
      .prepare('SELECT pin_hash FROM participants WHERE id = ? AND trip_id = ?')
      .get(participantId, tripId) as { pin_hash: string | null } | undefined;
    return row?.pin_hash ?? null;
  }

  setParticipantPinHash(tripId: string, participantId: string, pinHash: string): void {
    this.db
      .prepare('UPDATE participants SET pin_hash = ? WHERE id = ? AND trip_id = ?')
      .run(pinHash, participantId, tripId);
  }

  upsertTrip(trip: BackendTripDTO, initialPinHashes?: Map<string, string>): void {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db
        .prepare(
          `INSERT INTO trips (id, invite_code, name, start_date, end_date, total_budget_cents, version, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             name = excluded.name,
             start_date = excluded.start_date,
             end_date = excluded.end_date,
             total_budget_cents = excluded.total_budget_cents,
             version = excluded.version`
        )
        .run(
          trip.id,
          trip.inviteCode.toUpperCase(),
          trip.name,
          trip.startDate,
          trip.endDate,
          trip.totalBudgetCents,
          trip.version,
          trip.createdAt
        );

      const upsertParticipant = this.db.prepare(
        `INSERT INTO participants (id, trip_id, name, personal_budget_cents, pin_hash)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name,
           personal_budget_cents = excluded.personal_budget_cents,
           pin_hash = COALESCE(participants.pin_hash, excluded.pin_hash)`
      );

      for (const p of trip.participants) {
        const pinHash = initialPinHashes?.get(p.id) ?? null;
        upsertParticipant.run(p.id, trip.id, p.name, p.personalBudgetCents, pinHash);
      }

      const upsertExpense = this.db.prepare(
        `INSERT INTO expenses (
           id, trip_id, description, amount_cents, category, date,
           paid_by_participant_id, created_by_participant_id, splits_json,
           note, updated_at, deleted_at
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           description = excluded.description,
           amount_cents = excluded.amount_cents,
           category = excluded.category,
           date = excluded.date,
           paid_by_participant_id = excluded.paid_by_participant_id,
           splits_json = excluded.splits_json,
           note = excluded.note,
           updated_at = excluded.updated_at,
           deleted_at = excluded.deleted_at
         WHERE excluded.updated_at >= expenses.updated_at`
      );

      for (const e of trip.expenses) {
        upsertExpense.run(
          e.id,
          trip.id,
          e.description,
          e.amountCents,
          e.category,
          e.date,
          e.paidByParticipantId,
          e.createdByParticipantId,
          JSON.stringify(e.splits),
          e.note,
          e.updatedAt,
          e.deletedAt
        );
      }

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  private hydrateTrip(row: Record<string, unknown>): BackendTripDTO {
    const tripId = String(row.id);
    const participantRows = this.db
      .prepare('SELECT id, name, personal_budget_cents, pin_hash FROM participants WHERE trip_id = ?')
      .all(tripId) as Array<Record<string, unknown>>;

    const expenseRows = this.db
      .prepare('SELECT * FROM expenses WHERE trip_id = ?')
      .all(tripId) as Array<Record<string, unknown>>;

    return {
      id: tripId,
      inviteCode: String(row.invite_code),
      name: String(row.name),
      startDate: String(row.start_date),
      endDate: String(row.end_date),
      totalBudgetCents: Number(row.total_budget_cents),
      version: Number(row.version),
      createdAt: String(row.created_at),
      participants: participantRows.map((p) => ({
        id: String(p.id),
        name: String(p.name),
        personalBudgetCents: Number(p.personal_budget_cents),
        hasPin: p.pin_hash !== null && p.pin_hash !== undefined,
      })),
      expenses: expenseRows.map((e) => ({
        id: String(e.id),
        description: String(e.description),
        amountCents: Number(e.amount_cents),
        category: String(e.category),
        date: String(e.date),
        paidByParticipantId: String(e.paid_by_participant_id),
        createdByParticipantId: String(e.created_by_participant_id),
        splits: JSON.parse(String(e.splits_json)) as Array<{
          participantId: string;
          amountCents: number;
        }>,
        note: String(e.note ?? ''),
        updatedAt: String(e.updated_at),
        deletedAt: e.deleted_at ? String(e.deleted_at) : null,
      })),
    };
  }
}
