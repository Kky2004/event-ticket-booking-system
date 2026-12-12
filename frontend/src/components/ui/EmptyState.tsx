import type { ReactElement, ReactNode } from 'react';
import { cx } from '../../lib/cx';

/** Which illustration an empty state shows. */
export type EmptyStateArt = 'calendar' | 'search' | 'tickets';

/**
 * A friendly empty or "nothing to show" panel: a decorative inline SVG (aria-hidden), a title,
 * a short description and optional actions.
 *
 * @param props - Illustration, title, description and optional actions.
 * @returns The panel.
 */
export function EmptyState({
  art,
  title,
  description,
  children,
  className,
}: {
  art: EmptyStateArt;
  title: string;
  description: string;
  children?: ReactNode;
  className?: string;
}): ReactElement {
  return (
    <div
      className={cx(
        'flex flex-col items-center rounded-3xl border border-dashed border-ink-300 bg-white px-6 py-12 text-center',
        className,
      )}
    >
      <Illustration art={art} />
      <p className="mt-5 font-display text-xl font-bold text-ink-900">{title}</p>
      <p className="mt-1.5 max-w-sm text-sm text-ink-600">{description}</p>
      {children !== undefined && (
        <div className="mt-6 flex flex-wrap justify-center gap-3">{children}</div>
      )}
    </div>
  );
}

function Illustration({ art }: { art: EmptyStateArt }): ReactElement {
  return (
    <svg className="h-28 w-36" viewBox="0 0 144 112" fill="none" aria-hidden="true">
      <ellipse cx="72" cy="100" rx="48" ry="7" fill="#e2e8f0" />
      <circle cx="26" cy="22" r="4" fill="#fbbf24" />
      <circle cx="122" cy="34" r="3" fill="#e11d48" fillOpacity="0.7" />
      <path
        d="M116 12l1.8 3.7 4 .6-2.9 2.8.7 4-3.6-1.9-3.6 1.9.7-4-2.9-2.8 4-.6Z"
        fill="#7c3aed"
        fillOpacity="0.6"
      />
      {art === 'calendar' && (
        <g>
          <rect
            x="38"
            y="24"
            width="68"
            height="64"
            rx="12"
            fill="#fff"
            stroke="#c7d2fe"
            strokeWidth="3"
          />
          <path d="M38 36a12 12 0 0 1 12-12h44a12 12 0 0 1 12 12v8H38v-8Z" fill="#4f46e5" />
          <path d="M54 18v12M90 18v12" stroke="#1e1b4b" strokeWidth="4" strokeLinecap="round" />
          <circle cx="56" cy="60" r="4" fill="#c7d2fe" />
          <circle cx="72" cy="60" r="4" fill="#c7d2fe" />
          <circle cx="88" cy="60" r="4" fill="#e11d48" />
          <circle cx="56" cy="74" r="4" fill="#c7d2fe" />
          <circle cx="72" cy="74" r="4" fill="#c7d2fe" />
        </g>
      )}
      {art === 'search' && (
        <g>
          <circle cx="64" cy="52" r="26" fill="#eef2ff" stroke="#4f46e5" strokeWidth="5" />
          <path d="M83 71l18 18" stroke="#1e1b4b" strokeWidth="7" strokeLinecap="round" />
          <path d="M54 46c3-6 9-9 15-8" stroke="#a5b4fc" strokeWidth="4" strokeLinecap="round" />
        </g>
      )}
      {art === 'tickets' && (
        <g>
          <g transform="rotate(-10 72 58)">
            <path
              d="M36 38h72a6 6 0 0 1 6 6v8a7 7 0 0 0 0 14v8a6 6 0 0 1-6 6H36a6 6 0 0 1-6-6v-8a7 7 0 0 0 0-14v-8a6 6 0 0 1 6-6Z"
              fill="#c7d2fe"
            />
          </g>
          <g transform="rotate(6 72 60)">
            <path
              d="M38 40h68a6 6 0 0 1 6 6v8a7 7 0 0 0 0 14v8a6 6 0 0 1-6 6H38a6 6 0 0 1-6-6v-8a7 7 0 0 0 0-14v-8a6 6 0 0 1 6-6Z"
              fill="#e11d48"
            />
            <path
              d="M88 44v34"
              stroke="#fff"
              strokeOpacity="0.6"
              strokeWidth="2.5"
              strokeDasharray="4 4"
            />
            <rect x="44" y="52" width="32" height="6" rx="3" fill="#fff" fillOpacity="0.9" />
            <rect x="44" y="63" width="20" height="5" rx="2.5" fill="#fff" fillOpacity="0.6" />
          </g>
        </g>
      )}
    </svg>
  );
}
