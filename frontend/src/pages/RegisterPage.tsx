import { useState } from 'react';
import type { ReactElement, SubmitEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useApi } from '../api/apiContext';
import { toApiError } from '../api/apiError';
import { useAuth } from '../auth/authContext';
import { validateRegister } from '../auth/credentialRules';
import type { FieldErrors, RegisterValues } from '../auth/credentialRules';
import { redirectTarget } from '../auth/redirect';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { TextField } from '../components/ui/TextField';
import { splitApiError } from '../lib/fieldErrors';

const FIELDS = ['name', 'email', 'password'] as const;

/** Problems after the account exists: shown with a link to log in by hand. */
interface LoginAfterSignUpFailure {
  reason: string;
}

/**
 * The sign-up form. Checks the fields like the backend, registers, then logs in with the same
 * credentials (register returns no token) and goes to /events.
 *
 * @returns The page.
 */
export function RegisterPage(): ReactElement {
  const api = useApi();
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [values, setValues] = useState<RegisterValues>({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState<FieldErrors<keyof RegisterValues>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [loginFailure, setLoginFailure] = useState<LoginAfterSignUpFailure | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (pending) {
      return;
    }
    const found = validateRegister(values);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      return;
    }
    const email = values.email.trim();
    setFormError(null);
    setLoginFailure(null);
    setPending(true);
    try {
      await api.auth.register({ name: values.name.trim(), email, password: values.password });
    } catch (error) {
      const placed = splitApiError(toApiError(error), FIELDS, { EMAIL_TAKEN: 'email' });
      setErrors(placed.fieldErrors);
      setFormError(placed.formError);
      setPending(false);
      return;
    }
    try {
      await login({ email, password: values.password });
      void navigate(redirectTarget(location.state), { replace: true });
    } catch (error) {
      setLoginFailure({ reason: toApiError(error).message });
      setPending(false);
    }
  }

  function update(field: keyof RegisterValues, value: string): void {
    setValues((current) => ({ ...current, [field]: value }));
  }

  return (
    <AuthLayout
      title="Create an account"
      subtitle="Sign up to book tickets for concerts, conferences, sports and theatre."
      footer={
        <>
          Already have an account?{' '}
          <Link
            to="/login"
            className="focus-ring rounded font-semibold text-brand-700 hover:underline"
          >
            Log in
          </Link>
        </>
      }
    >
      {formError !== null && (
        <Alert tone="error" className="mb-4">
          {formError}
        </Alert>
      )}
      {loginFailure !== null && (
        <Alert tone="error" className="mb-4">
          Your account was created, but logging in failed. {loginFailure.reason}{' '}
          <Link to="/login" className="font-semibold underline">
            Log in now
          </Link>
        </Alert>
      )}
      <form
        method="post"
        noValidate
        onSubmit={(event) => void handleSubmit(event)}
        className="space-y-4"
      >
        <TextField
          label="Name"
          autoComplete="name"
          value={values.name}
          error={errors.name}
          onChange={(event) => {
            update('name', event.target.value);
          }}
        />
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          value={values.email}
          error={errors.email}
          onChange={(event) => {
            update('email', event.target.value);
          }}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters."
          value={values.password}
          error={errors.password}
          onChange={(event) => {
            update('password', event.target.value);
          }}
        />
        <Button type="submit" loading={pending} fullWidth>
          {pending ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
    </AuthLayout>
  );
}
