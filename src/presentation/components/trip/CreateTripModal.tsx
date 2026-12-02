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
    creatorPin?: string;
  }) => Promise<unknown>;
}

export function CreateTripModal({ open, onClose, onSubmit }: CreateTripModalProps) {
  const today = appClock.today();
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState(today);
  const [endDate, setEndDate] = useState(today);
  const [budget, setBudget] = useState('2000');
  const [participants, setParticipants] = useState<string[]>(['Eu']);
  const [newParticipant, setNewParticipant] = useState('');
  const [creatorPin, setCreatorPin] = useState('');
  const [saving, setSaving] = useState(false);

  const handleAddParticipant = () => {
    const trimmed = newParticipant.trim();
    if (!trimmed) return;
    setParticipants((prev) => [...prev, trimmed]);
    setNewParticipant('');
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
      participantNames: participants,
      creatorPin: creatorPin.length === 4 ? creatorPin : undefined,
    });
    setSaving(false);
    if (res) {
      setName('');
      setCreatorPin('');
      setParticipants(['Eu']);
      onClose();
    }
  };

  return (
    <ModalSheet open={open} title="Nova Viagem" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <AppInput
          label="Destino / Nome da viagem"
          placeholder="Ex: Férias em Maceió"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />

        <div className="grid grid-cols-2 gap-3">
          <AppInput
            label="Início"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            required
          />
          <AppInput
            label="Fim"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            required
          />
        </div>

        <AppInput
          label="Orçamento Inicial por Pessoa / Viagem (R$)"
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
          <span className="text-xs font-medium text-slate-400">
            Participantes (o primeiro perfil será o seu)
          </span>
          <div className="flex flex-wrap gap-2">
            {participants.map((p, idx) => (
              <span
                key={`${p}-${idx}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-800 px-3 py-1 text-xs font-medium text-slate-200"
              >
                {p}
                {participants.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setParticipants((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-slate-400 hover:text-rose-400"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))}
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              placeholder="Adicionar amigo..."
              value={newParticipant}
              onChange={(e) => setNewParticipant(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddParticipant();
                }
              }}
              className="flex-1 rounded-2xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-600 focus:border-emerald-500 focus:outline-none"
            />
            <AppButton type="button" variant="secondary" onClick={handleAddParticipant}>
              <Plus className="h-4 w-4" />
            </AppButton>
          </div>
        </div>

        <AppInput
          label="Seu PIN de 4 dígitos (para compartilhar na nuvem com amigos)"
          type="password"
          inputMode="numeric"
          maxLength={4}
          placeholder="Opcional agora (ex: 1234)"
          value={creatorPin}
          onChange={(e) => setCreatorPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
        />

        <AppButton type="submit" fullWidth disabled={saving}>
          {saving ? 'Criando...' : 'Criar Viagem'}
        </AppButton>
      </form>
    </ModalSheet>
  );
}
