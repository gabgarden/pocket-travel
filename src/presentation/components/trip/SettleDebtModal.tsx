import React, { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { SettlementTransfer } from '../../../domain/trip/services/DebtSettlementService.ts';
import { appClock } from '../../../infra/container.ts';
import { AppButton, AppInput, ModalSheet } from '../ui/Primitives.tsx';

interface SettleDebtModalProps {
  open: boolean;
  transfer: SettlementTransfer | null;
  onClose: () => void;
  onConfirm: (data: {
    fromParticipantId: string;
    toParticipantId: string;
    amountBrl: number;
    date: string;
    relatedExpenseId?: string | null;
    note?: string;
  }) => Promise<boolean>;
}

type SettleMode = 'total' | 'expense' | 'custom';

export function SettleDebtModal({
  open,
  transfer,
  onClose,
  onConfirm,
}: SettleDebtModalProps) {
  const [mode, setMode] = useState<SettleMode>('total');
  const [amount, setAmount] = useState('');
  const [selectedExpenseId, setSelectedExpenseId] = useState<string>('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  const owedExpenses =
    transfer?.breakdown.filter((item) => item.kind === 'expense_owed') ?? [];

  useEffect(() => {
    if (!open || !transfer) return;
    setMode('total');
    setAmount(transfer.amount.brl.toFixed(2));
    setSelectedExpenseId(owedExpenses[0]?.id ?? '');
    setNote('');
  }, [open, transfer]);

  if (!transfer) return null;

  const handleSelectMode = (nextMode: SettleMode) => {
    setMode(nextMode);
    if (nextMode === 'total') {
      setAmount(transfer.amount.brl.toFixed(2));
      setNote('');
    } else if (nextMode === 'expense' && owedExpenses.length > 0) {
      const first = owedExpenses[0]!;
      setSelectedExpenseId(first.id);
      setAmount(first.amount.brl.toFixed(2));
      setNote(first.description);
    } else if (nextMode === 'custom') {
      setAmount('');
      setNote('');
    }
  };

  const handleSelectExpense = (expenseId: string) => {
    setSelectedExpenseId(expenseId);
    const found = owedExpenses.find((e) => e.id === expenseId);
    if (found) {
      setAmount(found.amount.brl.toFixed(2));
      setNote(found.description);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(amount.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) return;

    setSaving(true);
    const ok = await onConfirm({
      fromParticipantId: transfer.fromParticipantId,
      toParticipantId: transfer.toParticipantId,
      amountBrl: parsed,
      date: appClock.today(),
      relatedExpenseId: mode === 'expense' ? selectedExpenseId || null : null,
      note,
    });
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <ModalSheet open={open} title="Marcar como Acertado" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3 text-xs dark:border-zinc-800 dark:bg-zinc-950">
          <span className="text-zinc-500 dark:text-zinc-400">Recebendo de </span>
          <strong className="text-zinc-950 dark:text-zinc-50">{transfer.fromName}</strong>
          <span className="text-zinc-500 dark:text-zinc-400"> • Saldo atual: </span>
          <strong className="text-pink-500">{transfer.amount.formatBrl()}</strong>
        </div>

        <div className="grid grid-cols-3 gap-1 rounded-2xl bg-zinc-100 p-1 dark:bg-zinc-950">
          {(
            [
              { id: 'total', label: 'Total' },
              { id: 'expense', label: 'Por Gasto' },
              { id: 'custom', label: 'Outro Valor' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={item.id === 'expense' && owedExpenses.length === 0}
              onClick={() => handleSelectMode(item.id)}
              className={`rounded-xl py-2 text-xs font-semibold transition disabled:opacity-40 ${
                mode === item.id
                  ? 'bg-pink-500 text-white'
                  : 'text-zinc-500 dark:text-zinc-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {mode === 'expense' && owedExpenses.length > 0 && (
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-zinc-500 dark:text-zinc-400">
              Escolha o gasto
            </span>
            <div className="max-h-40 space-y-1.5 overflow-y-auto">
              {owedExpenses.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectExpense(item.id)}
                  className={`flex w-full items-center justify-between rounded-2xl border px-3 py-2 text-left text-xs transition ${
                    selectedExpenseId === item.id
                      ? 'border-pink-500 bg-pink-500/10 text-pink-600 dark:text-pink-300'
                      : 'border-zinc-200 bg-zinc-50 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300'
                  }`}
                >
                  <span className="truncate pr-2 font-medium">{item.description}</span>
                  <span className="shrink-0 font-bold">{item.amount.formatBrl()}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <AppInput
          label="Valor Recebido (R$)"
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0.01"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="text-xl font-bold text-pink-500"
          required
        />

        <AppInput
          label="Observação (opcional)"
          placeholder="Pix, dinheiro..."
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />

        <AppButton type="submit" fullWidth disabled={saving}>
          <CheckCircle2 className="h-4 w-4" />
          {saving ? 'Salvando...' : 'Confirmar Acerto'}
        </AppButton>
      </form>
    </ModalSheet>
  );
}
