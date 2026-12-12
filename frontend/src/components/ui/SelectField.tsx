import { useId } from 'react';
import type { ComponentPropsWithRef, ReactElement } from 'react';
import { cx } from '../../lib/cx';

/** One choice of a SelectField. */
export interface SelectOption {
  value: string;
  label: string;
}

/** Props of SelectField: a native select plus a visible label, options and an error. */
export interface SelectFieldProps extends Omit<ComponentPropsWithRef<'select'>, 'id' | 'children'> {
  label: string;
  options: readonly SelectOption[];
  error?: string | undefined;
}

/**
 * A labelled native select, styled like TextField. The error is linked with aria-describedby
 * and marks the field aria-invalid.
 *
 * @param props - Label, options, error and native select props.
 * @returns The field.
 */
export function SelectField({
  label,
  options,
  error,
  className,
  ...selectProps
}: SelectFieldProps): ReactElement {
  const id = useId();
  const errorId = `${id}-error`;
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-semibold text-ink-800">
        {label}
      </label>
      <select
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={cx(
          'focus-ring mt-1.5 block h-11 w-full rounded-xl border bg-white px-3.5 text-sm text-ink-900 shadow-sm',
          'motion-safe:transition-colors',
          error ? 'border-danger-700 bg-danger-50/40' : 'border-ink-300 hover:border-ink-400',
        )}
        {...selectProps}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      {error && (
        <p id={errorId} className="mt-1.5 text-sm font-medium text-danger-700">
          {error}
        </p>
      )}
    </div>
  );
}
