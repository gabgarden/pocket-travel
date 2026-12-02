import { IsoDate, isValidIsoDate } from '../shared/Clock.ts';
import { ValidationError } from '../shared/DomainError.ts';
import { Money } from '../shared/Money.ts';
import { ExpenseCategory, isValidExpenseCategory } from './Category.ts';

export interface ExpenseSplit {
  readonly participantId: string;
  readonly amount: Money;
}

export type ExpenseStatus = 'planned' | 'completed';

export interface CreateExpenseProps {
  id: string;
  description: string;
  amount: Money;
  category: ExpenseCategory;
  date: IsoDate;
  paidByParticipantId: string;
  createdByParticipantId?: string;
  splits: ExpenseSplit[];
  status?: ExpenseStatus;
  note?: string;
  updatedAt?: string;
  deletedAt?: string | null;
}

export class Expense {
  private readonly _id: string;
  private readonly _description: string;
  private readonly _amount: Money;
  private readonly _category: ExpenseCategory;
  private readonly _date: IsoDate;
  private readonly _paidByParticipantId: string;
  private readonly _createdByParticipantId: string;
  private readonly _splits: readonly ExpenseSplit[];
  private readonly _status: ExpenseStatus;
  private readonly _note: string;
  private readonly _updatedAt: string;
  private readonly _deletedAt: string | null;

  private constructor(props: CreateExpenseProps) {
    const id = props.id.trim();
    const description = props.description.trim();
    const paidBy = props.paidByParticipantId.trim();
    const createdBy = (props.createdByParticipantId ?? paidBy).trim();

    if (!id) throw new ValidationError('ID da despesa é obrigatório.');
    if (!description) throw new ValidationError('Descrição da despesa não pode ser vazia.');
    if (!props.amount.isPositive()) {
      throw new ValidationError('O valor da despesa deve ser maior que zero.');
    }
    if (!isValidExpenseCategory(props.category)) {
      throw new ValidationError(`Categoria inválida: ${props.category}`);
    }
    if (!isValidIsoDate(props.date)) {
      throw new ValidationError(`Data inválida: ${props.date}`);
    }
    if (!paidBy) {
      throw new ValidationError('Pagador da despesa é obrigatório.');
    }
    if (props.splits.length === 0) {
      throw new ValidationError('A despesa deve ser atribuída a pelo menos um participante.');
    }

    const seenParticipants = new Set<string>();
    let totalSplitCents = 0;

    for (const split of props.splits) {
      if (!split.participantId.trim()) {
        throw new ValidationError('Participante inválido na divisão.');
      }
      if (seenParticipants.has(split.participantId)) {
        throw new ValidationError('Participante duplicado na divisão da despesa.');
      }
      if (split.amount.isNegative()) {
        throw new ValidationError('Valor dividido não pode ser negativo.');
      }
      seenParticipants.add(split.participantId);
      totalSplitCents += split.amount.cents;
    }

    if (totalSplitCents !== props.amount.cents) {
      throw new ValidationError(
        `A soma da divisão (${totalSplitCents}) deve ser igual ao valor total (${props.amount.cents}).`
      );
    }

    this._id = id;
    this._description = description;
    this._amount = props.amount;
    this._category = props.category;
    this._date = props.date;
    this._paidByParticipantId = paidBy;
    this._createdByParticipantId = createdBy || paidBy;
    this._splits = props.splits.map((s) => ({
      participantId: s.participantId.trim(),
      amount: s.amount,
    }));
    this._status = props.status ?? 'completed';
    this._note = (props.note ?? '').trim();
    this._updatedAt = props.updatedAt ?? `${props.date}T00:00:00.000Z`;
    this._deletedAt = props.deletedAt ?? null;
  }

  static create(props: CreateExpenseProps): Expense {
    return new Expense(props);
  }

  static reconstitute(props: CreateExpenseProps): Expense {
    return new Expense(props);
  }

  static buildEqualSplits(amount: Money, participantIds: readonly string[]): ExpenseSplit[] {
    if (participantIds.length === 0) {
      throw new ValidationError('Selecione pelo menos um participante para dividir.');
    }
    const shares = amount.splitEqually(participantIds.length);
    return participantIds.map((participantId, idx) => ({
      participantId,
      amount: shares[idx]!,
    }));
  }

  get id(): string {
    return this._id;
  }

  get description(): string {
    return this._description;
  }

  get amount(): Money {
    return this._amount;
  }

  get category(): ExpenseCategory {
    return this._category;
  }

  get date(): IsoDate {
    return this._date;
  }

  get paidByParticipantId(): string {
    return this._paidByParticipantId;
  }

  get createdByParticipantId(): string {
    return this._createdByParticipantId;
  }

  get splits(): readonly ExpenseSplit[] {
    return this._splits;
  }

  get note(): string {
    return this._note;
  }

  get status(): ExpenseStatus {
    return this._status;
  }

  isPlanned(): boolean {
    return this._status === 'planned';
  }

  /**
   * Returns true when the expense involves at least 2 participants
   * (either split among 2+ people, or paid by one person for someone else).
   */
  isSharedWithGroup(): boolean {
    if (this._splits.length >= 2) return true;
    return (
      this._splits.length === 1 &&
      this._splits[0]!.participantId !== this._paidByParticipantId
    );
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

  markDeleted(deletedAtIso: string): Expense {
    return new Expense({
      id: this._id,
      description: this._description,
      amount: this._amount,
      category: this._category,
      date: this._date,
      paidByParticipantId: this._paidByParticipantId,
      createdByParticipantId: this._createdByParticipantId,
      splits: [...this._splits],
      status: this._status,
      note: this._note,
      updatedAt: deletedAtIso,
      deletedAt: deletedAtIso,
    });
  }

  getShareForParticipant(participantId: string): Money {
    const found = this._splits.find((s) => s.participantId === participantId);
    return found ? found.amount : Money.zero();
  }
}
