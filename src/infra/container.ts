import { BackupTripsUseCase, RestoreTripsUseCase } from '../application/trip/BackupUseCases.ts';
import {
  AddExpenseUseCase,
  AddParticipantUseCase,
  CreateTripUseCase,
  DeleteExpenseUseCase,
  DeleteSettlementUseCase,
  DeleteTripUseCase,
  ExportTripCsvUseCase,
  GetTripDashboardUseCase,
  ListTripsUseCase,
  RecordSettlementUseCase,
  RemoveParticipantUseCase,
  UpdateExpenseUseCase,
  UpdateParticipantBudgetUseCase,
  UpdateTripUseCase,
} from '../application/trip/TripUseCases.ts';
import { AuthStore } from './persistence/AuthStore.ts';
import { IndexedDbTripRepository } from './persistence/IndexedDbTripRepository.ts';
import { SessionStore } from './persistence/SessionStore.ts';
import { SyncManager } from './sync/SyncManager.ts';
import { SystemClock } from './time/SystemClock.ts';

const tripRepository = new IndexedDbTripRepository();
const systemClock = new SystemClock();
export const authStore = new AuthStore();
export const sessionStore = new SessionStore();
export const syncManager = new SyncManager(tripRepository, sessionStore, authStore, systemClock);

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export const useCases = {
  listTrips: new ListTripsUseCase(tripRepository, systemClock),
  createTrip: new CreateTripUseCase(tripRepository, systemClock, generateId),
  updateTrip: new UpdateTripUseCase(tripRepository),
  deleteTrip: new DeleteTripUseCase(tripRepository),
  getTripDashboard: new GetTripDashboardUseCase(tripRepository, systemClock),
  addExpense: new AddExpenseUseCase(tripRepository, generateId, systemClock),
  updateExpense: new UpdateExpenseUseCase(tripRepository, systemClock),
  deleteExpense: new DeleteExpenseUseCase(tripRepository, systemClock),
  recordSettlement: new RecordSettlementUseCase(tripRepository, generateId, systemClock),
  deleteSettlement: new DeleteSettlementUseCase(tripRepository, systemClock),
  addParticipant: new AddParticipantUseCase(tripRepository, generateId),
  removeParticipant: new RemoveParticipantUseCase(tripRepository),
  updateParticipantBudget: new UpdateParticipantBudgetUseCase(tripRepository),
  exportTripCsv: new ExportTripCsvUseCase(tripRepository),
  backupTrips: new BackupTripsUseCase(tripRepository, systemClock),
  restoreTrips: new RestoreTripsUseCase(tripRepository),
};

export const appClock = systemClock;
