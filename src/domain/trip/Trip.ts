import { IsoDate, compareIsoDates, isValidIsoDate } from '../shared/Clock.ts';
import { NotFoundError, ValidationError } from '../shared/DomainError.ts';
import { Money } from '../shared/Money.ts';
import { Expense } from './Expense.ts';
import { Participant } from './Participant.ts';
import { Settlement } from './Settlement.ts';

export interface CreateTripProps {
  id: string;
  inviteCode?: string;
  adminUserId?: string;
  name: string;
  startDate: IsoDate;
  endDate: IsoDate;
  totalBudget: Money;
  participants: Participant[];
  createdAt: string;
}

export interface ReconstituteTripProps extends CreateTripProps {
  expenses: Expense[];
  settlements?: Settlement[];
  version: number;
}

export class Trip {
  private readonly _id: string;
  private readonly _inviteCode: string;
  private readonly _adminUserId?: string;
  private _name: string;
  private _startDate: IsoDate;
  private _endDate: IsoDate;
  private _totalBudget: Money;
  private _participants: Participant[];
  private _expenses: Expense[];
  private _settlements: Settlement[];
  private _version: number;
  private readonly _createdAt: string;

  private constructor(props: ReconstituteTripProps) {
    const id = props.id.trim();
    const name = props.name.trim();

    if (!id) throw new ValidationError('ID da viagem é obrigatório.');
    if (!name) throw new ValidationError('Nome da viagem não pode ser vazio.');
    if (!isValidIsoDate(props.startDate) || !isValidIsoDate(props.endDate)) {
      throw new ValidationError('Datas de início e fim devem estar no formato YYYY-MM-DD.');
    }
    if (compareIsoDates(props.endDate, props.startDate) < 0) {
      throw new ValidationError('A data final não pode ser anterior à data inicial.');
    }
    if (props.totalBudget.isNegative()) {
      throw new ValidationError('O orçamento total não pode ser negativo.');
    }
    if (props.participants.length === 0) {
      throw new ValidationError('A viagem deve ter pelo menos 1 participante.');
    }

    const participantIds = new Set<string>();
    for (const p of props.participants) {
      if (participantIds.has(p.id)) {
        throw new ValidationError('Participantes duplicados na viagem.');
      }
      participantIds.add(p.id);
    }

    if (!Number.isInteger(props.version) || props.version < 1) {
      throw new ValidationError('Versão da viagem inválida.');
    }

    this._id = id;
    this._inviteCode = (props.inviteCode ?? id.slice(0, 6)).toUpperCase();
    this._adminUserId = props.adminUserId?.trim() || undefined;
    this._name = name;
    this._startDate = props.startDate;
    this._endDate = props.endDate;
    this._totalBudget = props.totalBudget;
    this._participants = [...props.participants];
    this._expenses = [];
    this._settlements = [];
    this._version = props.version;
    this._createdAt = props.createdAt;

    for (const expense of props.expenses) {
      this.assertExpenseParticipantsExist(expense);
      this._expenses.push(expense);
    }

    for (const settlement of props.settlements ?? []) {
      this.assertSettlementParticipantsExist(settlement);
      this._settlements.push(settlement);
    }
  }

  static create(props: CreateTripProps): Trip {
    return new Trip({
      ...props,
      expenses: [],
      version: 1,
    });
  }

  static reconstitute(props: ReconstituteTripProps): Trip {
    return new Trip(props);
  }

  get id(): string {
    return this._id;
  }

  get inviteCode(): string {
    return this._inviteCode;
  }

  get adminUserId(): string | undefined {
    return this._adminUserId;
  }

  get name(): string {
    return this._name;
  }

  get startDate(): IsoDate {
    return this._startDate;
  }

  get endDate(): IsoDate {
    return this._endDate;
  }

  get totalBudget(): Money {
    return this._totalBudget;
  }

  get participants(): readonly Participant[] {
    return this._participants;
  }

  /** All expenses including soft-deleted ones (used for persistence & sync). */
  get expenses(): readonly Expense[] {
    return this._expenses;
  }

  /** Active (non-deleted) expenses used for budget & settlement calculations. */
  get activeExpenses(): readonly Expense[] {
    return this._expenses.filter((e) => !e.isDeleted());
  }

  get settlements(): readonly Settlement[] {
    return this._settlements;
  }

  get activeSettlements(): readonly Settlement[] {
    return this._settlements.filter((s) => !s.isDeleted());
  }

  get version(): number {
    return this._version;
  }

  get createdAt(): string {
    return this._createdAt;
  }

  isAdmin(userId?: string): boolean {
    if (!userId || !this._adminUserId) return false;
    return this._adminUserId === userId;
  }

  findParticipantByUserId(userId: string): Participant | undefined {
    return this._participants.find((p) => p.userId === userId);
  }

  updateDetails(params: {
    name: string;
    startDate: IsoDate;
    endDate: IsoDate;
    totalBudget: Money;
  }): void {
    const trimmedName = params.name.trim();
    if (!trimmedName) throw new ValidationError('Nome da viagem não pode ser vazio.');
    if (!isValidIsoDate(params.startDate) || !isValidIsoDate(params.endDate)) {
      throw new ValidationError('Datas inválidas.');
    }
    if (compareIsoDates(params.endDate, params.startDate) < 0) {
      throw new ValidationError('A data final não pode ser anterior à data inicial.');
    }
    if (params.totalBudget.isNegative()) {
      throw new ValidationError('O orçamento total não pode ser negativo.');
    }

    this._name = trimmedName;
    this._startDate = params.startDate;
    this._endDate = params.endDate;
    this._totalBudget = params.totalBudget;
  }

  addParticipant(participant: Participant): void {
    if (this._participants.some((p) => p.id === participant.id)) {
      throw new ValidationError('Participante já existe nesta viagem.');
    }
    this._participants.push(participant);
  }

  removeParticipant(participantId: string, requesterUserId: string): void {
    if (!this.isAdmin(requesterUserId)) {
      throw new ValidationError('Apenas o ADM da viagem pode remover participantes.');
    }
    const target = this._participants.find((p) => p.id === participantId);
    if (!target) {
      throw new NotFoundError('Participante não encontrado.');
    }
    if (target.userId && target.userId === this._adminUserId) {
      throw new ValidationError('O ADM não pode remover a si mesmo da viagem.');
    }
    const hasActiveExpenses = this.activeExpenses.some(
      (e) =>
        e.paidByParticipantId === participantId ||
        e.splits.some((s) => s.participantId === participantId)
    );
    if (hasActiveExpenses) {
      throw new ValidationError(
        'Este participante possui gastos lançados. Remova ou edite esses gastos antes de removê-lo.'
      );
    }
    this._participants = this._participants.filter((p) => p.id !== participantId);
  }

  updateParticipantBudget(participantId: string, budget: Money): void {
    const participant = this._participants.find((p) => p.id === participantId);
    if (!participant) {
      throw new NotFoundError('Participante não encontrado.');
    }
    participant.updatePersonalBudget(budget);
  }

  addExpense(expense: Expense): void {
    this.assertExpenseParticipantsExist(expense);
    if (this._expenses.some((e) => e.id === expense.id)) {
      throw new ValidationError('Já existe uma despesa com este ID.');
    }
    this._expenses.push(expense);
  }

  updateExpense(updated: Expense): void {
    this.assertExpenseParticipantsExist(updated);
    const index = this._expenses.findIndex((e) => e.id === updated.id);
    if (index === -1) {
      throw new NotFoundError(`Despesa não encontrada: ${updated.id}`);
    }
    this._expenses[index] = updated;
  }

  removeExpense(expenseId: string): void {
    const index = this._expenses.findIndex((e) => e.id === expenseId);
    if (index === -1) {
      throw new NotFoundError(`Despesa não encontrada: ${expenseId}`);
    }
    this._expenses.splice(index, 1);
  }

  softRemoveExpense(expenseId: string, deletedAtIso: string): Expense {
    const index = this._expenses.findIndex((e) => e.id === expenseId);
    if (index === -1) {
      throw new NotFoundError(`Despesa não encontrada: ${expenseId}`);
    }
    const deleted = this._expenses[index]!.markDeleted(deletedAtIso);
    this._expenses[index] = deleted;
    return deleted;
  }

  addSettlement(settlement: Settlement): void {
    this.assertSettlementParticipantsExist(settlement);
    if (this._settlements.some((s) => s.id === settlement.id)) {
      throw new ValidationError('Já existe um acerto com este ID.');
    }
    this._settlements.push(settlement);
  }

  softRemoveSettlement(settlementId: string, deletedAtIso: string): Settlement {
    const index = this._settlements.findIndex((s) => s.id === settlementId);
    if (index === -1) {
      throw new NotFoundError(`Acerto não encontrado: ${settlementId}`);
    }
    const deleted = this._settlements[index]!.markDeleted(deletedAtIso);
    this._settlements[index] = deleted;
    return deleted;
  }

  /**
   * Last-Write-Wins (LWW) merge for offline synchronization.
   */
  mergeFromSync(incomingParticipants: Participant[], incomingExpenses: Expense[]): void {
    for (const p of incomingParticipants) {
      const existing = this._participants.find((curr) => curr.id === p.id);
      if (!existing) {
        this._participants.push(p);
      } else if (p.personalBudget.cents > 0) {
        existing.updatePersonalBudget(p.personalBudget);
      }
    }

    for (const incoming of incomingExpenses) {
      this.assertExpenseParticipantsExist(incoming);
      const idx = this._expenses.findIndex((e) => e.id === incoming.id);
      if (idx === -1) {
        this._expenses.push(incoming);
      } else {
        const current = this._expenses[idx]!;
        if (incoming.updatedAt >= current.updatedAt) {
          this._expenses[idx] = incoming;
        }
      }
    }
  }

  bumpVersion(): void {
    this._version += 1;
  }

  private assertExpenseParticipantsExist(expense: Expense): void {
    const ids = new Set(this._participants.map((p) => p.id));
    if (!ids.has(expense.paidByParticipantId)) {
      throw new ValidationError('O pagador informado não faz parte desta viagem.');
    }
    for (const split of expense.splits) {
      if (!ids.has(split.participantId)) {
        throw new ValidationError('Um dos participantes da divisão não faz parte desta viagem.');
      }
    }
  }

  private assertSettlementParticipantsExist(settlement: Settlement): void {
    const ids = new Set(this._participants.map((p) => p.id));
    if (!ids.has(settlement.fromParticipantId) || !ids.has(settlement.toParticipantId)) {
      throw new ValidationError('Participantes do acerto não fazem parte desta viagem.');
    }
  }
}
