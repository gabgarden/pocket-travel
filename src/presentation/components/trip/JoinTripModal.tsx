import React, { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { AppButton, AppInput, ModalSheet } from '../ui/Primitives.tsx';

interface JoinTripModalProps {
  open: boolean;
  onClose: () => void;
  onJoin: (inviteCode: string, personalBudgetBrl?: number) => Promise<string | null>;
  onJoined: (tripId: string) => void;
}

export function JoinTripModal({ open, onClose, onJoin, onJoined }: JoinTripModalProps) {
  const [inviteCode, setInviteCode] = useState('');
  const [personalBudget, setPersonalBudget] = useState('2000');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    setBusy(true);
    const budgetVal = Number(personalBudget.replace(',', '.'));
    const tripId = await onJoin(
      inviteCode,
      Number.isFinite(budgetVal) && budgetVal >= 0 ? budgetVal : undefined
    );
    setBusy(false);
    if (tripId) {
      setInviteCode('');
      onClose();
      onJoined(tripId);
    }
  };

  return (
    <ModalSheet open={open} title="Entrar em Viagem" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <p className="text-xs text-slate-400">
          Você entrará automaticamente com a sua conta logada.
        </p>

        <AppInput
          label="Código de Convite da Viagem"
          placeholder="Ex: RIO-4829"
          value={inviteCode}
          onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
          required
          autoFocus
        />

        <AppInput
          label="Seu Orçamento Individual (R$)"
          type="number"
          inputMode="decimal"
          step="0.01"
          min="0"
          value={personalBudget}
          onChange={(e) => setPersonalBudget(e.target.value)}
          required
        />

        <AppButton type="submit" fullWidth disabled={busy}>
          <KeyRound className="h-4 w-4" />
          {busy ? 'Entrando...' : 'Entrar na Viagem'}
        </AppButton>
      </form>
    </ModalSheet>
  );
}
