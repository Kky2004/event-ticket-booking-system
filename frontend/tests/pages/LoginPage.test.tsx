import { screen } from '@testing-library/react';
import { Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, NETWORK_ERROR, NETWORK_ERROR_MESSAGE } from '../../src/api/apiError';
import type { LoginResult } from '../../src/api/types';
import { LoginPage } from '../../src/pages/LoginPage';
import { makeSession } from '../helpers/sessions';
import {
  LocationDisplay,
  currentLocation,
  renderWithProviders,
} from '../helpers/renderWithProviders';
import type { RenderOptions } from '../helpers/renderWithProviders';

const PASSWORD = 'S3cure!pass';

function renderLogin(options: RenderOptions = {}) {
  return renderWithProviders(
    <>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<h1>Register page</h1>} />
        <Route path="/events" element={<h1>Events page</h1>} />
        <Route path="/bookings" element={<h1>Bookings page</h1>} />
        <Route path="/admin/events" element={<h1>Admin page</h1>} />
      </Routes>
      <LocationDisplay />
    </>,
    { route: '/login', ...options },
  );
}

function emailField() {
  return screen.getByLabelText('Email');
}

function passwordField() {
  return screen.getByLabelText('Password');
}

function submitButton() {
  return screen.getByRole('button', { name: /log in/i });
}

describe('LoginPage', () => {
  describe('form', () => {
    it('has a heading, labelled email and password fields and a submit button', () => {
      renderLogin();

      expect(screen.getByRole('heading', { level: 1, name: 'Log in' })).toBeInTheDocument();
      expect(emailField()).toHaveAttribute('type', 'email');
      expect(emailField()).toHaveAttribute('autocomplete', 'email');
      expect(passwordField()).toHaveAttribute('type', 'password');
      expect(passwordField()).toHaveAttribute('autocomplete', 'current-password');
      expect(submitButton()).toHaveAttribute('type', 'submit');
    });

    it('links to the register page', async () => {
      const { user } = renderLogin();

      await user.click(screen.getByRole('link', { name: /create an account/i }));

      expect(currentLocation()).toBe('/register');
    });

    it('never puts the form values in the URL (POST form, submitted by script)', () => {
      renderLogin();

      const form = submitButton().closest('form');
      expect(form).not.toBeNull();
      expect(form).toHaveAttribute('method', 'post');
    });
  });

  describe('client checks (same rules as the backend)', () => {
    it('requires email and password, and does not call the API', async () => {
      const { user, api } = renderLogin();

      await user.click(submitButton());

      expect(screen.getByText('Email is required')).toBeInTheDocument();
      expect(screen.getByText('Password is required')).toBeInTheDocument();
      expect(emailField()).toHaveAttribute('aria-invalid', 'true');
      expect(passwordField()).toHaveAttribute('aria-invalid', 'true');
      expect(api.auth.login).not.toHaveBeenCalled();
    });

    it('links each error to its field', async () => {
      const { user } = renderLogin();

      await user.click(submitButton());

      expect(emailField()).toHaveAccessibleDescription('Email is required');
      expect(passwordField()).toHaveAccessibleDescription('Password is required');
    });

    it.each(['asha', 'asha@', 'asha@example', '@example.com', 'asha@exa mple.com'])(
      'rejects %j as an email',
      async (email) => {
        const { user, api } = renderLogin();

        await user.type(emailField(), email);
        await user.type(passwordField(), PASSWORD);
        await user.click(submitButton());

        expect(screen.getByText('Email must be a valid email address')).toBeInTheDocument();
        expect(api.auth.login).not.toHaveBeenCalled();
      },
    );

    it('rejects a password over 72 bytes (bcrypt limit), counting UTF-8 bytes', async () => {
      const { user, api } = renderLogin();

      await user.type(emailField(), 'asha@example.com');
      await user.type(passwordField(), 'é'.repeat(37)); // 37 characters, 74 bytes
      await user.click(submitButton());

      expect(screen.getByText('Password must be at most 72 bytes')).toBeInTheDocument();
      expect(api.auth.login).not.toHaveBeenCalled();
    });

    it('accepts a short password at login (the 8-character rule is for registration)', async () => {
      const { user, api } = renderLogin();
      api.auth.login.mockResolvedValue(makeSession());

      await user.type(emailField(), 'asha@example.com');
      await user.type(passwordField(), 'x');
      await user.click(submitButton());

      expect(api.auth.login).toHaveBeenCalledWith({ email: 'asha@example.com', password: 'x' });
    });

    it('clears a field error once that field is fixed and submitted again', async () => {
      const { user } = renderLogin();
      await user.click(submitButton());

      await user.type(emailField(), 'asha@example.com');
      await user.click(submitButton());

      expect(screen.queryByText('Email is required')).not.toBeInTheDocument();
      expect(screen.getByText('Password is required')).toBeInTheDocument();
    });
  });

  describe('logging in', () => {
    it('sends the trimmed email and the password as typed', async () => {
      const { user, api } = renderLogin();
      api.auth.login.mockResolvedValue(makeSession());

      await user.type(emailField(), '  asha@example.com ');
      await user.type(passwordField(), ` ${PASSWORD} `);
      await user.click(submitButton());

      expect(api.auth.login).toHaveBeenCalledWith({
        email: 'asha@example.com',
        password: ` ${PASSWORD} `,
      });
    });

    it('goes to /events after logging in', async () => {
      const { user, api } = renderLogin();
      api.auth.login.mockResolvedValue(makeSession());

      await user.type(emailField(), 'asha@example.com');
      await user.type(passwordField(), PASSWORD);
      await user.click(submitButton());

      expect(await screen.findByRole('heading', { name: 'Events page' })).toBeInTheDocument();
      expect(currentLocation()).toBe('/events');
    });

    it('submits with the Enter key', async () => {
      const { user, api } = renderLogin();
      api.auth.login.mockResolvedValue(makeSession());

      await user.type(emailField(), 'asha@example.com');
      await user.type(passwordField(), `${PASSWORD}{Enter}`);

      expect(await screen.findByRole('heading', { name: 'Events page' })).toBeInTheDocument();
    });

    it('returns to the page in state.from, with its query string', async () => {
      const { user, api } = renderLogin({
        route: {
          pathname: '/login',
          state: { from: { pathname: '/bookings', search: '?tab=past' } },
        },
      });
      api.auth.login.mockResolvedValue(makeSession());

      await user.type(emailField(), 'asha@example.com');
      await user.type(passwordField(), PASSWORD);
      await user.click(submitButton());

      expect(await screen.findByRole('heading', { name: 'Bookings page' })).toBeInTheDocument();
      expect(currentLocation()).toBe('/bookings?tab=past');
    });

    it.each([
      ['the login page itself', { pathname: '/login' }],
      ['a protocol-relative path', { pathname: '//evil.example' }],
      ['a path without a leading slash', { pathname: 'events' }],
      ['a pathname that is not a string', { pathname: 42 }],
      ['a from that is not an object', 'bookings'],
    ])('ignores state.from that is %s and goes to /events', async (_label, from) => {
      const { user, api } = renderLogin({ route: { pathname: '/login', state: { from } } });
      api.auth.login.mockResolvedValue(makeSession());

      await user.type(emailField(), 'asha@example.com');
      await user.type(passwordField(), PASSWORD);
      await user.click(submitButton());

      expect(await screen.findByRole('heading', { name: 'Events page' })).toBeInTheDocument();
    });

    it('disables the button while logging in, so a second click sends nothing', async () => {
      const { user, api } = renderLogin();
      let finish: (result: LoginResult) => void = () => undefined;
      api.auth.login.mockReturnValue(
        new Promise<LoginResult>((resolve) => {
          finish = resolve;
        }),
      );

      await user.type(emailField(), 'asha@example.com');
      await user.type(passwordField(), PASSWORD);
      await user.click(submitButton());

      const pending = screen.getByRole('button', { name: /logging in/i });
      expect(pending).toBeDisabled();
      await user.click(pending);
      expect(api.auth.login).toHaveBeenCalledTimes(1);

      finish(makeSession());
      expect(await screen.findByRole('heading', { name: 'Events page' })).toBeInTheDocument();
    });
  });

  describe('errors from the API', () => {
    async function submitValid(user: ReturnType<typeof renderLogin>['user'], password = PASSWORD) {
      await user.type(emailField(), 'asha@example.com');
      await user.type(passwordField(), password);
      await user.click(submitButton());
    }

    it('shows INVALID_CREDENTIALS in an alert, empties the password and stays on the page', async () => {
      const { user, api } = renderLogin();
      api.auth.login.mockRejectedValue(
        new ApiError({
          status: 401,
          code: 'INVALID_CREDENTIALS',
          message: 'Invalid email or password',
        }),
      );

      await submitValid(user);

      expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
      expect(passwordField()).toHaveValue('');
      expect(emailField()).toHaveValue('asha@example.com');
      expect(submitButton()).toBeEnabled();
      expect(currentLocation()).toBe('/login');
    });

    it('shows a network error in an alert', async () => {
      const { user, api } = renderLogin();
      api.auth.login.mockRejectedValue(
        new ApiError({ status: null, code: NETWORK_ERROR, message: NETWORK_ERROR_MESSAGE }),
      );

      await submitValid(user);

      expect(await screen.findByRole('alert')).toHaveTextContent(NETWORK_ERROR_MESSAGE);
    });

    it('shows VALIDATION_ERROR details on their fields, without an alert', async () => {
      const { user, api } = renderLogin();
      api.auth.login.mockRejectedValue(
        new ApiError({
          status: 400,
          code: 'VALIDATION_ERROR',
          message: 'Invalid request',
          details: [{ path: 'email', message: 'Email is not allowed here' }],
        }),
      );

      await submitValid(user);

      expect(await screen.findByText('Email is not allowed here')).toBeInTheDocument();
      expect(emailField()).toHaveAccessibleDescription('Email is not allowed here');
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('shows details that belong to no field in the alert', async () => {
      const { user, api } = renderLogin();
      api.auth.login.mockRejectedValue(
        new ApiError({
          status: 400,
          code: 'VALIDATION_ERROR',
          message: 'Invalid request',
          details: [{ path: 'body', message: 'Body must be a JSON object' }],
        }),
      );

      await submitValid(user);

      expect(await screen.findByRole('alert')).toHaveTextContent('Body must be a JSON object');
    });

    it('shows a generic message for an unexpected failure, never its own text', async () => {
      const { user, api } = renderLogin();
      api.auth.login.mockRejectedValue(new TypeError('x is undefined at LoginPage.tsx:42'));

      await submitValid(user);

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent('Something went wrong. Please try again.');
      expect(alert).not.toHaveTextContent('LoginPage.tsx');
    });

    it('removes the old alert when the form is submitted again', async () => {
      const { user, api } = renderLogin();
      api.auth.login
        .mockRejectedValueOnce(
          new ApiError({
            status: 401,
            code: 'INVALID_CREDENTIALS',
            message: 'Invalid email or password',
          }),
        )
        .mockReturnValueOnce(new Promise<LoginResult>(() => undefined));
      await submitValid(user);
      await screen.findByRole('alert');

      await user.type(passwordField(), PASSWORD);
      await user.click(submitButton());

      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('never shows the password in the page, the URL or the console', async () => {
      const secret = 'Sup3r-Secret-Value!';
      const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((method) =>
        vi.spyOn(console, method).mockImplementation(() => undefined),
      );
      const { user, api } = renderLogin();
      api.auth.login.mockRejectedValue(
        new ApiError({
          status: 401,
          code: 'INVALID_CREDENTIALS',
          message: 'Invalid email or password',
        }),
      );

      await submitValid(user, secret);
      await screen.findByRole('alert');

      expect(document.body.textContent).not.toContain(secret);
      expect(currentLocation()).not.toContain(secret);
      for (const spy of spies) {
        expect(spy).not.toHaveBeenCalled();
      }
    });
  });

  describe('session expired notice', () => {
    it('explains that the session expired when state.reason is expired', () => {
      renderLogin({ route: { pathname: '/login', state: { reason: 'expired' } } });

      expect(screen.getByRole('status')).toHaveTextContent(
        'Your session has expired. Please log in again.',
      );
    });

    it.each([
      ['no state', undefined],
      ['another reason', { reason: 'logout' }],
      ['state that is not an object', 'expired'],
    ])('shows no notice with %s', (_label, state) => {
      renderLogin({ route: { pathname: '/login', state } });

      expect(screen.queryByText(/session has expired/i)).not.toBeInTheDocument();
    });
  });
});
