import { DatabaseSync } from 'node:sqlite';

export interface BackendUserRow {
  id: string;
  username: string;
  name: string;
  passwordHash: string;
  createdAt: string;
}

export interface BackendParticipantDTO {
  id: string;
  userId?: string;
  username?: string;
  name: string;
  role: 'admin' | 'member';
  personalBudgetCents: number;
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
  status?: 'planned' | 'completed';
  note: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface BackendSettlementDTO {
  id: string;
  fromParticipantId: string;
  toParticipantId: string;
  amountCents: number;
  date: string;
  relatedExpenseId: string | null;
  note: string;
  createdByParticipantId: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface BackendTripDTO {
  id: string;
  inviteCode: string;
  adminUserId?: string;
  name: string;
  startDate: string;
  endDate: string;
  totalBudgetCents: number;
  participants: BackendParticipantDTO[];
  expenses: BackendExpenseDTO[];
  settlements?: BackendSettlementDTO[];
  version: number;
  createdAt: string;
}

export class SqliteTripRepository {
  constructor(private readonly db: DatabaseSync) {}

  createUser(user: BackendUserRow): void {
    this.db
      .prepare(
        `INSERT INTO users (id, username, name, password_hash, created_at)
         VALUES (?, ?, ?, ?, ?)`
      )
      .run(user.id, user.username, user.name, user.passwordHash, user.createdAt);
  }

  findUserByUsername(username: string): BackendUserRow | null {
    const row = this.db
      .prepare('SELECT * FROM users WHERE LOWER(username) = LOWER(?)')
      .get(username) as Record<string, unknown> | undefined;
    if (!row) return null;
    return {
      id: String(row.id),
      username: String(row.username),
      name: String(row.name),
      passwordHash: String(row.password_hash),
      createdAt: String(row.created_at),
    };
  }

  findTripsByUserId(userId: string): BackendTripDTO[] {
    const rows = this.db
      .prepare(
        `SELECT DISTINCT t.* FROM trips t
         LEFT JOIN participants p ON p.trip_id = t.id
         WHERE t.admin_user_id = ? OR p.user_id = ?`
      )
      .all(userId, userId) as Array<Record<string, unknown>>;
    return rows.map((r) => this.hydrateTrip(r));
  }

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

  removeParticipant(tripId: string, participantId: string): void {
    this.db
      .prepare('DELETE FROM participants WHERE id = ? AND trip_id = ?')
      .run(participantId, tripId);
    this.db
      .prepare('UPDATE trips SET version = version + 1 WHERE id = ?')
      .run(tripId);
  }

  upsertTrip(trip: BackendTripDTO): void {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.db
        .prepare(
          `INSERT INTO trips (id, invite_code, admin_user_id, name, start_date, end_date, total_budget_cents, version, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             admin_user_id = COALESCE(trips.admin_user_id, excluded.admin_user_id),
             name = excluded.name,
             start_date = excluded.start_date,
             end_date = excluded.end_date,
             total_budget_cents = excluded.total_budget_cents,
             version = excluded.version`
        )
        .run(
          trip.id,
          trip.inviteCode.toUpperCase(),
          trip.adminUserId ?? null,
          trip.name,
          trip.startDate,
          trip.endDate,
          trip.totalBudgetCents,
          trip.version,
          trip.createdAt
        );

      const upsertParticipant = this.db.prepare(
        `INSERT INTO participants (id, trip_id, user_id, username, name, role, personal_budget_cents)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           user_id = COALESCE(participants.user_id, excluded.user_id),
           username = COALESCE(participants.username, excluded.username),
           name = excluded.name,
           role = excluded.role,
           personal_budget_cents = excluded.personal_budget_cents`
      );

      for (const p of trip.participants) {
        upsertParticipant.run(
          p.id,
          trip.id,
          p.userId ?? null,
          p.username ?? null,
          p.name,
          p.role ?? 'member',
          p.personalBudgetCents
        );
      }

      const upsertExpense = this.db.prepare(
        `INSERT INTO expenses (
           id, trip_id, description, amount_cents, category, date,
           paid_by_participant_id, created_by_participant_id, splits_json,
           status, note, updated_at, deleted_at
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           description = excluded.description,
           amount_cents = excluded.amount_cents,
           category = excluded.category,
           date = excluded.date,
           paid_by_participant_id = excluded.paid_by_participant_id,
           splits_json = excluded.splits_json,
           status = excluded.status,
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
          e.status ?? 'completed',
          e.note,
          e.updatedAt,
          e.deletedAt
        );
      }

      const upsertSettlement = this.db.prepare(
        `INSERT INTO settlements (
           id, trip_id, from_participant_id, to_participant_id, amount_cents,
           date, related_expense_id, note, created_by_participant_id, updated_at, deleted_at
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           amount_cents = excluded.amount_cents,
           date = excluded.date,
           related_expense_id = excluded.related_expense_id,
           note = excluded.note,
           updated_at = excluded.updated_at,
           deleted_at = excluded.deleted_at
         WHERE excluded.updated_at >= settlements.updated_at`
      );

      for (const s of trip.settlements ?? []) {
        upsertSettlement.run(
          s.id,
          trip.id,
          s.fromParticipantId,
          s.toParticipantId,
          s.amountCents,
          s.date,
          s.relatedExpenseId,
          s.note,
          s.createdByParticipantId,
          s.updatedAt,
          s.deletedAt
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
      .prepare('SELECT id, user_id, username, name, role, personal_budget_cents FROM participants WHERE trip_id = ?')
      .all(tripId) as Array<Record<string, unknown>>;

    const expenseRows = this.db
      .prepare('SELECT * FROM expenses WHERE trip_id = ?')
      .all(tripId) as Array<Record<string, unknown>>;

    const settlementRows = this.db
      .prepare('SELECT * FROM settlements WHERE trip_id = ?')
      .all(tripId) as Array<Record<string, unknown>>;

    return {
      id: tripId,
      inviteCode: String(row.invite_code),
      adminUserId: row.admin_user_id ? String(row.admin_user_id) : undefined,
      name: String(row.name),
      startDate: String(row.start_date),
      endDate: String(row.end_date),
      totalBudgetCents: Number(row.total_budget_cents),
      version: Number(row.version),
      createdAt: String(row.created_at),
      participants: participantRows.map((p) => ({
        id: String(p.id),
        userId: p.user_id ? String(p.user_id) : undefined,
        username: p.username ? String(p.username) : undefined,
        name: String(p.name),
        role: p.role === 'admin' ? 'admin' : 'member',
        personalBudgetCents: Number(p.personal_budget_cents),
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
        status: e.status === 'planned' ? 'planned' : 'completed',
        note: String(e.note ?? ''),
        updatedAt: String(e.updated_at),
        deletedAt: e.deleted_at ? String(e.deleted_at) : null,
      })),
      settlements: settlementRows.map((s) => ({
        id: String(s.id),
        fromParticipantId: String(s.from_participant_id),
        toParticipantId: String(s.to_participant_id),
        amountCents: Number(s.amount_cents),
        date: String(s.date),
        relatedExpenseId: s.related_expense_id ? String(s.related_expense_id) : null,
        note: String(s.note ?? ''),
        createdByParticipantId: String(s.created_by_participant_id),
        updatedAt: String(s.updated_at),
        deletedAt: s.deleted_at ? String(s.deleted_at) : null,
      })),
    };
  }
}
