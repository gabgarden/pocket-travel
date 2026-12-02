import React, { useEffect, useState } from 'react';
import { EXPENSE_CATEGORIES, ExpenseCategory } from '../../../domain/trip/Category.ts';
import { Expense } from '../../../domain/trip/Expense.ts';
import { Participant } from '../../../domain/trip/Participant.ts';
import { appClock } from '../../../infra/container.ts';
import { AppButton, AppInput, ModalSheet } from '../ui/Primitives.tsx';
import { CategoryIcon } from './CategoryBadge.tsx';

interface ExpenseFormModalProps {
  open: boolean;
  participants: readonly Participant[];
  initialExpense?: Expense | null;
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
    note?: string;
  }) => Promise<boolean>;
}

export function ExpenseFormModal({
  open,
  participants,
  initialExpense,
  onClose,
  onSubmit,
}: ExpenseFormModalProps) {
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('alimentacao');
  const [date, setDate] = useState(appClock.today());
  const [paidBy, setPaidBy] = useState(participants[0]?.id ?? '');
  const [splitIds, setSplitIds] = useState<string[]>(participants.map((p) => p.id));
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
      setNote(initialExpense.note);
    } else {
      setDescription('');
      setAmount('');
      setCategory('alimentacao');
      setDate(appClock.today());
      setPaidBy(participants[0]?.id ?? '');
      setSplitIds(participants.map((p) => p.id));
      setNote('');
    }
  }, [open, initialExpense, participants]);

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
      note,
    });
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <ModalSheet
      open={open}
      title={initialExpense ? 'Editar Gasto' : 'Novo Gasto'}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <AppInput
          label="Valor (R$)"
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0.01"
          placeholder="0,00"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="text-2xl font-bold text-emerald-400"
          required
          autoFocus
        />

        <AppInput
          label="Descrição"
          placeholder="Ex: Almoço, Uber, Ingresso..."
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          required
        />

        <div className="space-y-1.5">
          <span className="text-xs font-medium text-slate-400">Categoria</span>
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
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                      : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700'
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
          <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-950/70 p-3">
            <label className="block space-y-1">
              <span className="text-xs font-medium text-slate-400">Quem pagou?</span>
              <select
                value={paidBy}
                onChange={(e) => setPaidBy(e.target.value)}
                className="w-full rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
              >
                {participants.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-1.5">
              <span className="text-xs font-medium text-slate-400">Dividir igualmente entre:</span>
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
                          ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                          : 'border-slate-800 bg-slate-900 text-slate-500'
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
          placeholder="Ex: Pago no cartão"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />

        <AppButton type="submit" fullWidth disabled={saving}>
          {saving ? 'Salvando...' : initialExpense ? 'Salvar Alterações' : 'Adicionar Gasto'}
        </AppButton>
      </form>
    </ModalSheet>
  );
}
