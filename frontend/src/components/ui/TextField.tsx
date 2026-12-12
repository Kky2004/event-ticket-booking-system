import { useId } from 'react';
import type { ComponentPropsWithRef, ReactElement } from 'react';
import { cx } from '../../lib/cx';

/** Props of TextField: a native input plus a visible label, an error and a hint. */
export interface TextFieldProps extends Omit<ComponentPropsWithRef<'input'>, 'id'> {
  label: string;
  /** Shown under the field, marks it invalid and becomes part of its description. */
  error?: string | undefined;
  /** Help text under the field. */
  hint?: string | undefined;
}

/**
 * A labelled text input. The error and hint are linked with aria-describedby, and the field
 * gets aria-invalid while it has an error.
 *
 * @param props - Label, error, hint and native input props.
 * @returns The field.
 */
export function TextField({
  label,
  error,
  hint,
  className,
  ...inputProps
}: TextFieldProps): ReactElement {
  const id = useId();
  const errorId = `${id}-error`;
  const hintId = `${id}-hint`;
  const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ');

  return (
    <div className={className}>
      <label htmlFor={id} className="block text-sm font-semibold text-ink-800">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy === '' ? undefined : describedBy}
        className={cx(
          'focus-ring mt-1.5 block h-11 w-full rounded-xl border bg-white px-3.5 text-sm text-ink-900 shadow-sm',
          'placeholder:text-ink-400 disabled:bg-ink-100 motion-safe:transition-colors',
          error ? 'border-danger-700 bg-danger-50/40' : 'border-ink-300 hover:border-ink-400',
        )}
        {...inputProps}
      />
      {error && (
        <p id={errorId} className="mt-1.5 text-sm font-medium text-danger-700">
          {error}
        </p>
      )}
      {hint && (
        <p id={hintId} className="mt-1.5 text-sm text-ink-500">
          {hint}
        </p>
      )}
    </div>
  );
}
