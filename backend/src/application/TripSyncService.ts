import crypto from 'node:crypto';
import { hashPin, signSessionToken, verifyPin } from '../infra/security/pinCrypto.js';
import {
  BackendExpenseDTO,
  BackendParticipantDTO,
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

export class TripSyncService {
  constructor(
    private readonly repo: SqliteTripRepository,
    private readonly secret: string
  ) {}

  publishTrip(input: {
    trip: BackendTripDTO;
    creatorParticipantId: string;
    creatorPin: string;
  }): { trip: BackendTripDTO; token: string } {
    const existing = this.repo.findById(input.trip.id);
    if (existing) {
      throw new HttpError(409, 'Esta viagem já foi publicada na nuvem.');
    }

    const pinHash = hashPin(input.creatorPin);
    const pinMap = new Map<string, string>([[input.creatorParticipantId, pinHash]]);
    this.repo.upsertTrip(input.trip, pinMap);

    const saved = this.repo.findById(input.trip.id)!;
    const token = signSessionToken(
      { tripId: saved.id, participantId: input.creatorParticipantId },
      this.secret
    );
    return { trip: saved, token };
  }

  lookupByInviteCode(inviteCode: string): BackendTripDTO {
    const trip = this.repo.findByInviteCode(inviteCode);
    if (!trip) {
      throw new HttpError(404, 'Código de viagem não encontrado.');
    }
    return trip;
  }

  authenticateProfile(input: {
    tripId: string;
    participantId?: string;
    newParticipantName?: string;
    personalBudgetCents?: number;
    pin: string;
  }): { trip: BackendTripDTO; participantId: string; token: string } {
    const trip = this.repo.findById(input.tripId);
    if (!trip) {
      throw new HttpError(404, 'Viagem não encontrada.');
    }

    let targetParticipantId = input.participantId?.trim();

    if (!targetParticipantId) {
      const name = input.newParticipantName?.trim();
      if (!name) {
        throw new HttpError(400, 'Informe o nome do novo perfil.');
      }
      targetParticipantId = crypto.randomUUID();
      const newParticipant: BackendParticipantDTO = {
        id: targetParticipantId,
        name,
        personalBudgetCents: input.personalBudgetCents ?? trip.totalBudgetCents,
        hasPin: true,
      };
      const pinHash = hashPin(input.pin);
      this.repo.upsertTrip(
        {
          ...trip,
          participants: [...trip.participants, newParticipant],
          expenses: [],
          version: trip.version + 1,
        },
        new Map([[targetParticipantId, pinHash]])
      );
    } else {
      const exists = trip.participants.some((p) => p.id === targetParticipantId);
      if (!exists) {
        throw new HttpError(404, 'Participante não encontrado nesta viagem.');
      }
      const existingHash = this.repo.getParticipantPinHash(trip.id, targetParticipantId);
      if (!existingHash) {
        // First time this participant sets their 4-digit PIN
        this.repo.setParticipantPinHash(trip.id, targetParticipantId, hashPin(input.pin));
      } else if (!verifyPin(input.pin, existingHash)) {
        throw new HttpError(401, 'PIN incorreto.');
      }
    }

    const updatedTrip = this.repo.findById(trip.id)!;
    const token = signSessionToken(
      { tripId: updatedTrip.id, participantId: targetParticipantId },
      this.secret
    );

    return { trip: updatedTrip, participantId: targetParticipantId, token };
  }

  syncTrip(input: {
    tripId: string;
    participants: BackendParticipantDTO[];
    expenses: BackendExpenseDTO[];
  }): BackendTripDTO {
    const current = this.repo.findById(input.tripId);
    if (!current) {
      throw new HttpError(404, 'Viagem não encontrada.');
    }

    this.repo.upsertTrip({
      ...current,
      participants: input.participants,
      expenses: input.expenses,
      version: current.version + 1,
    });

    return this.repo.findById(input.tripId)!;
  }
}
