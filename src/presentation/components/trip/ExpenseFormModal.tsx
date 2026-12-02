import React, { useEffect, useState } from 'react';
import { EXPENSE_CATEGORIES, ExpenseCategory } from '../../../domain/trip/Category.ts';
import { Expense, ExpenseStatus } from '../../../domain/trip/Expense.ts';
import { Participant } from '../../../domain/trip/Participant.ts';
import { appClock } from '../../../infra/container.ts';
import { AppButton, AppInput, ModalSheet } from '../ui/Primitives.tsx';
import { CategoryIcon } from './CategoryBadge.tsx';

interface ExpenseFormModalProps {
  open: boolean;
  participants: readonly Participant[];
  initialExpense?: Expense | null;
  confirmPlannedMode?: boolean;
  onClose: () => void;
  onSubmit: (data: {
    expenseId?: string;
    description: string;
    amountBrl: number;
    category: ExpenseCategory;
    date: string;
    paidByParticipantId: string;
    splitMode: 'equal' | 'exact';
    splitParticipantIds?: string[];
    status: ExpenseStatus;
    note?: string;
  }) => Promise<boolean>;
}

export function ExpenseFormModal({
  open,
  participants,
  initialExpense,
  confirmPlannedMode = false,
  onClose,
  onSubmit,
}: ExpenseFormModalProps) {
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('alimentacao');
  const [date, setDate] = useState(appClock.today());
  const [paidBy, setPaidBy] = useState(participants[0]?.id ?? '');
  const [splitIds, setSplitIds] = useState<string[]>(participants.map((p) => p.id));
  const [status, setStatus] = useState<ExpenseStatus>('completed');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (initialExpense) {
      setDescription(initialExpense.description);
      setAmount(initialExpense.amount.brl.toFixed(2));
      setCategory(initialExpense.category);
      setDate(initialExpense.date);
      setPaidBy(initialExpense.paidByParticipantId);
      setSplitIds(initialExpense.splits.map((s) => s.participantId));
      setStatus(confirmPlannedMode ? 'completed' : initialExpense.status);
      setNote(initialExpense.note);
    } else {
      setDescription('');
      setAmount('');
      setCategory('alimentacao');
      setDate(appClock.today());
      setPaidBy(participants[0]?.id ?? '');
      setSplitIds(participants.map((p) => p.id));
      setStatus('completed');
      setNote('');
    }
  }, [open, initialExpense, confirmPlannedMode, participants]);

  const toggleSplitParticipant = (id: string) => {
    setSplitIds((prev) => {
      if (prev.includes(id)) {
        return prev.length > 1 ? prev.filter((item) => item !== id) : prev;
      }
      return [...prev, id];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = Number(amount.replace(',', '.'));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) return;

    setSaving(true);
    const ok = await onSubmit({
      expenseId: initialExpense?.id,
      description,
      amountBrl: parsedAmount,
      category,
      date,
      paidByParticipantId: paidBy,
      splitMode: 'equal',
      splitParticipantIds: splitIds,
      status: confirmPlannedMode ? 'completed' : status,
      note,
    });
    setSaving(false);
    if (ok) onClose();
  };

  const modalTitle = confirmPlannedMode
    ? 'Concluir Gasto Previsto'
    : initialExpense
      ? 'Editar Gasto'
      : 'Novo Gasto';

  return (
    <ModalSheet open={open} title={modalTitle} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {!confirmPlannedMode && (
          <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-zinc-100 p-1 dark:bg-zinc-950">
            <button
              type="button"
              onClick={() => setStatus('completed')}
              className={`rounded-xl py-2 text-xs font-semibold transition ${
                status === 'completed'
                  ? 'bg-pink-500 text-white'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              Pago
            </button>
            <button
              type="button"
              onClick={() => setStatus('planned')}
              className={`rounded-xl py-2 text-xs font-semibold transition ${
                status === 'planned'
                  ? 'bg-pink-500 text-white'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              Previsto
            </button>
          </div>
        )}

        <AppInput
          label="Valor (R$)"
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0.01"
          placeholder="0,00"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="text-2xl font-bold text-pink-500"
          required
          autoFocus
        />

        <AppInput
          label="Descrição"
          placeholder="Almoço, Uber, Ingresso..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          required
        />

        <div className="space-y-1.5">
          <span className="block text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Categoria
          </span>
          <div className="grid grid-cols-3 gap-2">
            {EXPENSE_CATEGORIES.map((cat) => {
              const active = category === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`flex items-center justify-center gap-1.5 rounded-2xl border px-2.5 py-2.5 text-xs font-medium transition ${
                    active
                      ? 'border-pink-500 bg-pink-500/10 text-pink-600 dark:text-pink-300'
                      : 'border-zinc-200 bg-zinc-50 text-zinc-500 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400'
                  }`}
                >
                  <CategoryIcon category={cat.id} className="h-3.5 w-3.5" />
                  {cat.label}
                </button>
              );
            })}
          </div>
        </div>

        <AppInput
          label="Data"
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          required
        />

        {participants.length > 1 && (
          <div className="space-y-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-950/70">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Quem pagou?
              </span>
              <select
                value={paidBy}
                onChange={(e) => setPaidBy(e.target.value)}
                className="w-full rounded-xl border border-zinc-200 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-pink-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
              >
                {participants.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                Dividir entre:
              </span>
              <div className="flex flex-wrap gap-2">
                {participants.map((p) => {
                  const selected = splitIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => toggleSplitParticipant(p.id)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                        selected
                          ? 'border-pink-500 bg-pink-500/15 text-pink-600 dark:text-pink-300'
                          : 'border-zinc-200 bg-white text-zinc-400 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-500'
                      }`}
                    >
                      {p.name}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        <AppInput
          label="Observação (opcional)"
          placeholder="Cartão, Pix..."
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />

        <AppButton type="submit" fullWidth disabled={saving}>
          {saving
            ? 'Salvando...'
            : confirmPlannedMode
              ? 'Confirmar Conclusão'
              : initialExpense
                ? 'Salvar'
                : 'Adicionar'}
        </AppButton>
      </form>
    </ModalSheet>
  );
}
