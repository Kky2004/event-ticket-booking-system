import type { Category } from '../../api/types';

/**
 * How a category is shown: its label, the classes of its light badge, its thin stripe and its
 * card header gradient (white text on every gradient is 5.48:1 or more).
 */
export interface CategoryStyle {
  label: string;
  badge: string;
  stripe: string;
  header: string;
}

/**
 * Display style per category, from the design tokens. Class names are written out in full so
 * Tailwind finds them.
 */
export const CATEGORY_STYLES: Record<Category, CategoryStyle> = {
  CONCERT: {
    label: 'Concert',
    badge: 'bg-category-concert-soft text-category-concert',
    stripe: 'bg-category-concert',
    header: 'bg-linear-to-br from-category-concert-from to-category-concert-to',
  },
  CONFERENCE: {
    label: 'Conference',
    badge: 'bg-category-conference-soft text-category-conference-from',
    stripe: 'bg-category-conference',
    header: 'bg-linear-to-br from-category-conference-from to-category-conference-to',
  },
  SPORTS: {
    label: 'Sports',
    badge: 'bg-category-sports-soft text-category-sports-from',
    stripe: 'bg-category-sports',
    header: 'bg-linear-to-br from-category-sports-from to-category-sports-to',
  },
  THEATRE: {
    label: 'Theatre',
    badge: 'bg-category-theatre-soft text-category-theatre-from',
    stripe: 'bg-category-theatre',
    header: 'bg-linear-to-br from-category-theatre-from to-category-theatre-to',
  },
};
