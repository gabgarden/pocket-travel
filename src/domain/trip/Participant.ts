import { ValidationError } from '../shared/DomainError.ts';
import { Money } from '../shared/Money.ts';

export interface CreateParticipantProps {
  id: string;
  name: string;
  personalBudget?: Money;
  hasPin?: boolean;
}

export class Participant {
  private readonly _id: string;
  private readonly _name: string;
  private _personalBudget: Money;
  private _hasPin: boolean;

  private constructor(props: CreateParticipantProps) {
    const trimmedId = props.id.trim();
    const trimmedName = props.name.trim();
    if (!trimmedId) {
      throw new ValidationError('ID do participante é obrigatório.');
    }
    if (!trimmedName) {
      throw new ValidationError('Nome do participante não pode ser vazio.');
    }
    const budget = props.personalBudget ?? Money.zero();
    if (budget.isNegative()) {
      throw new ValidationError('Orçamento individual não pode ser negativo.');
    }

    this._id = trimmedId;
    this._name = trimmedName;
    this._personalBudget = budget;
    this._hasPin = props.hasPin ?? false;
  }

  static create(
    id: string,
    name: string,
    personalBudget: Money = Money.zero(),
    hasPin = false
  ): Participant {
    return new Participant({ id, name, personalBudget, hasPin });
  }

  static reconstitute(props: CreateParticipantProps): Participant {
    return new Participant(props);
  }

  get id(): string {
    return this._id;
  }

  get name(): string {
    return this._name;
  }

  get personalBudget(): Money {
    return this._personalBudget;
  }

  get hasPin(): boolean {
    return this._hasPin;
  }

  updatePersonalBudget(budget: Money): void {
    if (budget.isNegative()) {
      throw new ValidationError('Orçamento individual não pode ser negativo.');
    }
    this._personalBudget = budget;
  }

  markPinConfigured(): void {
    this._hasPin = true;
  }
}
