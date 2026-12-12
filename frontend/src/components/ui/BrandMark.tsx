import type { ReactElement } from 'react';
import { cx } from '../../lib/cx';

/**
 * The logo: an amber ticket mark (decorative) and the name "Event Tickets". Meant for night
 * backgrounds.
 *
 * @param props - Extra classes for the wrapper.
 * @returns The mark and name.
 */
export function BrandMark({ className }: { className?: string }): ReactElement {
  return (
    <span className={cx('inline-flex items-center gap-2.5', className)}>
      <TicketGlyph className="size-8 text-highlight" />
      <span className="font-display text-lg font-bold tracking-tight text-white">
        Event Tickets
      </span>
    </span>
  );
}

/**
 * A small ticket with a notch and perforation, drawn in currentColor; decorative.
 *
 * @param props - Classes (size and colour).
 * @returns The SVG.
 */
export function TicketGlyph({ className }: { className?: string }): ReactElement {
  return (
    <svg className={className} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <path
        d="M5 9a3 3 0 0 1 3-3h16a3 3 0 0 1 3 3v3.2a3.8 3.8 0 0 0 0 7.6V23a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3v-3.2a3.8 3.8 0 0 0 0-7.6V9Z"
        fill="currentColor"
        transform="rotate(-12 16 16)"
      />
      <path
        d="M19.5 7.5v17"
        stroke="#1e1b4b"
        strokeWidth="1.6"
        strokeDasharray="2 2.2"
        strokeLinecap="round"
        transform="rotate(-12 16 16)"
      />
    </svg>
  );
}
