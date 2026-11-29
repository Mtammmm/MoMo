import type { Category, Expense, ExpenseCategory, ItineraryItem, VND } from './types';

export const estPerPerson = (items: ItineraryItem[]): VND => items.reduce((a, i) => a + i.estCostPerPerson, 0);

export type BudgetLevel = 'under' | 'near' | 'over';

/** Spec BudgetBar: near when ≥ 90% of budget, over when above it. */
export function budgetLevel(est: VND, budget: VND): BudgetLevel {
  if (est > budget) return 'over';
  if (est >= budget * 0.9) return 'near';
  return 'under';
}

export const EXPENSE_CATEGORIES: { key: ExpenseCategory; label: string }[] = [
  { key: 'an_uong', label: 'Ăn uống' },
  { key: 've', label: 'Vé' },
  { key: 'di_chuyen', label: 'Di chuyển' },
  { key: 'khac', label: 'Khác' },
];

export function expenseCategoryOf(c: Category): ExpenseCategory {
  switch (c) {
    case 'food':
    case 'cafe':
      return 'an_uong';
    case 'cinema':
    case 'tour':
      return 've';
    case 'bus':
    case 'train':
    case 'flight':
      return 'di_chuyen';
    default:
      return 'khac';
  }
}

export function categoryTotals(expenses: Expense[]): Record<ExpenseCategory, VND> {
  const out: Record<ExpenseCategory, VND> = { an_uong: 0, ve: 0, di_chuyen: 0, khac: 0 };
  for (const e of expenses) out[e.category ?? 'khac'] += e.amount;
  return out;
}
