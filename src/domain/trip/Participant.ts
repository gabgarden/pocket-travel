import { ValidationError } from '../shared/DomainError.ts';
import { Money } from '../shared/Money.ts';

export type ParticipantRole = 'admin' | 'member';

export interface CreateParticipantProps {
  id: string;
  userId?: string;
  username?: string;
  name: string;
  role?: ParticipantRole;
  personalBudget?: Money;
}

export class Participant {
  private readonly _id: string;
  private readonly _userId?: string;
  private readonly _username?: string;
  private readonly _name: string;
  private readonly _role: ParticipantRole;
  private _personalBudget: Money;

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
    this._userId = props.userId?.trim() || undefined;
    this._username = props.username?.trim() || undefined;
    this._name = trimmedName;
    this._role = props.role ?? 'member';
    this._personalBudget = budget;
  }

  static create(
    id: string,
    name: string,
    personalBudget: Money = Money.zero(),
    options?: { userId?: string; username?: string; role?: ParticipantRole }
  ): Participant {
    return new Participant({
      id,
      name,
      personalBudget,
      userId: options?.userId,
      username: options?.username,
      role: options?.role,
    });
  }

  static reconstitute(props: CreateParticipantProps): Participant {
    return new Participant(props);
  }

  get id(): string {
    return this._id;
  }

  get userId(): string | undefined {
    return this._userId;
  }

  get username(): string | undefined {
    return this._username;
  }

  get name(): string {
    return this._name;
  }

  get role(): ParticipantRole {
    return this._role;
  }

  get personalBudget(): Money {
    return this._personalBudget;
  }

  updatePersonalBudget(budget: Money): void {
    if (budget.isNegative()) {
      throw new ValidationError('Orçamento individual não pode ser negativo.');
    }
    this._personalBudget = budget;
  }
}
