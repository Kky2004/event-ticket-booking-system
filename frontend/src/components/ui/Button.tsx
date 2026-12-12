import type { ComponentPropsWithRef, ReactElement } from 'react';
import { cx } from '../../lib/cx';
import { Spinner } from './Spinner';

/** Visual style of a button. */
export type ButtonVariant =
  'primary' | 'action' | 'secondary' | 'ghost' | 'danger' | 'danger-outline' | 'on-dark';

/** Size of a button. */
export type ButtonSize = 'sm' | 'md';

/** Props of Button: a native button plus variant, size, loading and full width. */
export interface ButtonProps extends ComponentPropsWithRef<'button'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Shows a spinner and disables the button (aria-busy). */
  loading?: boolean;
  fullWidth?: boolean;
}

/**
 * - primary: the brand gradient, for most main actions (save, search, log in)
 * - action: rose, the one "do it" colour (Book, Confirm booking)
 * - secondary / ghost: quiet actions
 * - danger: filled, only for the final "yes, destroy" button in a confirm dialog
 * - danger-outline: destructive actions that open a confirmation (Delete, Cancel booking)
 * - on-dark: a quiet outlined button for night backgrounds (navbar), with the amber focus ring
 */
const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-brand-gradient text-white shadow-glow-brand hover:brightness-110',
  action: 'bg-action-600 text-white shadow-glow-action hover:bg-action-700',
  secondary:
    'border border-ink-200 bg-white text-ink-800 shadow-sm hover:border-ink-300 hover:bg-ink-50',
  ghost: 'text-ink-700 hover:bg-ink-100',
  danger: 'bg-danger-700 text-white shadow-sm hover:bg-action-800',
  'danger-outline': 'border border-danger-700 bg-white text-danger-700 hover:bg-danger-50',
  'on-dark': 'border border-white/25 bg-white/5 text-white hover:border-white/40 hover:bg-white/10',
};

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-9 px-3.5 text-sm',
  md: 'h-11 px-5 text-sm',
};

/**
 * The app's button, following the design tokens. Defaults to `type="button"` so it never
 * submits a form by accident.
 *
 * @param props - Native button props plus variant, size, loading and fullWidth.
 * @returns The button.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  disabled,
  type = 'button',
  className,
  children,
  ...rest
}: ButtonProps): ReactElement {
  return (
    <button
      type={type}
      disabled={disabled === true || loading}
      aria-busy={loading || undefined}
      className={cx(
        variant === 'on-dark' ? 'focus-ring-dark' : 'focus-ring',
        'inline-flex items-center justify-center gap-2 rounded-xl font-semibold whitespace-nowrap',
        'motion-safe:transition motion-safe:duration-150 motion-safe:active:scale-[0.98]',
        'disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none disabled:active:scale-100',
        VARIANTS[variant],
        SIZES[size],
        fullWidth && 'w-full',
        className,
      )}
      {...rest}
    >
      {loading && <Spinner className="size-4" />}
      {children}
    </button>
  );
}
