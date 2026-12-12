import type { ReactElement, ReactNode } from 'react';
import { cx } from '../../lib/cx';

/** Meaning (and colour) of an alert. */
export type AlertTone = 'error' | 'info' | 'success' | 'warning';

const TONES: Record<AlertTone, string> = {
  error: 'border-danger-100 bg-danger-50 text-danger-700',
  info: 'border-brand-100 bg-brand-50 text-brand-800',
  success: 'border-success-100 bg-success-50 text-success-700',
  warning: 'border-warning-100 bg-warning-50 text-warning-700',
};

/**
 * A message box. Errors are announced immediately (role="alert"); other tones politely
 * (role="status").
 *
 * @param props - Tone, optional title and the message.
 * @returns The alert.
 */
export function Alert({
  tone = 'info',
  title,
  children,
  className,
}: {
  tone?: AlertTone;
  title?: string;
  children: ReactNode;
  className?: string;
}): ReactElement {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={cx('rounded-xl border px-4 py-3 text-sm', TONES[tone], className)}
    >
      {title && <p className="font-semibold">{title}</p>}
      <div className={title ? 'mt-1' : undefined}>{children}</div>
    </div>
  );
}
