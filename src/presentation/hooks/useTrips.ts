import { useCallback, useEffect, useState } from 'react';
import { CreateTripInput } from '../../application/trip/TripUseCases.ts';
import { TripBudgetSnapshot } from '../../domain/trip/services/BudgetSnapshotService.ts';
import { Trip } from '../../domain/trip/Trip.ts';
import { sessionStore, syncManager, useCases } from '../../infra/container.ts';
import { PersistedTripRecord } from '../../infra/persistence/TripPersistenceMapper.ts';
import { apiSyncClient } from '../../infra/sync/ApiSyncClient.ts';
import { downloadTextFile } from '../utils/download.ts';

export interface TripListItem {
  trip: Trip;
  snapshot: TripBudgetSnapshot;
}

export function useTrips() {
  const [trips, setTrips] = useState<TripListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await useCases.listTrips.execute();
      setTrips(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar viagens.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const handleOnline = async () => {
      setIsOnline(true);
      await syncManager.syncAllPending();
      await refresh();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [refresh]);

  const createTrip = useCallback(
    async (input: CreateTripInput & { creatorPin?: string }): Promise<Trip | null> => {
      setError(null);
      try {
        const created = await useCases.createTrip.execute(input);
        const creatorId = created.participants[0]!.id;

        if (input.creatorPin && /^\d{4}$/.test(input.creatorPin) && isOnline) {
          try {
            await syncManager.publishTrip(created.id, creatorId, input.creatorPin);
            setNotice(`Viagem criada e publicada! Código: ${created.inviteCode}`);
          } catch {
            await sessionStore.save({
              tripId: created.id,
              participantId: creatorId,
              token: null,
              dirty: true,
              lastSyncedAt: null,
            });
            setNotice('Viagem criada localmente (offline).');
          }
        } else {
          await sessionStore.save({
            tripId: created.id,
            participantId: creatorId,
            token: null,
            dirty: true,
            lastSyncedAt: null,
          });
        }

        await refresh();
        return created;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao criar viagem.');
        return null;
      }
    },
    [isOnline, refresh]
  );

  const lookupInviteCode = useCallback(
    async (inviteCode: string): Promise<PersistedTripRecord | null> => {
      setError(null);
      try {
        const { trip } = await apiSyncClient.lookupByInviteCode(inviteCode);
        return trip;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Código de viagem não encontrado.');
        return null;
      }
    },
    []
  );

  const joinTripWithPin = useCallback(
    async (payload: {
      tripId: string;
      participantId?: string;
      newParticipantName?: string;
      personalBudgetBrl?: number;
      pin: string;
    }): Promise<string | null> => {
      setError(null);
      try {
        const session = await syncManager.joinTripWithPin(payload);
        await refresh();
        setNotice('Conectado à viagem com sucesso!');
        return session.tripId;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao entrar na viagem.');
        return null;
      }
    },
    [refresh]
  );

  const deleteTrip = useCallback(
    async (tripId: string) => {
      setError(null);
      try {
        await useCases.deleteTrip.execute(tripId);
        await sessionStore.delete(tripId);
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao excluir viagem.');
      }
    },
    [refresh]
  );

  const exportBackup = useCallback(async () => {
    setError(null);
    try {
      const { filename, content } = await useCases.backupTrips.execute();
      downloadTextFile(filename, content, 'application/json;charset=utf-8');
      setNotice('Backup JSON exportado com sucesso.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao exportar backup.');
    }
  }, []);

  const restoreBackup = useCallback(
    async (file: File) => {
      setError(null);
      try {
        const text = await file.text();
        const count = await useCases.restoreTrips.execute(text);
        await refresh();
        setNotice(`${count} viagem(ns) restaurada(s) do backup.`);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao restaurar backup.');
      }
    },
    [refresh]
  );

  const clearFeedback = useCallback(() => {
    setError(null);
    setNotice(null);
  }, []);

  return {
    trips,
    loading,
    isOnline,
    error,
    notice,
    refresh,
    createTrip,
    lookupInviteCode,
    joinTripWithPin,
    deleteTrip,
    exportBackup,
    restoreBackup,
    clearFeedback,
  };
}
