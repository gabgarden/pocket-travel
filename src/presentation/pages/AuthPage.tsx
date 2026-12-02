import React, { useState } from 'react';
import { LogIn, UserPlus, Wallet } from 'lucide-react';
import { AppButton, AppCard, AppInput, InlineAlert } from '../components/ui/Primitives.tsx';
import { ThemeSwitch } from '../components/ui/ThemeSwitch.tsx';
import { ThemeMode } from '../hooks/useTheme.ts';

interface AuthPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  error: string | null;
  onClearError: () => void;
  onLogin: (username: string, password: string) => Promise<boolean>;
  onRegister: (username: string, name: string, password: string) => Promise<boolean>;
}

export function AuthPage({
  theme,
  onToggleTheme,
  error,
  onClearError,
  onLogin,
  onRegister,
}: AuthPageProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    if (mode === 'login') {
      await onLogin(username, password);
    } else {
      await onRegister(username, name, password);
    }
    setBusy(false);
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-5 pt-safe pb-safe">
      <div className="flex justify-end pt-2">
        <ThemeSwitch theme={theme} onToggle={onToggleTheme} />
      </div>

      <div className="flex flex-1 flex-col justify-center">
        <div className="mb-7 text-center">
          <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-3xl bg-pink-500/10 text-pink-500">
            <Wallet className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-zinc-950 dark:text-zinc-50">
            Pocket Travel App
          </h1>
          <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
            Gastos de viagem • Offline & Sync
          </p>
        </div>

        <AppCard className="p-5">
          <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-2xl bg-zinc-100 p-1 dark:bg-zinc-950">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                onClearError();
              }}
              className={`rounded-xl py-2 text-xs font-semibold transition ${
                mode === 'login'
                  ? 'bg-pink-500 text-white'
                  : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              Entrar
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                onClearError();
              }}
              className={`rounded-xl py-2 text-xs font-semibold transition ${
                mode === 'register'
                  ? 'bg-pink-500 text-white'
                  : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
              }`}
            >
              Criar Conta
            </button>
          </div>

          {error && (
            <div className="mb-4">
              <InlineAlert type="error" message={error} onClose={onClearError} />
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <AppInput
              label="@usuário"
              placeholder="@gabgarden"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoCapitalize="none"
              autoCorrect="off"
              required
            />

            {mode === 'register' && (
              <AppInput
                label="Nome"
                placeholder="Gabriel"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            )}

            <AppInput
              label="Senha"
              type="password"
              placeholder="••••"
              minLength={4}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />

            <AppButton type="submit" fullWidth disabled={busy}>
              {mode === 'login' ? (
                <>
                  <LogIn className="h-4 w-4" />
                  {busy ? 'Entrando...' : 'Entrar'}
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4" />
                  {busy ? 'Criando...' : 'Criar Conta'}
                </>
              )}
            </AppButton>
          </form>
        </AppCard>
      </div>
    </div>
  );
}
