import { useState } from 'react';
import type { ReactElement, SubmitEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toApiError } from '../api/apiError';
import { useAuth } from '../auth/authContext';
import { validateLogin } from '../auth/credentialRules';
import type { FieldErrors, LoginValues } from '../auth/credentialRules';
import { redirectTarget } from '../auth/redirect';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Alert } from '../components/ui/Alert';
import { Button } from '../components/ui/Button';
import { TextField } from '../components/ui/TextField';
import { splitApiError } from '../lib/fieldErrors';
import { isRecord } from '../lib/guards';

const FIELDS = ['email', 'password'] as const;

/**
 * The login form. Checks the fields like the backend, logs in through useAuth and then returns
 * the user to the page they came from (router state `from`) or to their start page (an ADMIN
 * goes to /admin/events and never back to the user area).
 *
 * @returns The page.
 */
export function LoginPage(): ReactElement {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [values, setValues] = useState<LoginValues>({ email: '', password: '' });
  const [errors, setErrors] = useState<FieldErrors<keyof LoginValues>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const sessionExpired = isRecord(location.state) && location.state.reason === 'expired';

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    if (pending) {
      return;
    }
    const found = validateLogin(values);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      return;
    }
    setFormError(null);
    setPending(true);
    try {
      const user = await login({ email: values.email.trim(), password: values.password });
      void navigate(redirectTarget(location.state, user.role), { replace: true });
    } catch (error) {
      const apiError = toApiError(error);
      const placed = splitApiError(apiError, FIELDS);
      setErrors(placed.fieldErrors);
      setFormError(placed.formError);
      if (apiError.code === 'INVALID_CREDENTIALS') {
        setValues((current) => ({ ...current, password: '' }));
      }
      setPending(false);
    }
  }

  return (
    <AuthLayout
      title="Log in"
      subtitle="Welcome back. Log in to find and book events."
      footer={
        <>
          New here?{' '}
          <Link
            to="/register"
            className="focus-ring rounded font-semibold text-brand-700 hover:underline"
          >
            Create an account
          </Link>
        </>
      }
    >
      {sessionExpired && (
        <Alert tone="info" className="mb-4">
          Your session has expired. Please log in again.
        </Alert>
      )}
      {formError !== null && (
        <Alert tone="error" className="mb-4">
          {formError}
        </Alert>
      )}
      <form
        method="post"
        noValidate
        onSubmit={(event) => void handleSubmit(event)}
        className="space-y-4"
      >
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          value={values.email}
          error={errors.email}
          onChange={(event) => {
            setValues({ ...values, email: event.target.value });
          }}
        />
        <TextField
          label="Password"
          type="password"
          autoComplete="current-password"
          value={values.password}
          error={errors.password}
          onChange={(event) => {
            setValues({ ...values, password: event.target.value });
          }}
        />
        <Button type="submit" loading={pending} fullWidth>
          {pending ? 'Logging in…' : 'Log in'}
        </Button>
      </form>
    </AuthLayout>
  );
}
