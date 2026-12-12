import { useId, useState } from 'react';
import type { ReactElement, SubmitEvent } from 'react';
import { CATEGORIES } from '../../api/types';
import { cx } from '../../lib/cx';
import { EMPTY_FILTERS, validateFilters } from '../../lib/searchQuery';
import type { FilterErrors, FilterField, SearchFilters as Filters } from '../../lib/searchQuery';
import { Button } from '../ui/Button';
import { SelectField } from '../ui/SelectField';
import type { SelectOption } from '../ui/SelectField';
import { TextField } from '../ui/TextField';
import { CATEGORY_STYLES } from './categoryStyles';

/** Props of SearchFilters. */
export interface SearchFiltersProps {
  /**
   * The filters to show (those in the URL). When a new object is passed (the URL changed),
   * the form takes its values.
   */
  initial: Filters;
  /** Errors from outside the form: invalid filters in the URL, or the server's answer. */
  errors: FilterErrors;
  /** Called with the form's values when the user searches. */
  onSearch: (filters: Filters) => void;
  /** Called when the user clears every filter. */
  onReset: () => void;
}

const CATEGORY_OPTIONS: readonly SelectOption[] = [
  { value: '', label: 'All categories' },
  ...CATEGORIES.map((category) => ({ value: category, label: CATEGORY_STYLES[category].label })),
];

/**
 * The search form: name, venue, category, from/to dates and min/max price, with Search and
 * Reset. Search first checks the values with validateFilters and shows their errors instead
 * of searching; otherwise the errors passed in are shown. On small screens it collapses
 * behind a "Filters" button.
 *
 * @param props - Initial values, outside errors and the search/reset handlers.
 * @returns The form.
 */
export function SearchFilters({
  initial,
  errors,
  onSearch,
  onReset,
}: SearchFiltersProps): ReactElement {
  const formId = useId();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Filters>(initial);
  /** Errors from the last Search click; null shows the errors passed in instead. */
  const [submitErrors, setSubmitErrors] = useState<FilterErrors | null>(null);
  const [shownInitial, setShownInitial] = useState(initial);
  if (initial !== shownInitial) {
    setShownInitial(initial);
    setValues(initial);
    setSubmitErrors(null);
  }
  const shownErrors = submitErrors ?? errors;

  const text = (field: FilterField) => ({
    value: values[field],
    error: shownErrors[field],
    onChange: (event: { target: { value: string } }) => {
      setValues((current) => ({ ...current, [field]: event.target.value }));
    },
  });

  function handleSubmit(event: SubmitEvent<HTMLFormElement>): void {
    event.preventDefault();
    const found = validateFilters(values);
    if (Object.keys(found).length > 0) {
      setSubmitErrors(found);
      return;
    }
    setSubmitErrors(null);
    onSearch(values);
  }

  return (
    <div>
      <Button
        variant="on-dark"
        className="md:hidden"
        aria-expanded={open}
        aria-controls={formId}
        onClick={() => {
          setOpen((current) => !current);
        }}
      >
        <FilterIcon />
        Filters
      </Button>
      <form
        id={formId}
        role="search"
        aria-label="Search events"
        noValidate
        onSubmit={handleSubmit}
        className={cx(
          'mt-3 rounded-2xl bg-white p-4 text-ink-900 shadow-lifted sm:p-5 md:mt-0',
          open ? 'block' : 'hidden md:block',
        )}
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12">
          <TextField
            label="Name"
            className="lg:col-span-4"
            type="search"
            placeholder="e.g. Rock Night"
            {...text('name')}
          />
          <TextField
            label="Venue"
            className="lg:col-span-4"
            type="search"
            placeholder="e.g. City Arena"
            {...text('venue')}
          />
          <SelectField
            label="Category"
            className="lg:col-span-4"
            options={CATEGORY_OPTIONS}
            {...text('category')}
          />
          <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 min-[420px]:gap-3 lg:col-span-6">
            <TextField label="From" type="date" {...text('from')} />
            <TextField label="To" type="date" {...text('to')} />
          </div>
          <TextField
            label="Min price"
            className="lg:col-span-3"
            inputMode="decimal"
            placeholder="0.00"
            autoComplete="off"
            {...text('minPrice')}
          />
          <TextField
            label="Max price"
            className="lg:col-span-3"
            inputMode="decimal"
            placeholder="Any"
            autoComplete="off"
            {...text('maxPrice')}
          />
          <div className="flex items-end gap-3 sm:col-span-2 lg:col-span-12">
            <Button type="submit" className="flex-1 sm:flex-none">
              Search
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setValues(EMPTY_FILTERS);
                setSubmitErrors(null);
                onReset();
              }}
            >
              Reset
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}

/** A funnel icon for the Filters button. */
function FilterIcon(): ReactElement {
  return (
    <svg
      className="size-4"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M3 5h18l-7 8v6l-4 2v-8L3 5z" />
    </svg>
  );
}
