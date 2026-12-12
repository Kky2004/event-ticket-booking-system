import type { ReactElement, ReactNode } from 'react';
import { cx } from '../../lib/cx';

/** Meaning (and colour) of an alert. */
export type AlertTone = 'error' | 'info' | 'success' | 'warning';

const TONES: Record<AlertTone, { box: string; icon: string }> = {
  error: { box: 'border-danger-100 bg-danger-50 text-danger-700', icon: 'text-danger-700' },
  info: { box: 'border-brand-100 bg-brand-50 text-brand-800', icon: 'text-brand-600' },
  success: { box: 'border-success-100 bg-success-50 text-success-700', icon: 'text-success-700' },
  warning: { box: 'border-warning-100 bg-warning-50 text-warning-700', icon: 'text-warning-700' },
};

/** Icon paths per tone (24x24, stroked); decorative. */
const ICONS: Record<AlertTone, string> = {
  error:
    'M12 8v5m0 3.5h.01M10.3 3.9 2.6 17.2A2 2 0 0 0 4.3 20h15.4a2 2 0 0 0 1.7-2.8L13.7 3.9a2 2 0 0 0-3.4 0Z',
  info: 'M12 16v-5m0-3.5h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  success: 'm8.5 12.5 2.5 2.5 5-5.5M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  warning: 'M12 8v5m0 3.5h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
};

/**
 * A message box with a tone icon (decorative). Errors are announced immediately
 * (role="alert"); other tones politely (role="status").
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
      className={cx('flex gap-3 rounded-xl border px-4 py-3 text-sm', TONES[tone].box, className)}
    >
      <svg
        className={cx('mt-px size-5 shrink-0', TONES[tone].icon)}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d={ICONS[tone]} />
      </svg>
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        <div className={title ? 'mt-1' : undefined}>{children}</div>
      </div>
    </div>
  );
}
