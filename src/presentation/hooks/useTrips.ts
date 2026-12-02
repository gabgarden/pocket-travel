import { useCallback, useEffect, useState } from 'react';
import { CreateTripInput } from '../../application/trip/TripUseCases.ts';
import { TripBudgetSnapshot } from '../../domain/trip/services/BudgetSnapshotService.ts';
import { Trip } from '../../domain/trip/Trip.ts';
import { authStore, sessionStore, syncManager, useCases } from '../../infra/container.ts';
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

  const refresh = useCallback(async (syncFromCloud = false) => {
    setLoading(true);
    setError(null);
    try {
      if (syncFromCloud && navigator.onLine) {
        await syncManager.syncAllPending();
      }
      const auth = await authStore.get();
      const list = await useCases.listTrips.execute(auth?.user.id);
      setTrips(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar viagens.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh(true);
    const handleOnline = async () => {
      setIsOnline(true);
      await syncManager.syncAllPending();
      await refresh(false);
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
    async (input: Omit<CreateTripInput, 'adminUser'>): Promise<Trip | null> => {
      setError(null);
      try {
        const auth = await authStore.get();
        const created = await useCases.createTrip.execute({
          ...input,
          adminUser: auth
            ? { userId: auth.user.id, username: auth.user.username, name: auth.user.name }
            : undefined,
        });
        const creatorId = created.participants[0]!.id;

        if (auth && isOnline) {
          try {
            await syncManager.publishTrip(created.id);
            setNotice(`Viagem criada! Código para amigos: ${created.inviteCode}`);
          } catch {
            await sessionStore.save({
              tripId: created.id,
              participantId: creatorId,
              token: auth.token,
              dirty: true,
              lastSyncedAt: null,
            });
            setNotice('Viagem criada localmente (sincronizará ao conectar).');
          }
        } else {
          await sessionStore.save({
            tripId: created.id,
            participantId: creatorId,
            token: auth?.token ?? null,
            dirty: true,
            lastSyncedAt: null,
          });
        }

        await refresh(false);
        return created;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao criar viagem.');
        return null;
      }
    },
    [isOnline, refresh]
  );

  const joinTripByCode = useCallback(
    async (inviteCode: string, personalBudgetBrl?: number): Promise<string | null> => {
      setError(null);
      try {
        const tripId = await syncManager.joinTrip(inviteCode, personalBudgetBrl);
        await refresh(false);
        setNotice('Você entrou na viagem!');
        return tripId;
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
        await refresh(false);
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
        await refresh(false);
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
    joinTripByCode,
    deleteTrip,
    exportBackup,
    restoreBackup,
    clearFeedback,
  };
}
