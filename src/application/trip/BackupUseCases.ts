import { Clock } from '../../domain/shared/Clock.ts';
import { ValidationError } from '../../domain/shared/DomainError.ts';
import { TripRepository } from '../../domain/trip/TripRepository.ts';
import {
  PersistedTripRecord,
  TripPersistenceMapper,
} from '../../infra/persistence/TripPersistenceMapper.ts';

interface BackupPayload {
  schemaVersion: number;
  exportedAt: string;
  trips: PersistedTripRecord[];
}

export class BackupTripsUseCase {
  constructor(
    private readonly repo: TripRepository,
    private readonly clock: Clock
  ) {}

  async execute(): Promise<{ filename: string; content: string }> {
    const trips = await this.repo.findAll();
    const payload: BackupPayload = {
      schemaVersion: 1,
      exportedAt: this.clock.nowIso(),
      trips: trips.map(TripPersistenceMapper.toRecord),
    };

    return {
      filename: `pocket-travel-backup-${this.clock.today()}.json`,
      content: JSON.stringify(payload, null, 2),
    };
  }
}

export class RestoreTripsUseCase {
  constructor(private readonly repo: TripRepository) {}

  async execute(jsonContent: string): Promise<number> {
    let parsed: BackupPayload;
    try {
      parsed = JSON.parse(jsonContent) as BackupPayload;
    } catch {
      throw new ValidationError('Arquivo JSON inválido.');
    }

    if (!parsed || parsed.schemaVersion !== 1 || !Array.isArray(parsed.trips)) {
      throw new ValidationError('Formato de backup incompatível.');
    }

    const trips = parsed.trips.map(TripPersistenceMapper.toDomain);
    await this.repo.replaceAll(trips);
    return trips.length;
  }
}
