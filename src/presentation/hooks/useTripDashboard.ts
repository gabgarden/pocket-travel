import { useCallback, useEffect, useState } from 'react';
import {
  AddExpenseInput,
  RecordSettlementInput,
  TripDashboardOutput,
  UpdateExpenseInput,
  UpdateTripInput,
} from '../../application/trip/TripUseCases.ts';
import { authStore, sessionStore, syncManager, useCases } from '../../infra/container.ts';
import { AuthUser } from '../../infra/persistence/AuthStore.ts';
import { TripSession } from '../../infra/persistence/SessionStore.ts';
import { downloadTextFile } from '../utils/download.ts';

export type ViewScope = 'me' | 'all';

export function useTripDashboard(tripId: string) {
  const [data, setData] = useState<TripDashboardOutput | null>(null);
  const [session, setSession] = useState<TripSession | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [viewScope, setViewScope] = useState<ViewScope>('me');
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(
    async (scopeOverride?: ViewScope) => {
      setLoading(true);
      setError(null);
      try {
        const auth = await authStore.get();
        setCurrentUser(auth?.user ?? null);

        let activeSession = await sessionStore.get(tripId);
        const rawDashboard = await useCases.getTripDashboard.execute(tripId);
        const myParticipant = auth
          ? rawDashboard.trip.findParticipantByUserId(auth.user.id)
          : undefined;

        if (myParticipant && (!activeSession || activeSession.participantId !== myParticipant.id)) {
          activeSession = {
            tripId,
            participantId: myParticipant.id,
            token: auth?.token ?? null,
            dirty: activeSession?.dirty ?? false,
            lastSyncedAt: activeSession?.lastSyncedAt ?? null,
          };
          await sessionStore.save(activeSession);
        }

        setSession(activeSession);
        const activeScope = scopeOverride ?? viewScope;
        const participantId =
          activeScope === 'me' ? activeSession?.participantId : undefined;
        const dashboard = await useCases.getTripDashboard.execute(tripId, participantId);
        setData(dashboard);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao carregar viagem.');
      } finally {
        setLoading(false);
      }
    },
    [tripId, viewScope]
  );

  const syncNow = useCallback(async () => {
    if (!navigator.onLine) {
      setNotice('Você está offline. As alterações serão sincronizadas ao conectar.');
      return;
    }
    setSyncing(true);
    setError(null);
    try {
      await syncManager.syncTrip(tripId);
      await refresh();
      setNotice('Sincronizado com a nuvem!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao sincronizar.');
    } finally {
      setSyncing(false);
    }
  }, [tripId, refresh]);

  useEffect(() => {
    void refresh();
    const onOnline = () => {
      setIsOnline(true);
      void syncNow();
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [refresh, syncNow]);

  const markDirtyAndTrySync = useCallback(async () => {
    await sessionStore.markDirty(tripId);
    if (navigator.onLine) {
      try {
        await syncManager.syncTrip(tripId);
      } catch {
        // Remains dirty for next retry
      }
    }
    await refresh();
  }, [tripId, refresh]);

  const addExpense = useCallback(
    async (input: Omit<AddExpenseInput, 'tripId' | 'expectedVersion'>): Promise<boolean> => {
      if (!data) return false;
      setError(null);
      try {
        await useCases.addExpense.execute({
          ...input,
          createdByParticipantId: session?.participantId ?? input.paidByParticipantId,
          tripId: data.trip.id,
          expectedVersion: data.trip.version,
        });
        await markDirtyAndTrySync();
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao adicionar gasto.');
        return false;
      }
    },
    [data, session, markDirtyAndTrySync]
  );

  const updateExpense = useCallback(
    async (
      input: Omit<UpdateExpenseInput, 'tripId' | 'expectedVersion'>
    ): Promise<boolean> => {
      if (!data) return false;
      setError(null);
      try {
        await useCases.updateExpense.execute({
          ...input,
          createdByParticipantId: session?.participantId ?? input.paidByParticipantId,
          tripId: data.trip.id,
          expectedVersion: data.trip.version,
        });
        await markDirtyAndTrySync();
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao atualizar gasto.');
        return false;
      }
    },
    [data, session, markDirtyAndTrySync]
  );

  const deleteExpense = useCallback(
    async (expenseId: string): Promise<boolean> => {
      if (!data) return false;
      setError(null);
      try {
        await useCases.deleteExpense.execute({
          tripId: data.trip.id,
          expenseId,
          expectedVersion: data.trip.version,
        });
        await markDirtyAndTrySync();
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao remover gasto.');
        return false;
      }
    },
    [data, markDirtyAndTrySync]
  );

  const recordSettlement = useCallback(
    async (
      input: Omit<RecordSettlementInput, 'tripId' | 'expectedVersion' | 'createdByParticipantId'>
    ): Promise<boolean> => {
      if (!data) return false;
      setError(null);
      try {
        await useCases.recordSettlement.execute({
          ...input,
          createdByParticipantId: session?.participantId ?? input.toParticipantId,
          tripId: data.trip.id,
          expectedVersion: data.trip.version,
        });
        await markDirtyAndTrySync();
        setNotice('Acerto registrado!');
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao registrar acerto.');
        return false;
      }
    },
    [data, session, markDirtyAndTrySync]
  );

  const deleteSettlement = useCallback(
    async (settlementId: string): Promise<boolean> => {
      if (!data) return false;
      setError(null);
      try {
        await useCases.deleteSettlement.execute({
          tripId: data.trip.id,
          settlementId,
          expectedVersion: data.trip.version,
        });
        await markDirtyAndTrySync();
        setNotice('Acerto removido.');
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao remover acerto.');
        return false;
      }
    },
    [data, markDirtyAndTrySync]
  );

  const updateTrip = useCallback(
    async (input: Omit<UpdateTripInput, 'tripId' | 'expectedVersion'>): Promise<boolean> => {
      if (!data) return false;
      setError(null);
      try {
        await useCases.updateTrip.execute({
          ...input,
          tripId: data.trip.id,
          expectedVersion: data.trip.version,
        });
        await markDirtyAndTrySync();
        setNotice('Dados da viagem atualizados.');
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao atualizar viagem.');
        return false;
      }
    },
    [data, markDirtyAndTrySync]
  );

  const updateMyBudget = useCallback(
    async (personalBudgetBrl: number): Promise<boolean> => {
      if (!data || !session?.participantId) return false;
      setError(null);
      try {
        await useCases.updateParticipantBudget.execute({
          tripId: data.trip.id,
          expectedVersion: data.trip.version,
          participantId: session.participantId,
          personalBudgetBrl,
        });
        await markDirtyAndTrySync();
        setNotice('Seu orçamento individual foi atualizado.');
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao atualizar orçamento.');
        return false;
      }
    },
    [data, session, markDirtyAndTrySync]
  );

  const addParticipant = useCallback(
    async (name: string): Promise<boolean> => {
      if (!data) return false;
      setError(null);
      try {
        await useCases.addParticipant.execute({
          tripId: data.trip.id,
          expectedVersion: data.trip.version,
          name,
        });
        await markDirtyAndTrySync();
        setNotice(`Participante "${name.trim()}" adicionado.`);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao adicionar participante.');
        return false;
      }
    },
    [data, markDirtyAndTrySync]
  );

  const removeParticipant = useCallback(
    async (participantId: string): Promise<boolean> => {
      if (!data || !currentUser) return false;
      setError(null);
      try {
        if (navigator.onLine) {
          await syncManager.removeParticipant(data.trip.id, participantId);
        } else {
          await useCases.removeParticipant.execute({
            tripId: data.trip.id,
            expectedVersion: data.trip.version,
            participantId,
            requesterUserId: currentUser.id,
          });
          await sessionStore.markDirty(data.trip.id);
        }
        await refresh();
        setNotice('Participante removido da viagem.');
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao remover participante.');
        return false;
      }
    },
    [data, currentUser, refresh]
  );

  const exportCsv = useCallback(async () => {
    if (!data) return;
    setError(null);
    try {
      const { filename, content } = await useCases.exportTripCsv.execute(data.trip.id);
      downloadTextFile(filename, content, 'text/csv;charset=utf-8');
      setNotice('Planilha CSV exportada com sucesso.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao exportar CSV.');
    }
  }, [data]);

  const clearFeedback = useCallback(() => {
    setError(null);
    setNotice(null);
  }, []);

  const isAdmin = Boolean(currentUser && data?.trip.isAdmin(currentUser.id));

  return {
    data,
    session,
    currentUser,
    isAdmin,
    viewScope,
    setViewScope,
    loading,
    syncing,
    isOnline,
    error,
    notice,
    refresh,
    syncNow,
    addExpense,
    updateExpense,
    deleteExpense,
    recordSettlement,
    deleteSettlement,
    updateTrip,
    updateMyBudget,
    addParticipant,
    removeParticipant,
    exportCsv,
    clearFeedback,
  };
}
