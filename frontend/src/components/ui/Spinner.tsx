import type { ReactElement } from 'react';
import { cx } from '../../lib/cx';

/**
 * A spinning progress indicator. Decorative unless a label is given, in which case it is
 * announced as a status.
 *
 * @param props - Optional accessible label and extra classes.
 * @returns The spinner.
 */
export function Spinner({
  label,
  className,
}: {
  label?: string;
  className?: string;
}): ReactElement {
  const icon = (
    <svg
      className={cx('animate-spin motion-reduce:animate-none', className ?? 'size-5')}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 0 1 8-8v4a4 4 0 0 0-4 4H4z" />
    </svg>
  );
  if (label === undefined) {
    return icon;
  }
  return (
    <span role="status" className="inline-flex items-center gap-2 text-ink-600">
      {icon}
      <span className="sr-only">{label}</span>
    </span>
  );
}
