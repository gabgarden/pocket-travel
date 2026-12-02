import { ConcurrencyError } from '../../domain/shared/DomainError.ts';
import { Trip } from '../../domain/trip/Trip.ts';
import { TripRepository } from '../../domain/trip/TripRepository.ts';
import { getAppDb, STORE_TRIPS } from './indexedDbClient.ts';
import { PersistedTripRecord, TripPersistenceMapper } from './TripPersistenceMapper.ts';

export class IndexedDbTripRepository implements TripRepository {
  async findAll(): Promise<Trip[]> {
    const db = await getAppDb();
    const records = (await db.getAll(STORE_TRIPS)) as PersistedTripRecord[];
    return records.map(TripPersistenceMapper.toDomain);
  }

  async findById(id: string): Promise<Trip | null> {
    const db = await getAppDb();
    const record = (await db.get(STORE_TRIPS, id)) as PersistedTripRecord | undefined;
    return record ? TripPersistenceMapper.toDomain(record) : null;
  }

  async save(trip: Trip, expectedVersion?: number): Promise<void> {
    const db = await getAppDb();
    const tx = db.transaction(STORE_TRIPS, 'readwrite');
    const store = tx.objectStore(STORE_TRIPS);

    // Moment 2 OCC (Law 5): Atomic version check inside IDB readwrite transaction
    if (expectedVersion !== undefined) {
      const existing = (await store.get(trip.id)) as PersistedTripRecord | undefined;
      if (existing && existing.version !== expectedVersion) {
        throw new ConcurrencyError('Conflito de versão ao salvar viagem.');
      }
    }

    await store.put(TripPersistenceMapper.toRecord(trip));
    await tx.done;
  }

  async delete(id: string): Promise<void> {
    const db = await getAppDb();
    await db.delete(STORE_TRIPS, id);
  }

  async replaceAll(trips: Trip[]): Promise<void> {
    const db = await getAppDb();
    const tx = db.transaction(STORE_TRIPS, 'readwrite');
    const store = tx.objectStore(STORE_TRIPS);
    await store.clear();
    for (const trip of trips) {
      await store.put(TripPersistenceMapper.toRecord(trip));
    }
    await tx.done;
  }
}
