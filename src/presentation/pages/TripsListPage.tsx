import React, { useRef, useState } from 'react';
import {
  Calendar,
  Download,
  KeyRound,
  LogOut,
  Plane,
  Plus,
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
import { AppButton, AppCard, InlineAlert } from '../components/ui/Primitives.tsx';
import { useTrips } from '../hooks/useTrips.ts';

function formatBrDate(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function TripsListPage({
  user,
  onLogout,
  onSelectTrip,
}: {
  user: AuthUser;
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
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      await restoreBackup(file);
      e.target.value = '';
    }
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col px-4 pt-safe pb-safe">
      <header className="mb-4 flex items-center justify-between pt-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-400">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-base font-bold tracking-tight text-slate-100">
              {user.name}{' '}
              <span className="text-xs font-medium text-emerald-400">{user.username}</span>
            </h1>
            <p className="flex items-center gap-1.5 text-xs text-slate-400">
              {isOnline ? (
                <>
                  <Wifi className="h-3 w-3 text-emerald-400" />
                  <span>Online • Sync ativo</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3 w-3 text-amber-400" />
                  <span>Offline • Salvando local</span>
                </>
              )}
            </p>
          </div>
        </div>

        <button
          onClick={onLogout}
          className="inline-flex items-center gap-1.5 rounded-2xl bg-slate-900 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
          title="Sair da conta"
        >
          <LogOut className="h-3.5 w-3.5" />
          Sair
        </button>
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
          <p className="py-12 text-center text-sm text-slate-400">Carregando viagens...</p>
        ) : trips.length === 0 ? (
          <AppCard className="py-10 text-center">
            <Plane className="mx-auto mb-3 h-10 w-10 text-emerald-400/70" />
            <h2 className="text-base font-semibold text-slate-100">Nenhuma viagem cadastrada</h2>
            <p className="mt-1 text-sm text-slate-400">
              Crie uma nova viagem ou entre com o código enviado pelos seus amigos.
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
                      <h3 className="text-base font-bold text-slate-100">{trip.name}</h3>
                      <span className="rounded-lg bg-slate-800 px-2 py-0.5 text-[10px] font-semibold tracking-wider text-emerald-400">
                        {trip.inviteCode}
                      </span>
                      {amIAdmin && (
                        <span className="rounded-lg bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                          ADM
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {formatBrDate(trip.startDate)} - {formatBrDate(trip.endDate)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3.5 w-3.5" />
                        {trip.participants.length}{' '}
                        {trip.participants.length === 1 ? 'pessoa' : 'pessoas'}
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
                    className="rounded-xl p-2 text-slate-500 hover:bg-slate-800 hover:text-rose-400"
                    aria-label="Excluir viagem"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-4 space-y-2">
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="font-semibold text-slate-100">
                      {snapshot.totalSpent.formatBrl()}
                    </span>
                    <span className="text-xs text-slate-400">
                      {trip.activeExpenses.length} lançamento(s)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className={`h-full rounded-full transition-all ${
                        snapshot.isOverBudget ? 'bg-rose-500' : 'bg-emerald-500'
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

      <footer className="mt-6 border-t border-slate-800/80 pt-4">
        <p className="mb-2.5 text-center text-xs text-slate-500">
          Funciona offline no iPhone e Android. Backup manual opcional:
        </p>
        <div className="grid grid-cols-2 gap-2.5">
          <AppButton variant="secondary" onClick={exportBackup}>
            <Download className="h-4 w-4" />
            Exportar JSON
          </AppButton>
          <AppButton variant="secondary" onClick={() => fileInputRef.current?.click()}>
            <Upload className="h-4 w-4" />
            Restaurar JSON
          </AppButton>
        </div>
        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={handleFileChange}
        />
      </footer>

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
