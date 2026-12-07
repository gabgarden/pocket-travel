import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  Pencil,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  UserMinus,
  UserPlus,
  WifiOff,
} from 'lucide-react';
import { Expense, ExpenseStatus } from '../../domain/trip/Expense.ts';
import { getCategoryMeta } from '../../domain/trip/Category.ts';
import { Money } from '../../domain/shared/Money.ts';
import { SettlementTransfer } from '../../domain/trip/services/DebtSettlementService.ts';
import { CategoryBadge } from '../components/trip/CategoryBadge.tsx';
import { ExpenseFormModal } from '../components/trip/ExpenseFormModal.tsx';
import { SettleDebtModal } from '../components/trip/SettleDebtModal.tsx';
import { AppButton, AppCard, AppInput, InlineAlert } from '../components/ui/Primitives.tsx';
import { ThemeSwitch } from '../components/ui/ThemeSwitch.tsx';
import { ThemeMode } from '../hooks/useTheme.ts';
import { useTripDashboard } from '../hooks/useTripDashboard.ts';

type Tab = 'gastos' | 'previstos' | 'divisao' | 'config';

function formatBrDate(iso: string): string {
  const [, m, d] = iso.split('-');
  return `${d}/${m}`;
}

export function TripDashboardPage({
  tripId,
  theme,
  onToggleTheme,
  onBack,
}: {
  tripId: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBack: () => void;
}) {
  const {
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
  } = useTripDashboard(tripId);

  const [tab, setTab] = useState<Tab>('gastos');
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [confirmPlannedMode, setConfirmPlannedMode] = useState(false);
  const [expandedTransferKey, setExpandedTransferKey] = useState<string | null>(null);
  const [settlingTransfer, setSettlingTransfer] = useState<SettlementTransfer | null>(null);
  const [groupBy, setGroupBy] = useState<'date' | 'category'>('date');
  const [newPersonName, setNewPersonName] = useState('');

  // Edit trip & personal budget state
  const [editName, setEditName] = useState('');
  const [editStart, setEditStart] = useState('');
  const [editEnd, setEditEnd] = useState('');
  const [myBudgetInput, setMyBudgetInput] = useState('');
  const [editInitializedFor, setEditInitializedFor] = useState<string | null>(null);

  if (
    data &&
    editInitializedFor !== `${data.trip.id}-${data.trip.version}-${session?.participantId ?? ''}`
  ) {
    setEditName(data.trip.name);
    setEditStart(data.trip.startDate);
    setEditEnd(data.trip.endDate);
    const me = data.trip.participants.find((p) => p.id === session?.participantId);
    setMyBudgetInput((me?.personalBudget.brl ?? data.trip.totalBudget.brl).toFixed(2));
    setEditInitializedFor(`${data.trip.id}-${data.trip.version}-${session?.participantId ?? ''}`);
  }

  if (loading && !data) {
    return (
      <div className="mx-auto flex min-h-dvh max-w-lg items-center justify-center px-4">
        <p className="text-sm text-zinc-500 dark:text-zinc-400">Carregando...</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-lg px-4 pt-safe">
        <AppButton variant="ghost" onClick={onBack}>
          <ArrowLeft className="h-4 w-4" /> Voltar
        </AppButton>
        <p className="mt-6 text-center text-sm text-rose-500">Viagem não encontrada.</p>
      </div>
    );
  }

  const { trip, snapshot, settlements } = data;
  const participantMap = new Map(trip.participants.map((p) => [p.id, p.name]));
  const activeProfileName = session?.participantId
    ? participantMap.get(session.participantId)
    : currentUser?.name;

  const visibleExpenses = [...trip.activeExpenses]
    .filter((e) => {
      if (viewScope === 'all') {
        return e.isSharedWithGroup();
      }
      if (!session?.participantId) return true;
      return (
        e.paidByParticipantId === session.participantId ||
        e.splits.some((s) => s.participantId === session.participantId)
      );
    })
    .sort((a, b) => (a.date < b.date ? 1 : -1));

  const plannedExpenses = visibleExpenses.filter((e) => e.isPlanned());

  const groupedExpenses = (() => {
    const groups = new Map<string, { key: string; label: string; totalCents: number; items: Expense[] }>();
    for (const exp of visibleExpenses) {
      const key = groupBy === 'date' ? exp.date : exp.category;
      const label =
        groupBy === 'date' ? formatBrDate(exp.date) : getCategoryMeta(exp.category).label;
      const existing = groups.get(key);
      const itemValueCents =
        viewScope === 'me' && session?.participantId
          ? exp.getShareForParticipant(session.participantId).cents
          : exp.amount.cents;

      if (existing) {
        existing.items.push(exp);
        existing.totalCents += itemValueCents;
      } else {
        groups.set(key, { key, label, totalCents: itemValueCents, items: [exp] });
      }
    }
    const list = Array.from(groups.values());
    return groupBy === 'category'
      ? list.sort((a, b) => b.totalCents - a.totalCents)
      : list;
  })();

  const handleSaveExpense = async (payload: {
    expenseId?: string;
    description: string;
    amountBrl: number;
    category: Expense['category'];
    date: string;
    paidByParticipantId: string;
    splitMode: 'equal' | 'exact';
    splitParticipantIds?: string[];
    status: ExpenseStatus;
    note?: string;
  }) => {
    if (payload.expenseId) {
      return updateExpense({ ...payload, expenseId: payload.expenseId });
    }
    return addExpense(payload);
  };

  const handleAddPerson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPersonName.trim()) return;
    const ok = await addParticipant(newPersonName);
    if (ok) setNewPersonName('');
  };

  const handleUpdateTrip = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateTrip({
      name: editName,
      startDate: editStart,
      endDate: editEnd,
      totalBudgetBrl: trip.totalBudget.brl,
    });
  };

  const handleUpdateMyBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateMyBudget(Number(myBudgetInput.replace(',', '.')) || 0);
  };

  const copyInviteCode = () => {
    void navigator.clipboard?.writeText(trip.inviteCode);
  };

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col px-4 pt-safe pb-24">
      <header className="mb-3 flex items-center justify-between pt-2">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar
        </button>

        <div className="min-w-0 px-2 text-center">
          <h1 className="truncate text-base font-bold text-zinc-950 dark:text-zinc-50">
            {trip.name}
          </h1>
          <button
            onClick={copyInviteCode}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-pink-500"
            title="Copiar código"
          >
            <span>{trip.inviteCode}</span>
            <Copy className="h-3 w-3" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <ThemeSwitch theme={theme} onToggle={onToggleTheme} />
          <button
            onClick={syncNow}
            disabled={syncing || !isOnline}
            className="rounded-2xl border border-zinc-200 bg-white p-2 text-zinc-700 hover:bg-zinc-100 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            aria-label="Sincronizar"
          >
            {isOnline ? (
              <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin text-pink-500' : ''}`} />
            ) : (
              <WifiOff className="h-4 w-4 text-amber-500" />
            )}
          </button>
        </div>
      </header>

      <div className="space-y-2.5">
        {error && <InlineAlert type="error" message={error} onClose={clearFeedback} />}
        {notice && <InlineAlert type="success" message={notice} onClose={clearFeedback} />}
      </div>

      {/* Tabs */}
      <div className="my-3 grid grid-cols-4 gap-1 rounded-2xl border border-zinc-200 bg-white p-1 dark:border-zinc-800 dark:bg-zinc-900">
        {(
          [
            { id: 'gastos', label: 'Resumo' },
            {
              id: 'previstos',
              label: plannedExpenses.length > 0 ? `Previstos (${plannedExpenses.length})` : 'Previstos',
            },
            { id: 'divisao', label: 'Divisão' },
            { id: 'config', label: 'Ajustes' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`rounded-xl py-2 text-[11px] font-semibold transition ${
              tab === item.id
                ? 'bg-pink-500 text-white'
                : 'text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-200'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'gastos' && (
        <div className="space-y-4">
          {session?.participantId && (
            <div className="flex items-center justify-between rounded-2xl border border-zinc-200 bg-white px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-900">
              <span className="truncate font-semibold text-zinc-900 dark:text-zinc-100">
                {activeProfileName}
              </span>
              <div className="flex gap-1 rounded-xl bg-zinc-100 p-0.5 dark:bg-zinc-950">
                <button
                  onClick={() => setViewScope('me')}
                  className={`rounded-lg px-2.5 py-1 font-medium transition ${
                    viewScope === 'me'
                      ? 'bg-pink-500 text-white'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  Meu
                </button>
                <button
                  onClick={() => setViewScope('all')}
                  className={`rounded-lg px-2.5 py-1 font-medium transition ${
                    viewScope === 'all'
                      ? 'bg-pink-500 text-white'
                      : 'text-zinc-500 dark:text-zinc-400'
                  }`}
                >
                  Grupo
                </button>
              </div>
            </div>
          )}

          {viewScope === 'me' ? (
            <AppCard className="space-y-3">
              <div className="flex items-baseline justify-between">
                <div>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">Meu Total</span>
                  <p className="text-2xl font-extrabold text-zinc-950 dark:text-zinc-50">
                    {snapshot.totalSpent.formatBrl()}
                  </p>
                </div>
                <div className="text-right">
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">Limite</span>
                  <p className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                    {snapshot.totalBudget.formatBrl()}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                  <div
                    className={`h-full transition-all ${
                      snapshot.isOverBudget ? 'bg-rose-600' : 'bg-pink-500'
                    }`}
                    style={{ width: `${Math.min(100, snapshot.completedPercentUsed)}%` }}
                  />
                  {snapshot.plannedPercentUsed > 0 && (
                    <div
                      className="h-full bg-pink-300 transition-all dark:bg-pink-500/40"
                      style={{
                        width: `${Math.min(
                          Math.max(0, 100 - Math.min(100, snapshot.completedPercentUsed)),
                          snapshot.plannedPercentUsed
                        )}%`,
                      }}
                    />
                  )}
                </div>

                {snapshot.plannedTotal.isPositive() && (
                  <div className="flex items-center gap-3 text-[11px] text-zinc-500 dark:text-zinc-400">
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-pink-500" />
                      Pago: {snapshot.completedTotal.formatBrl()}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full bg-pink-300 dark:bg-pink-500/40" />
                      Previsto: {snapshot.plannedTotal.formatBrl()}
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2 border-t border-zinc-100 pt-3 text-center dark:border-zinc-800">
                <div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                    {snapshot.isOverBudget ? 'Excedido' : 'Restante'}
                  </p>
                  <p
                    className={`text-xs font-bold ${
                      snapshot.isOverBudget ? 'text-rose-500' : 'text-pink-500'
                    }`}
                  >
                    {snapshot.remainingBudget.abs().formatBrl()}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Diário Restante</p>
                  <p className="text-xs font-bold text-zinc-900 dark:text-zinc-100">
                    {snapshot.remainingDailyBudget.formatBrl()}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Ritmo</p>
                  {snapshot.elapsedDays === 0 ? (
                    <p className="text-xs font-bold text-zinc-500">—</p>
                  ) : snapshot.dailyPaceDiff.isPositive() ? (
                    <p className="text-xs font-bold text-rose-500">
                      +{snapshot.dailyPaceDiff.formatBrl()}/d
                    </p>
                  ) : (
                    <p className="text-xs font-bold text-pink-500">Dentro da meta</p>
                  )}
                </div>
              </div>

              {(() => {
                const myBalance = session?.participantId
                  ? settlements.balances.find((b) => b.participantId === session.participantId)
                  : undefined;
                if (!myBalance || myBalance.netBalance.isZero()) return null;
                const toReceive = myBalance.netBalance.isPositive();
                return (
                  <button
                    type="button"
                    onClick={() => setTab('divisao')}
                    className={`flex w-full items-center justify-between rounded-2xl px-3.5 py-2.5 text-xs font-semibold transition ${
                      toReceive
                        ? 'bg-pink-500/10 text-pink-600 hover:bg-pink-500/15 dark:text-pink-300'
                        : 'bg-rose-500/10 text-rose-600 hover:bg-rose-500/15 dark:text-rose-300'
                    }`}
                  >
                    <span>
                      {toReceive
                        ? `A receber do grupo: ${myBalance.netBalance.formatBrl()}`
                        : `A pagar ao grupo: ${myBalance.netBalance.abs().formatBrl()}`}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      Divisão <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </button>
                );
              })()}
            </AppCard>
          ) : (
            <AppCard className="space-y-3.5">
              <div className="flex items-baseline justify-between">
                <div>
                  <span className="text-xs text-zinc-500 dark:text-zinc-400">
                    Total Compartilhado
                  </span>
                  <p className="text-2xl font-extrabold text-zinc-950 dark:text-zinc-50">
                    {snapshot.totalSpent.formatBrl()}
                  </p>
                  {snapshot.plannedTotal.isPositive() && (
                    <p className="mt-0.5 text-[11px] font-medium text-pink-500">
                      Inclui {snapshot.plannedTotal.formatBrl()} previstos
                    </p>
                  )}
                </div>
                <span className="rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                  {snapshot.sharedExpenseCount} gasto(s)
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 border-t border-zinc-100 pt-3 text-center dark:border-zinc-800">
                <div className="min-w-0">
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Mais pagou</p>
                  <p className="truncate text-xs font-bold text-zinc-900 dark:text-zinc-100">
                    {snapshot.payerBreakdown[0]?.name ?? '—'}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Média / Pessoa</p>
                  <p className="text-xs font-bold text-pink-500">
                    {snapshot.averagePerParticipant.formatBrl()}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400">Top Categoria</p>
                  <p className="truncate text-xs font-bold text-zinc-900 dark:text-zinc-100">
                    {snapshot.byCategory[0]
                      ? `${snapshot.byCategory[0].label} (${snapshot.byCategory[0].percentage}%)`
                      : '—'}
                  </p>
                </div>
              </div>

              {snapshot.payerBreakdown.length > 0 && (
                <div className="space-y-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                    Quem pagou quanto
                  </p>
                  <div className="space-y-1.5">
                    {snapshot.payerBreakdown.map((payer) => (
                      <div key={payer.participantId} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-zinc-800 dark:text-zinc-200">
                            {payer.name}
                          </span>
                          <span className="text-zinc-600 dark:text-zinc-300">
                            {payer.amount.formatBrl()} ({payer.percentage}%)
                          </span>
                        </div>
                        <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                          <div
                            className="h-full bg-pink-500"
                            style={{ width: `${payer.completedPercentage}%` }}
                          />
                          {payer.plannedPercentage > 0 && (
                            <div
                              className="h-full bg-pink-300 dark:bg-pink-500/40"
                              style={{ width: `${payer.plannedPercentage}%` }}
                            />
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {settlements.transfers.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTab('divisao')}
                  className="flex w-full items-center justify-between rounded-2xl bg-pink-500/10 px-3.5 py-2.5 text-xs font-semibold text-pink-600 transition hover:bg-pink-500/15 dark:text-pink-300"
                >
                  <span>
                    {settlements.transfers.length} acerto(s) pendente(s) no grupo
                  </span>
                  <span className="inline-flex items-center gap-1">
                    Ver Divisão <ArrowRight className="h-3.5 w-3.5" />
                  </span>
                </button>
              )}
            </AppCard>
          )}

          {snapshot.byCategory.length > 0 && (
            <AppCard>
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Categorias
              </h2>
              <div className="space-y-2.5">
                {snapshot.byCategory.map((item) => (
                  <div key={item.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-800 dark:text-zinc-200">
                        {item.label}
                      </span>
                      <span className="text-zinc-600 dark:text-zinc-300">
                        {item.amount.formatBrl()} ({item.percentage}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-100 dark:bg-zinc-800">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${item.percentage}%`,
                          backgroundColor: item.color,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </AppCard>
          )}

          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Lançamentos ({visibleExpenses.length})
              </h2>
              {visibleExpenses.length > 0 && (
                <div className="flex gap-1 rounded-xl border border-zinc-200 bg-white p-0.5 text-[11px] dark:border-zinc-800 dark:bg-zinc-900">
                  <button
                    type="button"
                    onClick={() => setGroupBy('date')}
                    className={`rounded-lg px-2.5 py-1 font-medium transition ${
                      groupBy === 'date'
                        ? 'bg-pink-500 text-white'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    Por Data
                  </button>
                  <button
                    type="button"
                    onClick={() => setGroupBy('category')}
                    className={`rounded-lg px-2.5 py-1 font-medium transition ${
                      groupBy === 'category'
                        ? 'bg-pink-500 text-white'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    Por Categoria
                  </button>
                </div>
              )}
            </div>

            {visibleExpenses.length === 0 ? (
              <AppCard className="py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
                Nenhum gasto lançado.
              </AppCard>
            ) : (
              groupedExpenses.map((group) => (
                <div key={group.key} className="space-y-2">
                  <div className="flex items-center justify-between px-1 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                    <span>{group.label}</span>
                    <span>{Money.fromCents(group.totalCents).formatBrl()}</span>
                  </div>
                  {group.items.map((expense) => {
                    const myShare = session?.participantId
                      ? expense.getShareForParticipant(session.participantId)
                      : null;
                    const isShared = expense.isSharedWithGroup();
                    const isFromOthersSplit =
                      viewScope === 'me' &&
                      Boolean(session?.participantId) &&
                      isShared &&
                      expense.paidByParticipantId !== session?.participantId;
                    const isMySplit =
                      viewScope === 'me' &&
                      Boolean(session?.participantId) &&
                      isShared &&
                      expense.paidByParticipantId === session?.participantId;

                    return (
                      <AppCard
                        key={expense.id}
                        className={`p-3.5 ${
                          isFromOthersSplit
                            ? 'border-l-4 border-l-pink-500 bg-pink-500/[0.03] dark:bg-pink-500/[0.06]'
                            : isMySplit
                              ? 'border-l-4 border-l-zinc-400 dark:border-l-zinc-600'
                              : ''
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <CategoryBadge category={expense.category} />
                              {isFromOthersSplit && (
                                <span className="rounded-full bg-pink-500/15 px-2 py-0.5 text-[10px] font-semibold text-pink-600 dark:text-pink-300">
                                  Raxa • {participantMap.get(expense.paidByParticipantId) ?? 'Grupo'}
                                </span>
                              )}
                              {isMySplit && (
                                <span className="rounded-full bg-zinc-200/80 px-2 py-0.5 text-[10px] font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                                  Raxa • Você pagou
                                </span>
                              )}
                              {expense.isPlanned() && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-pink-500/10 px-2 py-0.5 text-[10px] font-semibold text-pink-600 dark:text-pink-300">
                                  <Clock className="h-3 w-3" />
                                  Previsto
                                </span>
                              )}
                              {groupBy === 'category' && (
                                <span className="text-xs text-zinc-400">
                                  {formatBrDate(expense.date)}
                                </span>
                              )}
                            </div>
                            <p className="truncate text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                              {expense.description}
                            </p>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">
                              {isFromOthersSplit
                                ? `Total da conta: ${expense.amount.formatBrl()}`
                                : participantMap.get(expense.paidByParticipantId) ?? '—'}
                              {!isFromOthersSplit &&
                              expense.splits.length > 1 &&
                              myShare &&
                              myShare.isPositive()
                                ? ` • Sua parte: ${myShare.formatBrl()}`
                                : ''}
                              {expense.note ? ` • ${expense.note}` : ''}
                            </p>
                          </div>

                          <div className="flex flex-col items-end gap-2">
                            <span className="text-sm font-bold text-zinc-950 dark:text-zinc-50">
                              {isFromOthersSplit && myShare && myShare.isPositive()
                                ? myShare.formatBrl()
                                : expense.amount.formatBrl()}
                            </span>
                            <div className="flex items-center gap-1">
                              <button
                                onClick={() => {
                                  setConfirmPlannedMode(false);
                                  setEditingExpense(expense);
                                  setExpenseModalOpen(true);
                                }}
                                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                                aria-label="Editar"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={() => {
                                  if (window.confirm(`Remover "${expense.description}"?`)) {
                                    void deleteExpense(expense.id);
                                  }
                                }}
                                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-rose-500 dark:hover:bg-zinc-800"
                                aria-label="Remover"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </AppCard>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'previstos' && (
        <div className="space-y-3">
          {plannedExpenses.length === 0 ? (
            <AppCard className="py-10 text-center">
              <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-pink-500/70" />
              <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                Nenhum gasto previsto pendente
              </p>
              <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                Toque em + Novo Gasto e selecione &quot;Previsto&quot;.
              </p>
            </AppCard>
          ) : (
            plannedExpenses.map((expense) => (
              <AppCard key={expense.id} className="p-3.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2">
                      <CategoryBadge category={expense.category} />
                      <span className="text-xs text-zinc-400">{formatBrDate(expense.date)}</span>
                    </div>
                    <p className="truncate text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                      {expense.description}
                    </p>
                    <p className="text-xs font-bold text-pink-500">
                      {expense.amount.formatBrl()}
                    </p>
                  </div>

                  <AppButton
                    onClick={() => {
                      setConfirmPlannedMode(true);
                      setEditingExpense(expense);
                      setExpenseModalOpen(true);
                    }}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Concluir
                  </AppButton>
                </div>
              </AppCard>
            ))
          )}
        </div>
      )}

      {tab === 'divisao' && (
        <div className="space-y-4">
          <AppCard>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Quem deve a quem
            </h2>
            {settlements.transfers.length === 0 ? (
              <div className="flex items-center gap-2 py-4 text-sm text-pink-500">
                <CheckCircle2 className="h-5 w-5" />
                Tudo acertado!
              </div>
            ) : (
              <div className="space-y-2.5">
                {settlements.transfers.map((t) => {
                  const key = `${t.fromParticipantId}-${t.toParticipantId}`;
                  const isExpanded = expandedTransferKey === key;
                  const canSettle = session?.participantId === t.toParticipantId;

                  return (
                    <div
                      key={key}
                      className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950"
                    >
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <div className="flex items-center gap-1.5 font-medium text-zinc-900 dark:text-zinc-100">
                          <span>{t.fromName}</span>
                          <ArrowRight className="h-4 w-4 text-pink-500" />
                          <span>{t.toName}</span>
                        </div>
                        <span className="font-bold text-pink-500">{t.amount.formatBrl()}</span>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedTransferKey(isExpanded ? null : key)
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                        >
                          {isExpanded ? (
                            <>
                              Ocultar detalhes <ChevronUp className="h-3.5 w-3.5" />
                            </>
                          ) : (
                            <>
                              Ver detalhes <ChevronDown className="h-3.5 w-3.5" />
                            </>
                          )}
                        </button>

                        {canSettle && (
                          <button
                            type="button"
                            onClick={() => setSettlingTransfer(t)}
                            className="inline-flex items-center gap-1 rounded-xl bg-pink-500 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-pink-600"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Acertar
                          </button>
                        )}
                      </div>

                      {isExpanded && (
                        <div className="mt-2.5 space-y-1.5 border-t border-zinc-200/80 pt-2.5 dark:border-zinc-800">
                          {t.breakdown.length === 0 ? (
                            <p className="text-[11px] text-zinc-400">
                              Compensação indireta entre saldos do grupo.
                            </p>
                          ) : (
                            t.breakdown.map((item) => (
                              <div
                                key={`${item.id}-${item.kind}`}
                                className="flex items-center justify-between text-[11px]"
                              >
                                <span className="truncate pr-2 text-zinc-600 dark:text-zinc-400">
                                  {item.date ? `${formatBrDate(item.date)} • ` : ''}
                                  {item.description}
                                </span>
                                <span
                                  className={`shrink-0 font-semibold ${
                                    item.amount.isNegative()
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-zinc-900 dark:text-zinc-100'
                                  }`}
                                >
                                  {item.amount.isPositive() ? '+' : ''}
                                  {item.amount.formatBrl()}
                                </span>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </AppCard>

          {trip.activeSettlements.length > 0 && (
            <AppCard>
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Acertos Realizados ({trip.activeSettlements.length})
              </h2>
              <div className="space-y-2">
                {[...trip.activeSettlements]
                  .sort((a, b) => (a.date < b.date ? 1 : -1))
                  .map((s) => {
                    const canUndo =
                      isAdmin || session?.participantId === s.toParticipantId;
                    return (
                      <div
                        key={s.id}
                        className="flex items-center justify-between rounded-2xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs dark:border-zinc-800 dark:bg-zinc-950"
                      >
                        <div className="min-w-0 pr-2">
                          <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                            {participantMap.get(s.fromParticipantId) ?? '—'} →{' '}
                            {participantMap.get(s.toParticipantId) ?? '—'}
                          </p>
                          <p className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                            {formatBrDate(s.date)}
                            {s.note ? ` • ${s.note}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-pink-500">
                            {s.amount.formatBrl()}
                          </span>
                          {canUndo && (
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm('Desfazer este acerto?')) {
                                  void deleteSettlement(s.id);
                                }
                              }}
                              className="rounded-lg p-1 text-zinc-400 hover:text-rose-500"
                              aria-label="Desfazer acerto"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
              </div>
            </AppCard>
          )}

          <AppCard>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Saldos
            </h2>
            <div className="space-y-2.5">
              {settlements.balances.map((b) => (
                <div
                  key={b.participantId}
                  className="flex items-center justify-between border-b border-zinc-100 pb-2 last:border-0 last:pb-0 dark:border-zinc-800/70"
                >
                  <div>
                    <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                      {b.name}
                    </p>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      Pagou {b.totalPaid.formatBrl()} • Parte {b.totalOwed.formatBrl()}
                      {b.settledSent.isPositive()
                        ? ` • Acertou +${b.settledSent.formatBrl()}`
                        : ''}
                      {b.settledReceived.isPositive()
                        ? ` • Recebeu -${b.settledReceived.formatBrl()}`
                        : ''}
                    </p>
                  </div>
                  <span
                    className={`text-sm font-bold ${
                      b.netBalance.isPositive()
                        ? 'text-pink-500'
                        : b.netBalance.isNegative()
                          ? 'text-rose-500'
                          : 'text-zinc-400'
                    }`}
                  >
                    {b.netBalance.isPositive() ? '+' : ''}
                    {b.netBalance.formatBrl()}
                  </span>
                </div>
              ))}
            </div>
          </AppCard>
        </div>
      )}

      {tab === 'config' && (
        <div className="space-y-4">
          {session?.participantId && (
            <AppCard>
              <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Meu Orçamento ({activeProfileName ?? 'Eu'})
              </h2>
              <form onSubmit={handleUpdateMyBudget} className="flex gap-2">
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  value={myBudgetInput}
                  onChange={(e) => setMyBudgetInput(e.target.value)}
                  className="min-w-0 flex-1 rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-950 focus:border-pink-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
                  required
                />
                <AppButton type="submit">Salvar</AppButton>
              </form>
            </AppCard>
          )}

          <AppCard>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                Participantes ({trip.participants.length})
              </h2>
              {isAdmin && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-pink-500/10 px-2 py-0.5 text-[10px] font-semibold text-pink-500">
                  <Shield className="h-3 w-3" />
                  ADM
                </span>
              )}
            </div>

            <div className="mb-3 space-y-2">
              {trip.participants.map((p) => {
                const isParticipantAdmin = p.role === 'admin' || p.userId === trip.adminUserId;
                return (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-2xl border border-zinc-200 bg-zinc-50 px-3 py-2.5 dark:border-zinc-800 dark:bg-zinc-950"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-zinc-950 dark:text-zinc-50">
                          {p.name}
                        </span>
                        {isParticipantAdmin && (
                          <span className="rounded bg-pink-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-pink-500">
                            ADM
                          </span>
                        )}
                      </div>
                      {p.username && (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">{p.username}</p>
                      )}
                    </div>

                    {isAdmin && !isParticipantAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Remover "${p.name}"?`)) {
                            void removeParticipant(p.id);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-rose-500/10 px-2.5 py-1.5 text-xs font-medium text-rose-500 hover:bg-rose-500/20"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                        Remover
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <form onSubmit={handleAddPerson} className="flex gap-2">
              <input
                type="text"
                placeholder="Convidado sem conta..."
                value={newPersonName}
                onChange={(e) => setNewPersonName(e.target.value)}
                className="min-w-0 flex-1 rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-pink-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
              />
              <AppButton type="submit">
                <UserPlus className="h-4 w-4" />
              </AppButton>
            </form>
          </AppCard>

          <AppCard>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Exportar
            </h2>
            <AppButton variant="secondary" fullWidth onClick={exportCsv}>
              <Download className="h-4 w-4" />
              Baixar CSV (Excel)
            </AppButton>
          </AppCard>

          <AppCard>
            <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Viagem
            </h2>
            <form onSubmit={handleUpdateTrip} className="space-y-3">
              <AppInput
                label="Destino"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                required
              />
              <div className="grid grid-cols-2 gap-3">
                <div className="min-w-0">
                  <AppInput
                    label="Início"
                    type="date"
                    value={editStart}
                    onChange={(e) => setEditStart(e.target.value)}
                    required
                  />
                </div>
                <div className="min-w-0">
                  <AppInput
                    label="Fim"
                    type="date"
                    value={editEnd}
                    onChange={(e) => setEditEnd(e.target.value)}
                    required
                  />
                </div>
              </div>
              <AppButton type="submit" fullWidth>
                Salvar
              </AppButton>
            </form>
          </AppCard>
        </div>
      )}

      {/* Floating Action Button */}
      <div className="fixed right-0 bottom-0 left-0 z-30 mx-auto max-w-lg px-4 pb-safe pointer-events-none">
        <div className="flex justify-end pb-2">
          <button
            onClick={() => {
              setConfirmPlannedMode(false);
              setEditingExpense(null);
              setExpenseModalOpen(true);
            }}
            className="pointer-events-auto inline-flex items-center gap-2 rounded-full bg-pink-500 px-5 py-3.5 text-sm font-bold text-white shadow-lg shadow-pink-500/30 transition active:scale-95 hover:bg-pink-600"
          >
            <Plus className="h-5 w-5" />
            Novo Gasto
          </button>
        </div>
      </div>

      <ExpenseFormModal
        open={expenseModalOpen}
        participants={trip.participants}
        initialExpense={editingExpense}
        confirmPlannedMode={confirmPlannedMode}
        onClose={() => {
          setExpenseModalOpen(false);
          setEditingExpense(null);
          setConfirmPlannedMode(false);
        }}
        onSubmit={handleSaveExpense}
      />

      <SettleDebtModal
        open={Boolean(settlingTransfer)}
        transfer={settlingTransfer}
        onClose={() => setSettlingTransfer(null)}
        onConfirm={recordSettlement}
      />
    </div>
  );
}
