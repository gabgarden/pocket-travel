import crypto from 'node:crypto';
import {
  hashPassword,
  normalizeUsername,
  signUserToken,
  UserClaims,
  verifyPassword,
} from '../infra/security/pinCrypto.js';
import {
  BackendExpenseDTO,
  BackendParticipantDTO,
  BackendSettlementDTO,
  BackendTripDTO,
  SqliteTripRepository,
} from '../infra/sqlite/SqliteTripRepository.js';

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string
  ) {
    super(message);
  }
}

export interface AuthUserDTO {
  id: string;
  username: string;
  name: string;
}

export class TripSyncService {
  constructor(
    private readonly repo: SqliteTripRepository,
    private readonly secret: string
  ) {}

  registerUser(input: {
    username: string;
    name: string;
    password: string;
  }): { user: AuthUserDTO; token: string } {
    const username = normalizeUsername(input.username);
    const name = input.name.trim();
    if (!name) {
      throw new HttpError(400, 'Informe seu nome.');
    }

    const existing = this.repo.findUserByUsername(username);
    if (existing) {
      throw new HttpError(409, `O usuário ${username} já existe.`);
    }

    const user = {
      id: crypto.randomUUID(),
      username,
      name,
      passwordHash: hashPassword(input.password),
      createdAt: new Date().toISOString(),
    };

    this.repo.createUser(user);
    const dto: AuthUserDTO = { id: user.id, username: user.username, name: user.name };
    const token = signUserToken({ userId: dto.id, username: dto.username, name: dto.name }, this.secret);
    return { user: dto, token };
  }

  loginUser(input: {
    username: string;
    password: string;
  }): { user: AuthUserDTO; token: string } {
    const username = normalizeUsername(input.username);
    const existing = this.repo.findUserByUsername(username);
    if (!existing || !verifyPassword(input.password, existing.passwordHash)) {
      throw new HttpError(401, 'Usuário ou senha inválidos.');
    }

    const dto: AuthUserDTO = { id: existing.id, username: existing.username, name: existing.name };
    const token = signUserToken({ userId: dto.id, username: dto.username, name: dto.name }, this.secret);
    return { user: dto, token };
  }

  listUserTrips(userId: string): BackendTripDTO[] {
    return this.repo.findTripsByUserId(userId);
  }

  publishTrip(trip: BackendTripDTO, user: UserClaims): BackendTripDTO {
    const existing = this.repo.findById(trip.id);
    if (existing) {
      return existing;
    }

    const normalizedParticipants: BackendParticipantDTO[] = trip.participants.map((p, idx) =>
      p.userId === user.userId || idx === 0
        ? {
            ...p,
            userId: p.userId ?? user.userId,
            username: p.username ?? user.username,
            role: 'admin',
          }
        : { ...p, role: p.role ?? 'member' }
    );

    this.repo.upsertTrip({
      ...trip,
      adminUserId: trip.adminUserId ?? user.userId,
      participants: normalizedParticipants,
    });

    return this.repo.findById(trip.id)!;
  }

  joinByInviteCode(input: {
    inviteCode: string;
    personalBudgetCents?: number;
    user: UserClaims;
  }): BackendTripDTO {
    const trip = this.repo.findByInviteCode(input.inviteCode);
    if (!trip) {
      throw new HttpError(404, 'Código de viagem não encontrado.');
    }

    const alreadyInTrip = trip.participants.some((p) => p.userId === input.user.userId);
    if (alreadyInTrip) {
      return trip;
    }

    const newParticipant: BackendParticipantDTO = {
      id: crypto.randomUUID(),
      userId: input.user.userId,
      username: input.user.username,
      name: input.user.name,
      role: 'member',
      personalBudgetCents: input.personalBudgetCents ?? trip.totalBudgetCents,
    };

    this.repo.upsertTrip({
      ...trip,
      participants: [...trip.participants, newParticipant],
      expenses: [],
      version: trip.version + 1,
    });

    return this.repo.findById(trip.id)!;
  }

  syncTrip(input: {
    tripId: string;
    user: UserClaims;
    participants: BackendParticipantDTO[];
    expenses: BackendExpenseDTO[];
    settlements?: BackendSettlementDTO[];
  }): BackendTripDTO {
    const current = this.repo.findById(input.tripId);
    if (!current) {
      throw new HttpError(404, 'Viagem não encontrada.');
    }

    const isMember =
      current.adminUserId === input.user.userId ||
      current.participants.some((p) => p.userId === input.user.userId);
    if (!isMember) {
      throw new HttpError(403, 'Você não faz mais parte desta viagem.');
    }

    // Preserve authoritative server participants list while merging any newly added offline guests
    const currentIds = new Set(current.participants.map((p) => p.id));
    const mergedParticipants = current.participants.map((existing) => {
      const incoming = input.participants.find((p) => p.id === existing.id);
      if (incoming && incoming.personalBudgetCents > 0) {
        return { ...existing, personalBudgetCents: incoming.personalBudgetCents };
      }
      return existing;
    });
    for (const p of input.participants) {
      if (!currentIds.has(p.id) && !p.userId) {
        mergedParticipants.push(p);
      }
    }

    this.repo.upsertTrip({
      ...current,
      participants: mergedParticipants,
      expenses: input.expenses,
      settlements: input.settlements ?? [],
      version: current.version + 1,
    });

    return this.repo.findById(input.tripId)!;
  }

  removeParticipant(input: {
    tripId: string;
    participantId: string;
    requesterUserId: string;
  }): BackendTripDTO {
    const trip = this.repo.findById(input.tripId);
    if (!trip) {
      throw new HttpError(404, 'Viagem não encontrada.');
    }
    if (trip.adminUserId !== input.requesterUserId) {
      throw new HttpError(403, 'Apenas o ADM da viagem pode remover participantes.');
    }

    const target = trip.participants.find((p) => p.id === input.participantId);
    if (!target) {
      throw new HttpError(404, 'Participante não encontrado.');
    }
    if (target.userId === trip.adminUserId) {
      throw new HttpError(400, 'O ADM não pode remover a si mesmo.');
    }

    const hasActiveExpenses = trip.expenses.some(
      (e) =>
        !e.deletedAt &&
        (e.paidByParticipantId === input.participantId ||
          e.splits.some((s) => s.participantId === input.participantId))
    );
    if (hasActiveExpenses) {
      throw new HttpError(
        400,
        'Este participante possui gastos ativos. Remova ou edite esses gastos antes de removê-lo.'
      );
    }

    this.repo.removeParticipant(trip.id, input.participantId);
    return this.repo.findById(trip.id)!;
  }
}
