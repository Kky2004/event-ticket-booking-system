import type { ReactElement } from 'react';
import { cx } from '../../lib/cx';

/** The shape of the placeholders: event cards in a grid, booking cards, or admin rows. */
export type SkeletonLayout = 'event-grid' | 'booking-list' | 'table-rows';

/** Props of LoadingSkeleton. */
export interface LoadingSkeletonProps {
  /** Announced to assistive technology (role status), e.g. "Loading events". */
  label: string;
  layout: SkeletonLayout;
  /** How many placeholders to draw. */
  count?: number;
}

const bar = 'rounded-md bg-ink-200/80';

/**
 * Grey placeholders in the shape of the content being loaded, so the page does not jump when it
 * arrives. The placeholders are hidden from assistive technology; the label is announced as a
 * status. The pulse is turned off for users who prefer reduced motion.
 *
 * @param props - The label, the layout and the number of placeholders.
 * @returns The skeleton.
 */
export function LoadingSkeleton({ label, layout, count = 3 }: LoadingSkeletonProps): ReactElement {
  const items = Array.from({ length: count }, (_, index) => index);
  return (
    <div role="status">
      <span className="sr-only">{label}</span>
      <div
        aria-hidden="true"
        className={cx(
          'motion-safe:animate-pulse',
          layout === 'event-grid' && 'grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3',
          layout !== 'event-grid' && 'space-y-4',
        )}
      >
        {items.map((index) => (
          <Placeholder key={index} layout={layout} />
        ))}
      </div>
    </div>
  );
}

function Placeholder({ layout }: { layout: SkeletonLayout }): ReactElement {
  if (layout === 'event-grid') {
    return (
      <div className="overflow-hidden rounded-3xl border border-ink-200/80 bg-white shadow-soft">
        <div className="relative h-28 bg-ink-200/70">
          <div className="absolute -bottom-7 left-5 h-16 w-16 rounded-2xl bg-white ring-1 ring-ink-200" />
        </div>
        <div className="space-y-3 px-5 pt-10 pb-5">
          <div className={cx(bar, 'h-6 w-3/4')} />
          <div className={cx(bar, 'h-4 w-1/2')} />
          <div className={cx(bar, 'h-4 w-2/3')} />
          <div className="flex items-center justify-between pt-3">
            <div className={cx(bar, 'h-6 w-20')} />
            <div className={cx(bar, 'h-9 w-24 rounded-xl')} />
          </div>
        </div>
      </div>
    );
  }
  if (layout === 'booking-list') {
    return (
      <div className="flex flex-col overflow-hidden rounded-3xl border border-ink-200/80 bg-white shadow-soft sm:flex-row">
        <div className="h-14 bg-ink-200/70 sm:h-auto sm:w-28" />
        <div className="flex flex-1 flex-col gap-4 p-5 sm:flex-row sm:justify-between">
          <div className="flex-1 space-y-3">
            <div className={cx(bar, 'h-5 w-24')} />
            <div className={cx(bar, 'h-6 w-2/3')} />
            <div className={cx(bar, 'h-4 w-1/3')} />
          </div>
          <div className="space-y-3 sm:w-32">
            <div className={cx(bar, 'h-4 w-20 sm:ml-auto')} />
            <div className={cx(bar, 'h-7 w-28 sm:ml-auto')} />
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-4 rounded-2xl border border-ink-200 bg-white p-4 shadow-card">
      <div className={cx(bar, 'h-4 w-20')} />
      <div className="flex-1 space-y-2">
        <div className={cx(bar, 'h-5 w-1/2')} />
        <div className={cx(bar, 'h-4 w-1/3')} />
      </div>
      <div className={cx(bar, 'hidden h-8 w-48 rounded-xl sm:block')} />
    </div>
  );
}
