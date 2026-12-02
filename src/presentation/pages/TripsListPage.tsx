import React, { useRef, useState } from 'react';
import {
  Calendar,
  Download,
  KeyRound,
  LogOut,
  Plane,
  Plus,
  Settings,
  Trash2,
  Upload,
  Users,
  Wallet,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { AuthUser } from '../../infra/persistence/AuthStore.ts';
import { CreateTripModal } from '../components/trip/CreateTripModal.tsx';
import { JoinTripModal } from '../components/trip/JoinTripModal.tsx';
import { AppButton, AppCard, InlineAlert, ModalSheet } from '../components/ui/Primitives.tsx';
import { ThemeSwitch } from '../components/ui/ThemeSwitch.tsx';
import { ThemeMode } from '../hooks/useTheme.ts';
import { useTrips } from '../hooks/useTrips.ts';

function formatBrDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function TripsListPage({
  user,
  theme,
  onToggleTheme,
  onLogout,
  onSelectTrip,
}: {
  user: AuthUser;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onLogout: () => void;
  onSelectTrip: (tripId: string) => void;
}) {
  const {
    trips,
    loading,
    isOnline,
    error,
    notice,
    createTrip,
    joinTripByCode,
    deleteTrip,
    exportBackup,
    restoreBackup,
    clearFeedback,
  } = useTrips();
  const [createOpen, setCreateOpen] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await restoreBackup(file);
      e.target.value = '';
      setMenuOpen(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col px-4 pt-safe pb-safe">
      <header className="mb-4 flex items-center justify-between pt-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-pink-500/10 text-pink-500">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-zinc-950 dark:text-zinc-50">
              {user.name}{' '}
              <span className="text-xs font-medium text-pink-500">{user.username}</span>
            </h1>
            <p className="flex items-center gap-1.5 text-[11px] text-zinc-500 dark:text-zinc-400">
              {isOnline ? (
                <>
                  <Wifi className="h-3 w-3 text-pink-500" />
                  <span>Online</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3 w-3 text-amber-500" />
                  <span>Offline</span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <ThemeSwitch theme={theme} onToggle={onToggleTheme} />
          <button
            onClick={() => setMenuOpen(true)}
            className="rounded-2xl border border-zinc-200 bg-white p-2 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            aria-label="Opções"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </header>

      <div className="mb-4 grid grid-cols-2 gap-2.5">
        <AppButton onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          Nova Viagem
        </AppButton>
        <AppButton variant="secondary" onClick={() => setJoinOpen(true)}>
          <KeyRound className="h-4 w-4" />
          Entrar com Código
        </AppButton>
      </div>

      <div className="space-y-3">
        {error && <InlineAlert type="error" message={error} onClose={clearFeedback} />}
        {notice && <InlineAlert type="success" message={notice} onClose={clearFeedback} />}
      </div>

      <main className="mt-3 flex-1 space-y-3">
        {loading ? (
          <p className="py-12 text-center text-sm text-zinc-500 dark:text-zinc-400">
            Carregando...
          </p>
        ) : trips.length === 0 ? (
          <AppCard className="py-10 text-center">
            <Plane className="mx-auto mb-3 h-10 w-10 text-pink-500/70" />
            <h2 className="text-base font-semibold text-zinc-950 dark:text-zinc-50">
              Nenhuma viagem ainda
            </h2>
            <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
              Crie uma viagem ou entre usando um código.
            </p>
          </AppCard>
        ) : (
          trips.map(({ trip, snapshot }) => {
            const pct = Math.min(100, snapshot.percentUsed);
            const amIAdmin = trip.isAdmin(user.id);
            return (
              <AppCard key={trip.id} onClick={() => onSelectTrip(trip.id)}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-zinc-950 dark:text-zinc-50">
                        {trip.name}
                      </h3>
                      <span className="rounded-lg bg-zinc-100 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-pink-600 dark:bg-zinc-800 dark:text-pink-400">
                        {trip.inviteCode}
                      </span>
                      {amIAdmin && (
                        <span className="rounded-lg bg-pink-500/10 px-2 py-0.5 text-[10px] font-semibold text-pink-600 dark:text-pink-300">
                          ADM
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-zinc-500 dark:text-zinc-400">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatBrDate(trip.startDate)} - {formatBrDate(trip.endDate)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" />
                        {trip.participants.length}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (window.confirm(`Remover "${trip.name}" deste aparelho?`)) {
                        void deleteTrip(trip.id);
                      }
                    }}
                    className="rounded-xl p-2 text-zinc-400 hover:bg-zinc-100 hover:text-rose-500 dark:hover:bg-zinc-800"
                    aria-label="Excluir viagem"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-4 space-y-2">
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="font-semibold text-zinc-950 dark:text-zinc-50">
                      {snapshot.totalSpent.formatBrl()}
                    </span>
                    <span className="text-xs text-zinc-500 dark:text-zinc-400">
                      {trip.activeExpenses.length} lançamento(s)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                    <div
                      className={`h-full rounded-full transition-all ${
                        snapshot.isOverBudget ? 'bg-rose-600' : 'bg-pink-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              </AppCard>
            );
          })
        )}
      </main>

      <ModalSheet open={menuOpen} title="Opções" onClose={() => setMenuOpen(false)}>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2.5">
            <AppButton
              variant="secondary"
              onClick={() => {
                void exportBackup();
                setMenuOpen(false);
              }}
            >
              <Download className="h-4 w-4" />
              Exportar JSON
            </AppButton>
            <AppButton variant="secondary" onClick={() => fileInputRef.current?.click()}>
              <Upload className="h-4 w-4" />
              Restaurar JSON
            </AppButton>
          </div>
          <AppButton
            variant="danger"
            fullWidth
            onClick={() => {
              setMenuOpen(false);
              onLogout();
            }}
          >
            <LogOut className="h-4 w-4" />
            Sair da Conta
          </AppButton>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={handleFileChange}
        />
      </ModalSheet>

      <CreateTripModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSubmit={createTrip}
      />

      <JoinTripModal
        open={joinOpen}
        onClose={() => setJoinOpen(false)}
        onJoin={joinTripByCode}
        onJoined={onSelectTrip}
      />
    </div>
  );
}
