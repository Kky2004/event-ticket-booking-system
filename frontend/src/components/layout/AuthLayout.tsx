import type { ReactElement, ReactNode } from 'react';

/**
 * The centred card used by the login and register pages.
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
    <main className="flex min-h-svh flex-col items-center justify-center px-4 py-12">
      <p className="font-display text-xl font-bold text-brand-700">Event Tickets</p>
      <div className="card mt-6 w-full max-w-sm p-6 sm:p-8">
        <h1 className="text-2xl font-bold">{title}</h1>
        <p className="mt-1 text-sm text-ink-600">{subtitle}</p>
        <div className="mt-6">{children}</div>
      </div>
      <p className="mt-6 text-sm text-ink-600">{footer}</p>
    </main>
  );
}
