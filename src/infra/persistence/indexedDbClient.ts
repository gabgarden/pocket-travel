import { openDB, IDBPDatabase } from 'idb';

export const DB_NAME = 'travelspend-free-db';
export const DB_VERSION = 3;
export const STORE_TRIPS = 'trips';
export const STORE_SESSIONS = 'sessions';
export const STORE_AUTH = 'auth';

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
        if (!db.objectStoreNames.contains(STORE_AUTH)) {
          db.createObjectStore(STORE_AUTH, { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}
