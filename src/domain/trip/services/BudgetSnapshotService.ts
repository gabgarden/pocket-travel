import { IsoDate, compareIsoDates, diffDaysInclusive } from '../../shared/Clock.ts';
import { Money } from '../../shared/Money.ts';
import { EXPENSE_CATEGORIES, ExpenseCategory, getCategoryMeta } from '../Category.ts';
import { Trip } from '../Trip.ts';

export interface CategoryBreakdownItem {
  readonly category: ExpenseCategory;
  readonly label: string;
  readonly color: string;
  readonly amount: Money;
  readonly percentage: number;
}

export interface DailySpendItem {
  readonly date: IsoDate;
  readonly amount: Money;
}

export interface PayerShareItem {
  readonly participantId: string;
  readonly name: string;
  readonly amount: Money;
  readonly completedAmount: Money;
  readonly plannedAmount: Money;
  readonly percentage: number;
  readonly completedPercentage: number;
  readonly plannedPercentage: number;
}

export interface TripBudgetSnapshot {
  readonly totalBudget: Money;
  readonly totalSpent: Money;
  readonly plannedTotal: Money;
  readonly completedTotal: Money;
  readonly remainingBudget: Money;
  readonly percentUsed: number;
  readonly completedPercentUsed: number;
  readonly plannedPercentUsed: number;
  readonly isOverBudget: boolean;
  readonly totalDays: number;
  readonly elapsedDays: number;
  readonly remainingDays: number;
  readonly plannedDailyBudget: Money;
  readonly remainingDailyBudget: Money;
  readonly averageDailySpent: Money;
  readonly dailyPaceDiff: Money;
  readonly sharedExpenseCount: number;
  readonly averagePerParticipant: Money;
  readonly payerBreakdown: readonly PayerShareItem[];
  readonly byCategory: readonly CategoryBreakdownItem[];
  readonly byDay: readonly DailySpendItem[];
}

/**
 * Computes aggregated trip budget metrics dynamically on read (Law 7),
 * using an explicit referenceDate for 100% temporal determinism (Law 6).
 * When `participantId` is provided, computes that participant's individual budget and share.
 */
export class BudgetSnapshotService {
  static compute(
    trip: Trip,
    asOfDate: IsoDate,
    participantId?: string,
    sharedOnly = false
  ): TripBudgetSnapshot {
    let totalSpentCents = 0;
    let plannedCents = 0;
    let completedCents = 0;
    let sharedExpenseCount = 0;
    const categoryCents = new Map<ExpenseCategory, number>();
    const dayCents = new Map<IsoDate, number>();
    const payerCompletedCents = new Map<string, number>();
    const payerPlannedCents = new Map<string, number>();

    for (const cat of EXPENSE_CATEGORIES) {
      categoryCents.set(cat.id, 0);
    }

    for (const expense of trip.activeExpenses) {
      if (sharedOnly && !expense.isSharedWithGroup()) continue;
      const relevantMoney = participantId
        ? expense.getShareForParticipant(participantId)
        : expense.amount;
      const cents = relevantMoney.cents;
      if (cents <= 0) continue;

      sharedExpenseCount += 1;
      totalSpentCents += cents;
      if (expense.isPlanned()) {
        plannedCents += cents;
        payerPlannedCents.set(
          expense.paidByParticipantId,
          (payerPlannedCents.get(expense.paidByParticipantId) ?? 0) + cents
        );
      } else {
        completedCents += cents;
        payerCompletedCents.set(
          expense.paidByParticipantId,
          (payerCompletedCents.get(expense.paidByParticipantId) ?? 0) + cents
        );
      }
      categoryCents.set(expense.category, (categoryCents.get(expense.category) ?? 0) + cents);
      dayCents.set(expense.date, (dayCents.get(expense.date) ?? 0) + cents);
    }

    const participant = participantId
      ? trip.participants.find((p) => p.id === participantId)
      : undefined;
    const totalBudget = participant ? participant.personalBudget : trip.totalBudget;

    const totalSpent = Money.fromCents(totalSpentCents);
    const remainingBudget = totalBudget.subtract(totalSpent);
    const isOverBudget = remainingBudget.isNegative();

    const percentUsed =
      totalBudget.cents > 0
        ? Math.round((totalSpent.cents / totalBudget.cents) * 1000) / 10
        : totalSpent.isPositive()
          ? 100
          : 0;
    const completedPercentUsed =
      totalBudget.cents > 0
        ? Math.round((completedCents / totalBudget.cents) * 1000) / 10
        : completedCents > 0
          ? 100
          : 0;
    const plannedPercentUsed =
      totalBudget.cents > 0
        ? Math.round((plannedCents / totalBudget.cents) * 1000) / 10
        : plannedCents > 0
          ? 100
          : 0;

    const totalDays = diffDaysInclusive(trip.startDate, trip.endDate);
    const elapsedDays = computeElapsedDays(trip.startDate, trip.endDate, asOfDate, totalDays);
    const remainingDays = computeRemainingDays(trip.startDate, trip.endDate, asOfDate, totalDays);

    const plannedDailyBudget = Money.fromCents(Math.round(totalBudget.cents / totalDays));
    const remainingDailyBudget =
      remainingDays > 0 && remainingBudget.isPositive()
        ? Money.fromCents(Math.round(remainingBudget.cents / remainingDays))
        : Money.zero();
    const averageDailySpent =
      elapsedDays > 0
        ? Money.fromCents(Math.round(totalSpent.cents / elapsedDays))
        : Money.zero();
    const dailyPaceDiff =
      elapsedDays > 0 ? averageDailySpent.subtract(plannedDailyBudget) : Money.zero();

    const byCategory: CategoryBreakdownItem[] = EXPENSE_CATEGORIES.map((meta) => {
      const cents = categoryCents.get(meta.id) ?? 0;
      const pct = totalSpent.cents > 0 ? Math.round((cents / totalSpent.cents) * 1000) / 10 : 0;
      return {
        category: meta.id,
        label: getCategoryMeta(meta.id).label,
        color: meta.color,
        amount: Money.fromCents(cents),
        percentage: pct,
      };
    })
      .filter((item) => item.amount.isPositive())
      .sort((a, b) => b.amount.cents - a.amount.cents);

    const byDay: DailySpendItem[] = Array.from(dayCents.entries())
      .sort(([dateA], [dateB]) => compareIsoDates(dateA, dateB))
      .map(([date, cents]) => ({
        date,
        amount: Money.fromCents(cents),
      }));

    const participantCount = Math.max(1, trip.participants.length);
    const averagePerParticipant = Money.fromCents(Math.round(totalSpentCents / participantCount));
    const payerBreakdown: PayerShareItem[] = trip.participants
      .map((p) => {
        const comp = payerCompletedCents.get(p.id) ?? 0;
        const plan = payerPlannedCents.get(p.id) ?? 0;
        const paid = comp + plan;
        const pct = totalSpentCents > 0 ? Math.round((paid / totalSpentCents) * 1000) / 10 : 0;
        const compPct = totalSpentCents > 0 ? Math.round((comp / totalSpentCents) * 1000) / 10 : 0;
        const planPct = totalSpentCents > 0 ? Math.round((plan / totalSpentCents) * 1000) / 10 : 0;
        return {
          participantId: p.id,
          name: p.name,
          amount: Money.fromCents(paid),
          completedAmount: Money.fromCents(comp),
          plannedAmount: Money.fromCents(plan),
          percentage: pct,
          completedPercentage: compPct,
          plannedPercentage: planPct,
        };
      })
      .filter((item) => item.amount.isPositive())
      .sort((a, b) => b.amount.cents - a.amount.cents);

    return {
      totalBudget,
      totalSpent,
      plannedTotal: Money.fromCents(plannedCents),
      completedTotal: Money.fromCents(completedCents),
      remainingBudget,
      percentUsed,
      completedPercentUsed,
      plannedPercentUsed,
      isOverBudget,
      totalDays,
      elapsedDays,
      remainingDays,
      plannedDailyBudget,
      remainingDailyBudget,
      averageDailySpent,
      dailyPaceDiff,
      sharedExpenseCount,
      averagePerParticipant,
      payerBreakdown,
      byCategory,
      byDay,
    };
  }
}

function computeElapsedDays(
  startDate: IsoDate,
  endDate: IsoDate,
  asOfDate: IsoDate,
  totalDays: number
): number {
  if (compareIsoDates(asOfDate, startDate) < 0) return 0;
  if (compareIsoDates(asOfDate, endDate) > 0) return totalDays;
  return diffDaysInclusive(startDate, asOfDate);
}

function computeRemainingDays(
  startDate: IsoDate,
  endDate: IsoDate,
  asOfDate: IsoDate,
  totalDays: number
): number {
  if (compareIsoDates(asOfDate, startDate) < 0) return totalDays;
  if (compareIsoDates(asOfDate, endDate) > 0) return 0;
  return diffDaysInclusive(asOfDate, endDate);
}
