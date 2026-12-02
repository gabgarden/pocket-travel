import React, { useState } from 'react';
import { KeyRound, Search } from 'lucide-react';
import { PersistedTripRecord } from '../../../infra/persistence/TripPersistenceMapper.ts';
import { AppButton, AppInput, ModalSheet } from '../ui/Primitives.tsx';

interface JoinTripModalProps {
  open: boolean;
  onClose: () => void;
  onLookup: (code: string) => Promise<PersistedTripRecord | null>;
  onJoin: (payload: {
    tripId: string;
    participantId?: string;
    newParticipantName?: string;
    personalBudgetBrl?: number;
    pin: string;
  }) => Promise<string | null>;
  onJoined: (tripId: string) => void;
}

export function JoinTripModal({
  open,
  onClose,
  onLookup,
  onJoin,
  onJoined,
}: JoinTripModalProps) {
  const [inviteCode, setInviteCode] = useState('');
  const [foundTrip, setFoundTrip] = useState<PersistedTripRecord | null>(null);
  const [selectedParticipantId, setSelectedParticipantId] = useState<string>('');
  const [newName, setNewName] = useState('');
  const [personalBudget, setPersonalBudget] = useState('2000');
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    setBusy(true);
    const trip = await onLookup(inviteCode);
    setBusy(false);
    if (trip) {
      setFoundTrip(trip);
      setSelectedParticipantId(trip.participants[0]?.id ?? 'new');
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!foundTrip || !/^\d{4}$/.test(pin)) return;
    setBusy(true);
    const isNew = selectedParticipantId === 'new';
    const joinedId = await onJoin({
      tripId: foundTrip.id,
      participantId: isNew ? undefined : selectedParticipantId,
      newParticipantName: isNew ? newName : undefined,
      personalBudgetBrl: isNew ? Number(personalBudget.replace(',', '.')) || 0 : undefined,
      pin,
    });
    setBusy(false);
    if (joinedId) {
      setInviteCode('');
      setFoundTrip(null);
      setPin('');
      setNewName('');
      onClose();
      onJoined(joinedId);
    }
  };

  const resetAndClose = () => {
    setFoundTrip(null);
    setPin('');
    onClose();
  };

  return (
    <ModalSheet open={open} title="Entrar em Viagem" onClose={resetAndClose}>
      {!foundTrip ? (
        <form onSubmit={handleLookup} className="space-y-4">
          <AppInput
            label="Código de Convite da Viagem"
            placeholder="Ex: RIO-4829"
            value={inviteCode}
            onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
            required
            autoFocus
          />
          <AppButton type="submit" fullWidth disabled={busy}>
            <Search className="h-4 w-4" />
            {busy ? 'Buscando...' : 'Buscar Viagem'}
          </AppButton>
        </form>
      ) : (
        <form onSubmit={handleJoin} className="space-y-4">
          <div className="rounded-2xl border border-slate-800 bg-slate-950 p-3">
            <p className="text-xs text-slate-400">Viagem encontrada</p>
            <p className="text-base font-bold text-slate-100">{foundTrip.name}</p>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-medium text-slate-400">Quem é você?</span>
            <div className="flex flex-wrap gap-2">
              {foundTrip.participants.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedParticipantId(p.id)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                    selectedParticipantId === p.id
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                      : 'border-slate-800 bg-slate-950 text-slate-300'
                  }`}
                >
                  {p.name}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setSelectedParticipantId('new')}
                className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition ${
                  selectedParticipantId === 'new'
                    ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                    : 'border-slate-800 bg-slate-950 text-slate-400'
                }`}
              >
                + Novo Perfil
              </button>
            </div>
          </div>

          {selectedParticipantId === 'new' && (
            <div className="space-y-3">
              <AppInput
                label="Seu Nome"
                placeholder="Ex: Lucas"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
              />
              <AppInput
                label="Seu Orçamento Individual (R$)"
                type="number"
                inputMode="decimal"
                step="0.01"
                value={personalBudget}
                onChange={(e) => setPersonalBudget(e.target.value)}
                required
              />
            </div>
          )}

          <AppInput
            label="PIN de 4 dígitos (para identificar seu perfil)"
            type="password"
            inputMode="numeric"
            pattern="\d{4}"
            maxLength={4}
            placeholder="Ex: 1234"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            required
          />

          <div className="flex gap-2">
            <AppButton
              type="button"
              variant="secondary"
              onClick={() => setFoundTrip(null)}
            >
              Voltar
            </AppButton>
            <AppButton type="submit" fullWidth disabled={busy || pin.length !== 4}>
              <KeyRound className="h-4 w-4" />
              {busy ? 'Entrando...' : 'Entrar no Perfil'}
            </AppButton>
          </div>
        </form>
      )}
    </ModalSheet>
  );
}
