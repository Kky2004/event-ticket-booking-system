import type { Category } from '../../api/types';

/** How a category is shown: its label and the classes of its badge and card stripe. */
export interface CategoryStyle {
  label: string;
  badge: string;
  stripe: string;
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
  },
  CONFERENCE: {
    label: 'Conference',
    badge: 'bg-category-conference-soft text-category-conference',
    stripe: 'bg-category-conference',
  },
  SPORTS: {
    label: 'Sports',
    badge: 'bg-category-sports-soft text-category-sports',
    stripe: 'bg-category-sports',
  },
  THEATRE: {
    label: 'Theatre',
    badge: 'bg-category-theatre-soft text-category-theatre',
    stripe: 'bg-category-theatre',
  },
};
