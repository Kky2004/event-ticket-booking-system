import type { ReactElement } from 'react';
import { cx } from '../../lib/cx';

const monthFormat = new Intl.DateTimeFormat('en-IN', { month: 'short' });
const dayFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric' });

/**
 * A large calendar-style badge (short month over the day, local time). It repeats a date that
 * the page also shows as text, so it is hidden from screen readers.
 *
 * @param props - The ISO date-time, and `onColor` for a translucent badge on a gradient.
 * @returns The badge.
 */
export function DateBadge({
  dateTime,
  onColor = false,
  className,
}: {
  dateTime: string;
  onColor?: boolean;
  className?: string;
}): ReactElement {
  const date = new Date(dateTime);
  return (
    <div
      className={cx(
        'flex w-16 shrink-0 flex-col items-center rounded-2xl py-2 text-center',
        onColor
          ? 'bg-white/15 text-white ring-1 ring-white/25'
          : 'bg-white shadow-lifted ring-1 ring-ink-200/70',
        className,
      )}
      aria-hidden="true"
    >
      <span
        className={cx(
          'text-[0.7rem] font-bold tracking-widest uppercase',
          onColor ? 'text-white/90' : 'text-action-700',
        )}
      >
        {monthFormat.format(date)}
      </span>
      <span
        className={cx(
          'font-display text-2xl leading-none font-bold',
          onColor ? 'text-white' : 'text-ink-950',
        )}
      >
        {dayFormat.format(date)}
      </span>
    </div>
  );
}
