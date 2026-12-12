import type { ReactElement, ReactNode } from 'react';
import { BrandMark } from '../ui/BrandMark';

const BENEFITS = [
  'Concerts, conferences, sports and theatre',
  'Book in seconds, cancel before it starts',
  'All your tickets in one place',
] as const;

/**
 * The login and register layout. On desktop: a night gradient panel (logo, tagline, benefits,
 * a decorative ticket illustration) beside the form card. On phones: the same panel shrinks to
 * a slim header with the logo above the card.
 *
 * @param props - Page title, a short subtitle, the form and a footer line.
 * @returns The layout.
 */
export function AuthLayout({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer: ReactNode;
}): ReactElement {
  return (
    <div className="min-h-svh lg:grid lg:grid-cols-[1.1fr_1fr]">
      <header className="bg-night-gradient relative overflow-hidden px-5 py-5 text-white lg:flex lg:flex-col lg:justify-between lg:px-14 lg:py-12">
        <BrandMark />
        <div className="relative z-10 hidden max-w-md lg:block">
          <p className="font-display text-5xl leading-[1.05] font-bold tracking-tight">
            Your seat at every <span className="text-highlight">great night</span> out.
          </p>
          <ul className="mt-8 space-y-3 text-night-200">
            {BENEFITS.map((benefit) => (
              <li key={benefit} className="flex items-center gap-3">
                <CheckIcon />
                {benefit}
              </li>
            ))}
          </ul>
          <TicketIllustration />
        </div>
        <p className="relative z-10 hidden text-sm text-night-300 lg:block">
          Book tickets in a few taps.
        </p>
      </header>
      <main className="flex items-start justify-center px-4 py-8 sm:items-center sm:py-12">
        <div className="w-full max-w-md motion-safe:animate-rise">
          <div className="rounded-3xl border border-ink-200 bg-white p-6 shadow-soft sm:p-9">
            <h1 className="text-3xl font-bold">{title}</h1>
            <p className="mt-2 text-sm text-ink-600">{subtitle}</p>
            <div className="mt-7">{children}</div>
          </div>
          <p className="mt-6 text-center text-sm text-ink-600">{footer}</p>
        </div>
      </main>
    </div>
  );
}

function CheckIcon(): ReactElement {
  return (
    <span
      className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-white/10 text-highlight"
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 20 20"
        className="size-3.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
      >
        <path d="m5 10.5 3 3 7-7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

/** Two overlapping tickets with a perforation and a star; decorative, shown on desktop only. */
function TicketIllustration(): ReactElement {
  return (
    <svg
      className="mt-10 -ml-4 w-full max-w-xs xl:max-w-sm"
      viewBox="0 0 420 300"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="auth-ticket-a" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7c3aed" />
          <stop offset="1" stopColor="#4f46e5" />
        </linearGradient>
        <linearGradient id="auth-ticket-b" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e11d48" />
          <stop offset="1" stopColor="#a21caf" />
        </linearGradient>
      </defs>
      <g transform="rotate(-14 210 150)">
        <path
          d="M70 70h250a14 14 0 0 1 14 14v34a20 20 0 0 0 0 40v34a14 14 0 0 1-14 14H70a14 14 0 0 1-14-14v-34a20 20 0 0 0 0-40V84a14 14 0 0 1 14-14Z"
          fill="url(#auth-ticket-a)"
          opacity="0.55"
        />
      </g>
      <g transform="rotate(6 210 150)">
        <path
          d="M90 92h240a14 14 0 0 1 14 14v30a20 20 0 0 0 0 40v30a14 14 0 0 1-14 14H90a14 14 0 0 1-14-14v-30a20 20 0 0 0 0-40v-30a14 14 0 0 1 14-14Z"
          fill="url(#auth-ticket-b)"
        />
        <path
          d="M262 100v122"
          stroke="#fff"
          strokeOpacity="0.55"
          strokeWidth="3"
          strokeDasharray="6 7"
        />
        <rect x="104" y="118" width="110" height="14" rx="7" fill="#fff" fillOpacity="0.9" />
        <rect x="104" y="144" width="74" height="10" rx="5" fill="#fff" fillOpacity="0.55" />
        <rect x="104" y="188" width="54" height="22" rx="11" fill="#fbbf24" />
        <circle cx="303" cy="161" r="22" fill="#fff" fillOpacity="0.16" />
        <path
          d="m303 147 4.3 8.7 9.6 1.4-7 6.8 1.7 9.6-8.6-4.5-8.6 4.5 1.7-9.6-7-6.8 9.6-1.4Z"
          fill="#fbbf24"
        />
      </g>
    </svg>
  );
}
