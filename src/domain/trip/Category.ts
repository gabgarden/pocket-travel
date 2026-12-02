export type ExpenseCategory =
  | 'alimentacao'
  | 'hospedagem'
  | 'transporte'
  | 'passeios'
  | 'compras'
  | 'outros';

export interface CategoryMeta {
  id: ExpenseCategory;
  label: string;
  color: string;
}

export const EXPENSE_CATEGORIES: readonly CategoryMeta[] = [
  { id: 'alimentacao', label: 'Alimentação', color: '#f97316' },
  { id: 'hospedagem', label: 'Hospedagem', color: '#6366f1' },
  { id: 'transporte', label: 'Transporte', color: '#06b6d4' },
  { id: 'passeios', label: 'Passeios', color: '#10b981' },
  { id: 'compras', label: 'Compras', color: '#ec4899' },
  { id: 'outros', label: 'Outros', color: '#64748b' },
] as const;

export function isValidExpenseCategory(value: string): value is ExpenseCategory {
  return EXPENSE_CATEGORIES.some((c) => c.id === value);
}

export function getCategoryMeta(category: ExpenseCategory): CategoryMeta {
  return EXPENSE_CATEGORIES.find((c) => c.id === category) ?? EXPENSE_CATEGORIES[5]!;
}
