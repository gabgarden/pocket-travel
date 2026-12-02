import {
  BedDouble,
  Car,
  Compass,
  Package,
  ShoppingBag,
  Utensils,
} from 'lucide-react';
import { ExpenseCategory, getCategoryMeta } from '../../../domain/trip/Category.ts';

const ICONS: Record<ExpenseCategory, typeof Utensils> = {
  alimentacao: Utensils,
  hospedagem: BedDouble,
  transporte: Car,
  passeios: Compass,
  compras: ShoppingBag,
  outros: Package,
};

export function CategoryIcon({
  category,
  className = 'h-4 w-4',
}: {
  category: ExpenseCategory;
  className?: string;
}) {
  const Icon = ICONS[category];
  return <Icon className={className} />;
}

export function CategoryBadge({ category }: { category: ExpenseCategory }) {
  const meta = getCategoryMeta(category);
  return (
    <span
      className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
      style={{
        backgroundColor: `${meta.color}20`,
        color: meta.color,
      }}
    >
      <CategoryIcon category={category} className="h-3.5 w-3.5" />
      {meta.label}
    </span>
  );
}
