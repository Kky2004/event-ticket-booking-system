import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, NETWORK_ERROR, NETWORK_ERROR_MESSAGE } from '../../src/api/apiError';
import type { User } from '../../src/api/types';
import { RegisterPage } from '../../src/pages/RegisterPage';
import { makeSession, makeUser } from '../helpers/sessions';
import {
  LocationDisplay,
  currentLocation,
  renderWithProviders,
} from '../helpers/renderWithProviders';

const PASSWORD = 'S3cure!pass';

function renderRegister() {
  return renderWithProviders(
    <>
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/login" element={<h1>Login page</h1>} />
        <Route path="/events" element={<h1>Events page</h1>} />
      </Routes>
      <LocationDisplay />
    </>,
    { route: '/register' },
  );
}

const nameField = () => screen.getByLabelText('Name');
const emailField = () => screen.getByLabelText('Email');
const passwordField = () => screen.getByLabelText('Password');
const submitButton = () => screen.getByRole('button', { name: /create account/i });

type Setup = ReturnType<typeof renderRegister>;

async function fill(
  user: Setup['user'],
  values: { name?: string; email?: string; password?: string },
) {
  if (values.name) await user.type(nameField(), values.name);
  if (values.email) await user.type(emailField(), values.email);
  if (values.password) await user.type(passwordField(), values.password);
}

async function fillValid(user: Setup['user'], password = PASSWORD) {
  await fill(user, { name: 'Asha', email: 'asha@example.com', password });
}

describe('RegisterPage', () => {
  describe('form', () => {
    it('has a heading, labelled name, email and password fields and a submit button', () => {
      renderRegister();

      expect(
        screen.getByRole('heading', { level: 1, name: 'Create an account' }),
      ).toBeInTheDocument();
      expect(nameField()).toHaveAttribute('autocomplete', 'name');
      expect(emailField()).toHaveAttribute('type', 'email');
      expect(passwordField()).toHaveAttribute('type', 'password');
      expect(passwordField()).toHaveAttribute('autocomplete', 'new-password');
      expect(submitButton()).toHaveAttribute('type', 'submit');
      expect(submitButton().closest('form')).toHaveAttribute('method', 'post');
    });

    it('tells the user the password rule before they type', () => {
      renderRegister();

      expect(passwordField()).toHaveAccessibleDescription('At least 8 characters.');
    });

    it('links to the login page', async () => {
      const { user } = renderRegister();

      await user.click(screen.getByRole('link', { name: /log in/i }));

      expect(currentLocation()).toBe('/login');
    });
  });

  describe('client checks (same rules as the backend)', () => {
    it('requires name, email and password, and does not call the API', async () => {
      const { user, api } = renderRegister();

      await user.click(submitButton());

      expect(screen.getByText('Name is required')).toBeInTheDocument();
      expect(screen.getByText('Email is required')).toBeInTheDocument();
      expect(screen.getByText('Password is required')).toBeInTheDocument();
      expect(nameField()).toHaveAttribute('aria-invalid', 'true');
      expect(api.auth.register).not.toHaveBeenCalled();
    });

    it('treats a name of spaces as missing', async () => {
      const { user, api } = renderRegister();

      await fill(user, { name: '   ', email: 'asha@example.com', password: PASSWORD });
      await user.click(submitButton());

      expect(screen.getByText('Name is required')).toBeInTheDocument();
      expect(api.auth.register).not.toHaveBeenCalled();
    });

    it('allows a 100-character name and rejects 101 characters (after trimming)', async () => {
      const { user, api } = renderRegister();
      api.auth.register.mockReturnValue(new Promise<User>(() => undefined));

      await fill(user, { name: 'n'.repeat(101), email: 'asha@example.com', password: PASSWORD });
      await user.click(submitButton());
      expect(screen.getByText('Name must be at most 100 characters')).toBeInTheDocument();

      await user.clear(nameField());
      await user.type(nameField(), ` ${'n'.repeat(100)} `);
      await user.click(submitButton());
      expect(screen.queryByText('Name must be at most 100 characters')).not.toBeInTheDocument();
      expect(api.auth.register).toHaveBeenCalledTimes(1);
    });

    it('rejects an invalid email', async () => {
      const { user, api } = renderRegister();

      await fill(user, { name: 'Asha', email: 'asha@example', password: PASSWORD });
      await user.click(submitButton());

      expect(screen.getByText('Email must be a valid email address')).toBeInTheDocument();
      expect(api.auth.register).not.toHaveBeenCalled();
    });

    it('rejects a password under 8 characters and accepts exactly 8', async () => {
      const { user, api } = renderRegister();
      api.auth.register.mockReturnValue(new Promise<User>(() => undefined));

      await fillValid(user, '1234567');
      await user.click(submitButton());
      expect(screen.getByText('Password must be at least 8 characters')).toBeInTheDocument();
      expect(api.auth.register).not.toHaveBeenCalled();

      await user.type(passwordField(), '8');
      await user.click(submitButton());
      expect(api.auth.register).toHaveBeenCalledTimes(1);
    });

    it('accepts exactly 72 bytes and rejects 73 or more (UTF-8)', async () => {
      const { user, api } = renderRegister();
      api.auth.register.mockReturnValue(new Promise<User>(() => undefined));

      await fillValid(user, `${'é'.repeat(36)}x`); // 73 bytes
      await user.click(submitButton());
      expect(screen.getByText('Password must be at most 72 bytes')).toBeInTheDocument();
      expect(api.auth.register).not.toHaveBeenCalled();

      await user.type(passwordField(), '{Backspace}'); // 72 bytes
      await user.click(submitButton());
      expect(api.auth.register).toHaveBeenCalledTimes(1);
    });
  });

  describe('signing up', () => {
    it('registers with trimmed name and email, then logs in, then goes to /events', async () => {
      const { user, api } = renderRegister();
      const created = makeUser();
      api.auth.register.mockResolvedValue(created);
      api.auth.login.mockResolvedValue(makeSession(created));

      await fill(user, { name: '  Asha ', email: ' asha@example.com ', password: ` ${PASSWORD}` });
      await user.click(submitButton());

      expect(await screen.findByRole('heading', { name: 'Events page' })).toBeInTheDocument();
      expect(api.auth.register).toHaveBeenCalledWith({
        name: 'Asha',
        email: 'asha@example.com',
        password: ` ${PASSWORD}`,
      });
      expect(api.auth.login).toHaveBeenCalledWith({
        email: 'asha@example.com',
        password: ` ${PASSWORD}`,
      });
      expect(currentLocation()).toBe('/events');
    });

    it('logs in only after the account exists', async () => {
      const { user, api } = renderRegister();
      let finishRegister: (created: User) => void = () => undefined;
      api.auth.register.mockReturnValue(
        new Promise<User>((resolve) => {
          finishRegister = resolve;
        }),
      );
      api.auth.login.mockResolvedValue(makeSession());

      await fillValid(user);
      await user.click(submitButton());
      expect(api.auth.login).not.toHaveBeenCalled();

      finishRegister(makeUser());
      expect(await screen.findByRole('heading', { name: 'Events page' })).toBeInTheDocument();
      expect(api.auth.login).toHaveBeenCalledTimes(1);
    });

    it('disables the button while working, so a second click sends nothing', async () => {
      const { user, api } = renderRegister();
      api.auth.register.mockReturnValue(new Promise<User>(() => undefined));

      await fillValid(user);
      await user.click(submitButton());

      const pending = screen.getByRole('button', { name: /creating account/i });
      expect(pending).toBeDisabled();
      await user.click(pending);
      expect(api.auth.register).toHaveBeenCalledTimes(1);
    });
  });

  describe('errors from the API', () => {
    it('shows EMAIL_TAKEN on the email field, without an alert, and does not log in', async () => {
      const { user, api } = renderRegister();
      api.auth.register.mockRejectedValue(
        new ApiError({
          status: 409,
          code: 'EMAIL_TAKEN',
          message: 'An account with this email already exists',
        }),
      );

      await fillValid(user);
      await user.click(submitButton());

      expect(
        await screen.findByText('An account with this email already exists'),
      ).toBeInTheDocument();
      expect(emailField()).toHaveAccessibleDescription('An account with this email already exists');
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      expect(api.auth.login).not.toHaveBeenCalled();
      expect(submitButton()).toBeEnabled();
    });

    it('shows VALIDATION_ERROR details on their fields', async () => {
      const { user, api } = renderRegister();
      api.auth.register.mockRejectedValue(
        new ApiError({
          status: 400,
          code: 'VALIDATION_ERROR',
          message: 'Invalid request',
          details: [
            { path: 'name', message: 'Name is not allowed' },
            { path: 'password', message: 'Password is too common' },
          ],
        }),
      );

      await fillValid(user);
      await user.click(submitButton());

      expect(await screen.findByText('Name is not allowed')).toBeInTheDocument();
      expect(screen.getByText('Password is too common')).toBeInTheDocument();
    });

    it('shows a network error in an alert', async () => {
      const { user, api } = renderRegister();
      api.auth.register.mockRejectedValue(
        new ApiError({ status: null, code: NETWORK_ERROR, message: NETWORK_ERROR_MESSAGE }),
      );

      await fillValid(user);
      await user.click(submitButton());

      expect(await screen.findByRole('alert')).toHaveTextContent(NETWORK_ERROR_MESSAGE);
    });

    it('says the account exists and links to login when the login after it fails', async () => {
      const { user, api } = renderRegister();
      api.auth.register.mockResolvedValue(makeUser());
      api.auth.login.mockRejectedValue(
        new ApiError({ status: null, code: NETWORK_ERROR, message: NETWORK_ERROR_MESSAGE }),
      );

      await fillValid(user);
      await user.click(submitButton());

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('Your account was created, but logging in failed.');
      expect(alert).toHaveTextContent(NETWORK_ERROR_MESSAGE);
      await user.click(screen.getByRole('link', { name: 'Log in now' }));
      expect(currentLocation()).toBe('/login');
    });

    it('never shows the password in the page, the URL or the console', async () => {
      const secret = 'Sup3r-Secret-Value!';
      const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((method) =>
        vi.spyOn(console, method).mockImplementation(() => undefined),
      );
      const { user, api } = renderRegister();
      api.auth.register.mockRejectedValue(
        new ApiError({
          status: 409,
          code: 'EMAIL_TAKEN',
          message: 'An account with this email already exists',
        }),
      );

      await fillValid(user, secret);
      await user.click(submitButton());
      await screen.findByText('An account with this email already exists');

      expect(document.body.textContent).not.toContain(secret);
      expect(currentLocation()).not.toContain(secret);
      for (const spy of spies) {
        expect(spy).not.toHaveBeenCalled();
      }
    });
  });
});
