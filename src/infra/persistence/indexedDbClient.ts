import { openDB, IDBPDatabase } from 'idb';

export const DB_NAME = 'travelspend-free-db';
export const DB_VERSION = 2;
export const STORE_TRIPS = 'trips';
export const STORE_SESSIONS = 'sessions';

let dbPromise: Promise<IDBPDatabase> | null = null;

export function getAppDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(STORE_TRIPS)) {
          db.createObjectStore(STORE_TRIPS, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(STORE_SESSIONS)) {
          db.createObjectStore(STORE_SESSIONS, { keyPath: 'tripId' });
        }
      },
    });
  }
  return dbPromise;
}
