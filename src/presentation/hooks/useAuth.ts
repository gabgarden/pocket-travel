import { useCallback, useEffect, useState } from 'react';
import { authStore, syncManager } from '../../infra/container.ts';
import { AuthSession } from '../../infra/persistence/AuthStore.ts';
import { apiSyncClient } from '../../infra/sync/ApiSyncClient.ts';

export function useAuth() {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const saved = await authStore.get();
      setSession(saved);
      setLoading(false);
    })();
  }, []);

  const login = useCallback(async (username: string, password: string): Promise<boolean> => {
    setError(null);
    try {
      const { user, token } = await apiSyncClient.login({ username, password });
      const saved = await authStore.save(user, token);
      setSession(saved);
      await syncManager.pullUserTrips().catch(() => {});
      return true;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao entrar.');
      return false;
    }
  }, []);

  const register = useCallback(
    async (username: string, name: string, password: string): Promise<boolean> => {
      setError(null);
      try {
        const { user, token } = await apiSyncClient.register({ username, name, password });
        const saved = await authStore.save(user, token);
        setSession(saved);
        return true;
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Erro ao criar conta.');
        return false;
      }
    },
    []
  );

  const logout = useCallback(async () => {
    await authStore.clear();
    setSession(null);
  }, []);

  return {
    session,
    user: session?.user ?? null,
    loading,
    error,
    clearError: () => setError(null),
    login,
    register,
    logout,
  };
}
