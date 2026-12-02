import React, { useState } from 'react';
import { LogIn, UserPlus, Wallet } from 'lucide-react';
import { AppButton, AppCard, AppInput, InlineAlert } from '../components/ui/Primitives.tsx';

interface AuthPageProps {
  error: string | null;
  onClearError: () => void;
  onLogin: (username: string, password: string) => Promise<boolean>;
  onRegister: (username: string, name: string, password: string) => Promise<boolean>;
}

export function AuthPage({ error, onClearError, onLogin, onRegister }: AuthPageProps) {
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
    <div className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 pt-safe pb-safe">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-3xl bg-emerald-500/15 text-emerald-400">
          <Wallet className="h-7 w-7" />
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-100">
          Pocket Travel App
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Controle de gastos de viagem em grupo • Offline & Sync
        </p>
      </div>

      <AppCard className="p-5">
        <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-950 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              onClearError();
            }}
            className={`rounded-xl py-2 text-xs font-semibold transition ${
              mode === 'login'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-400 hover:text-slate-200'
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
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-400 hover:text-slate-200'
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
            label="Seu @usuário"
            placeholder="Ex: @gabgarden"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoCapitalize="none"
            autoCorrect="off"
            required
          />

          {mode === 'register' && (
            <AppInput
              label="Seu Nome"
              placeholder="Ex: Gabriel"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          )}

          <AppInput
            label="Senha"
            type="password"
            placeholder="Mínimo 4 caracteres"
            minLength={4}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          <AppButton type="submit" fullWidth disabled={busy}>
            {mode === 'login' ? (
              <>
                <LogIn className="h-4 w-4" />
                {busy ? 'Entrando...' : 'Entrar na Conta'}
              </>
            ) : (
              <>
                <UserPlus className="h-4 w-4" />
                {busy ? 'Criando...' : 'Criar Minha Conta'}
              </>
            )}
          </AppButton>
        </form>
      </AppCard>
    </div>
  );
}
