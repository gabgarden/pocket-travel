import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { appClock } from '../../../infra/container.ts';
import { AppButton, AppInput, ModalSheet } from '../ui/Primitives.tsx';

interface CreateTripModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: {
    name: string;
    startDate: string;
    endDate: string;
    totalBudgetBrl: number;
    participantNames: string[];
  }) => Promise<unknown>;
}

export function CreateTripModal({ open, onClose, onSubmit }: CreateTripModalProps) {
  const today = appClock.today();
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [budget, setBudget] = useState('2000');
  const [guests, setGuests] = useState<string[]>([]);
  const [newGuest, setNewGuest] = useState('');
  const [saving, setSaving] = useState(false);

  const handleAddGuest = () => {
    const trimmed = newGuest.trim();
    if (!trimmed) return;
    setGuests((prev) => [...prev, trimmed]);
    setNewGuest('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const parsedBudget = Number(budget.replace(',', '.')) || 0;
    const res = await onSubmit({
      name,
      startDate,
      endDate,
      totalBudgetBrl: parsedBudget,
      participantNames: guests,
    });
    setSaving(false);
    if (res) {
      setName('');
      setGuests([]);
      onClose();
    }
  };

  return (
    <ModalSheet open={open} title="Nova Viagem" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <AppInput
          label="Destino"
          placeholder="Ex: Maceió"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />

        <div className="grid grid-cols-2 gap-3">
          <div className="min-w-0">
            <AppInput
              label="Início"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              required
            />
          </div>
          <div className="min-w-0">
            <AppInput
              label="Fim"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              required
            />
          </div>
        </div>

        <AppInput
          label="Seu Orçamento (R$)"
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0"
          placeholder="2000"
          value={budget}
          onChange={(e) => setBudget(e.target.value)}
          required
        />

        <div className="space-y-2">
          <span className="block text-xs font-medium text-zinc-500 dark:text-zinc-400">
            Convidados sem conta (opcional)
          </span>
          {guests.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {guests.map((p, idx) => (
                <span
                  key={`${p}-${idx}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-100 px-3 py-1 text-xs font-medium text-zinc-800 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                >
                  {p}
                  <button
                    type="button"
                    onClick={() => setGuests((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-zinc-400 hover:text-rose-500"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Nome..."
              value={newGuest}
              onChange={(e) => setNewGuest(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddGuest();
                }
              }}
              className="min-w-0 flex-1 rounded-2xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-950 placeholder:text-zinc-400 focus:border-pink-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-50"
            />
            <AppButton type="button" variant="secondary" onClick={handleAddGuest}>
              <Plus className="h-4 w-4" />
            </AppButton>
          </div>
        </div>

        <AppButton type="submit" fullWidth disabled={saving}>
          {saving ? 'Criando...' : 'Criar Viagem'}
        </AppButton>
      </form>
    </ModalSheet>
  );
}
