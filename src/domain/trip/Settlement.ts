import { IsoDate, isValidIsoDate } from '../shared/Clock.ts';
import { ValidationError } from '../shared/DomainError.ts';
import { Money } from '../shared/Money.ts';

export interface CreateSettlementProps {
  id: string;
  fromParticipantId: string;
  toParticipantId: string;
  amount: Money;
  date: IsoDate;
  relatedExpenseId?: string | null;
  note?: string;
  createdByParticipantId?: string;
  updatedAt?: string;
  deletedAt?: string | null;
}

export class Settlement {
  private readonly _id: string;
  private readonly _fromParticipantId: string;
  private readonly _toParticipantId: string;
  private readonly _amount: Money;
  private readonly _date: IsoDate;
  private readonly _relatedExpenseId: string | null;
  private readonly _note: string;
  private readonly _createdByParticipantId: string;
  private readonly _updatedAt: string;
  private readonly _deletedAt: string | null;

  private constructor(props: CreateSettlementProps) {
    const id = props.id.trim();
    const fromId = props.fromParticipantId.trim();
    const toId = props.toParticipantId.trim();

    if (!id) throw new ValidationError('ID do acerto é obrigatório.');
    if (!fromId || !toId) throw new ValidationError('Participantes do acerto são obrigatórios.');
    if (fromId === toId) throw new ValidationError('Pagador e recebedor devem ser diferentes.');
    if (!props.amount.isPositive()) {
      throw new ValidationError('O valor do acerto deve ser maior que zero.');
    }
    if (!isValidIsoDate(props.date)) {
      throw new ValidationError(`Data inválida no acerto: ${props.date}`);
    }

    this._id = id;
    this._fromParticipantId = fromId;
    this._toParticipantId = toId;
    this._amount = props.amount;
    this._date = props.date;
    this._relatedExpenseId = props.relatedExpenseId?.trim() || null;
    this._note = (props.note ?? '').trim();
    this._createdByParticipantId = (props.createdByParticipantId ?? toId).trim();
    this._updatedAt = props.updatedAt ?? `${props.date}T00:00:00.000Z`;
    this._deletedAt = props.deletedAt ?? null;
  }

  static create(props: CreateSettlementProps): Settlement {
    return new Settlement(props);
  }

  static reconstitute(props: CreateSettlementProps): Settlement {
    return new Settlement(props);
  }

  get id(): string {
    return this._id;
  }

  get fromParticipantId(): string {
    return this._fromParticipantId;
  }

  get toParticipantId(): string {
    return this._toParticipantId;
  }

  get amount(): Money {
    return this._amount;
  }

  get date(): IsoDate {
    return this._date;
  }

  get relatedExpenseId(): string | null {
    return this._relatedExpenseId;
  }

  get note(): string {
    return this._note;
  }

  get createdByParticipantId(): string {
    return this._createdByParticipantId;
  }

  get updatedAt(): string {
    return this._updatedAt;
  }

  get deletedAt(): string | null {
    return this._deletedAt;
  }

  isDeleted(): boolean {
    return this._deletedAt !== null;
  }

  markDeleted(deletedAtIso: string): Settlement {
    return new Settlement({
      id: this._id,
      fromParticipantId: this._fromParticipantId,
      toParticipantId: this._toParticipantId,
      amount: this._amount,
      date: this._date,
      relatedExpenseId: this._relatedExpenseId,
      note: this._note,
      createdByParticipantId: this._createdByParticipantId,
      updatedAt: deletedAtIso,
      deletedAt: deletedAtIso,
    });
  }
}
