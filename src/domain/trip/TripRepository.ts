import { Trip } from './Trip.ts';

export interface TripRepository {
  findAll(): Promise<Trip[]>;
  findById(id: string): Promise<Trip | null>;
  save(trip: Trip, expectedVersion?: number): Promise<void>;
  delete(id: string): Promise<void>;
  replaceAll(trips: Trip[]): Promise<void>;
}
