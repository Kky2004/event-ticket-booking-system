import { useState } from 'react';
import type { ReactElement, SubmitEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/authContext';
import { validateLogin } from '../auth/credentialRules';
import type { FieldErrors, LoginValues } from '../auth/credentialRules';
import { redirectTarget } from '../auth/redirect';
import { AuthLayout } from '../components/layout/AuthLayout';
import { Button } from '../components/ui/Button';
import { TextField } from '../components/ui/TextField';

/**
 * The login form. Checks the fields like the backend, logs in through useAuth and then returns
 * the user to the page they came from (router state `from`) or to /events.
 *
 * @returns The page.
 */
export function LoginPage(): ReactElement {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [values, setValues] = useState<LoginValues>({ email: '', password: '' });
  const [errors, setErrors] = useState<FieldErrors<keyof LoginValues>>({});
  const [pending, setPending] = useState(false);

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
    setPending(true);
    try {
      await login({ email: values.email.trim(), password: values.password });
      void navigate(redirectTarget(location.state), { replace: true });
    } catch {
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
