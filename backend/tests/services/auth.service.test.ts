import { ConflictError, UnauthorizedError } from '../../src/errors/httpErrors';
import { AuthService } from '../../src/services/auth.service';
import { FakePasswordHasher } from '../helpers/fakes/fakePasswordHasher';
import { FakeTokenService } from '../helpers/fakes/fakeTokenService';
import { InMemoryUserRepository } from '../helpers/fakes/inMemoryUserRepository';
import type { PasswordHasher } from '../../src/services/security/passwordHasher';

const input = { email: 'asha@example.com', name: 'Asha', password: 'S3cure!pass' };

function setup() {
  const users = new InMemoryUserRepository();
  const tokens = new FakeTokenService();
  const passwordHasher = new FakePasswordHasher();
  const service = new AuthService(users, passwordHasher, tokens);
  return { users, tokens, passwordHasher, service };
}

describe('AuthService.register', () => {
  it('stores the hashed password, never the plain one', async () => {
    const { users, service } = setup();

    await service.register(input);

    expect(users.users).toHaveLength(1);
    expect(users.users[0]?.passwordHash).toBe('hashed:S3cure!pass');
  });

  it('returns the new user as a USER without the password hash', async () => {
    const { users, service } = setup();

    const user = await service.register(input);

    expect(user).toEqual({
      id: users.users[0]?.id,
      email: 'asha@example.com',
      name: 'Asha',
      role: 'USER',
      createdAt: users.users[0]?.createdAt,
    });
    expect(user).not.toHaveProperty('passwordHash');
  });

  it('stores the email trimmed and lowercase', async () => {
    const { users, service } = setup();

    const user = await service.register({ ...input, email: '  Asha@Example.COM  ' });

    expect(users.users[0]?.email).toBe('asha@example.com');
    expect(user.email).toBe('asha@example.com');
  });

  it('rejects an email that differs only in case with ConflictError EMAIL_TAKEN (409)', async () => {
    const { service } = setup();
    await service.register({ ...input, email: 'Asha@Example.com' });

    const attempt = service.register({ ...input, email: 'asha@example.com' });

    await expect(attempt).rejects.toBeInstanceOf(ConflictError);
    await expect(attempt).rejects.toMatchObject({ code: 'EMAIL_TAKEN', statusCode: 409 });
  });

  it('never calls repository create for a duplicate email', async () => {
    const { users, service } = setup();
    await service.register(input);
    const createSpy = jest.spyOn(users, 'create');

    await service.register(input).catch(() => undefined);

    expect(createSpy).not.toHaveBeenCalled();
  });
});

describe('AuthService.login', () => {
  async function registeredUser() {
    const context = setup();
    const user = await context.service.register(input);
    return { ...context, user };
  }

  it('returns a token for the user id and role, together with the user', async () => {
    const { service, user } = await registeredUser();

    await expect(service.login({ email: input.email, password: input.password })).resolves.toEqual({
      token: `token-for:${user.id}:USER`,
      user: {
        id: user.id,
        email: 'asha@example.com',
        name: 'Asha',
        role: 'USER',
        createdAt: user.createdAt,
      },
    });
  });

  it('signs a token with exactly the sub and role claims', async () => {
    const { service, tokens, user } = await registeredUser();

    await service.login({ email: input.email, password: input.password }).catch(() => undefined);

    expect(tokens.signed).toEqual([{ sub: user.id, role: 'USER' }]);
  });

  it('normalises the email before looking the user up', async () => {
    const { service } = await registeredUser();

    await expect(
      service.login({ email: 'ASHA@Example.com ', password: input.password }),
    ).resolves.toMatchObject({ user: { email: 'asha@example.com' } });
  });

  it('never includes the password hash in the result', async () => {
    const { service } = await registeredUser();

    const result = await service
      .login({ email: input.email, password: input.password })
      .catch(() => undefined);

    expect(result).toBeDefined();
    expect(result?.user).not.toHaveProperty('passwordHash');
    expect(JSON.stringify(result)).not.toContain('hashed:');
  });
});

describe('AuthService.login with invalid credentials', () => {
  async function registeredUser() {
    const context = setup();
    await context.service.register(input);
    return context;
  }

  /** Runs a login expected to fail and returns the rejection reason. */
  async function failedLogin(service: AuthService, email: string, password: string) {
    return service.login({ email, password }).then(
      () => {
        throw new Error('login unexpectedly succeeded');
      },
      (error: unknown) => error,
    );
  }

  it('rejects a wrong password with UnauthorizedError INVALID_CREDENTIALS (401)', async () => {
    const { service } = await registeredUser();

    const error = await failedLogin(service, input.email, 'Wr0ng!password');

    expect(error).toBeInstanceOf(UnauthorizedError);
    expect(error).toMatchObject({ statusCode: 401, code: 'INVALID_CREDENTIALS' });
  });

  it('rejects an unknown email with UnauthorizedError INVALID_CREDENTIALS (401)', async () => {
    const { service } = await registeredUser();

    const error = await failedLogin(service, 'nobody@example.com', input.password);

    expect(error).toBeInstanceOf(UnauthorizedError);
    expect(error).toMatchObject({ statusCode: 401, code: 'INVALID_CREDENTIALS' });
  });

  it('gives identical errors for both cases that reveal neither the email nor what was wrong', async () => {
    const { service } = await registeredUser();

    const wrongPassword = (await failedLogin(
      service,
      input.email,
      'Wr0ng!password',
    )) as UnauthorizedError;
    const unknownEmail = (await failedLogin(
      service,
      'nobody@example.com',
      input.password,
    )) as UnauthorizedError;

    const summary = (error: UnauthorizedError) => ({
      statusCode: error.statusCode,
      code: error.code,
      message: error.message,
    });
    expect(summary(wrongPassword)).toEqual(summary(unknownEmail));
    expect(wrongPassword.code).toBe('INVALID_CREDENTIALS');
    expect(wrongPassword.message).toBe('Invalid email or password');
    expect(wrongPassword.message).not.toContain(input.email);
    expect(unknownEmail.message).not.toContain('nobody@example.com');
  });

  it('issues no token for either failure', async () => {
    const { service, tokens } = await registeredUser();

    await failedLogin(service, input.email, 'Wr0ng!password');
    await failedLogin(service, 'nobody@example.com', input.password);

    expect(tokens.signed).toEqual([]);
  });

  it('still runs a password comparison when the email is unknown', async () => {
    const { service, passwordHasher } = await registeredUser();
    const compareSpy = jest.spyOn(passwordHasher, 'compare');

    await failedLogin(service, 'nobody@example.com', input.password);

    expect(compareSpy).toHaveBeenCalledTimes(1);
    expect(compareSpy).toHaveBeenCalledWith(input.password, expect.any(String));
  });
});

describe('AuthService dummy password hash', () => {
  /** A hasher whose hash() settles only when the test says so. */
  function controllableHasher() {
    let settle: { resolve: (hash: string) => void; reject: (error: Error) => void } | undefined;
    const compare = jest.fn((_plain: string, _hash: string) => Promise.resolve(false));
    const hasher: PasswordHasher = {
      hash: () =>
        new Promise<string>((resolve, reject) => {
          settle = { resolve, reject };
        }),
      compare,
    };
    const control = () => {
      if (settle === undefined) {
        throw new Error('hash() was not called');
      }
      return settle;
    };
    return { hasher, compare, control };
  }

  const flushPromises = () => new Promise((resolve) => setImmediate(resolve));

  it('makes a login that arrives before the dummy hash is ready wait for it', async () => {
    const { hasher, compare, control } = controllableHasher();
    const service = new AuthService(new InMemoryUserRepository(), hasher, new FakeTokenService());

    const attempt = service.login({ email: 'nobody@example.com', password: 'S3cure!pass' });
    await flushPromises();
    expect(compare).not.toHaveBeenCalled();

    control().resolve('dummy-hash');

    await expect(attempt).rejects.toBeInstanceOf(UnauthorizedError);
    expect(compare).toHaveBeenCalledWith('S3cure!pass', 'dummy-hash');
  });

  it('does not cause an unhandled rejection if the dummy hash fails, and surfaces it on login', async () => {
    const unhandled = jest.fn();
    process.on('unhandledRejection', unhandled);
    try {
      const { hasher, control } = controllableHasher();
      const service = new AuthService(new InMemoryUserRepository(), hasher, new FakeTokenService());

      control().reject(new Error('hashing failed'));
      await flushPromises();
      await flushPromises();

      expect(unhandled).not.toHaveBeenCalled();
      await expect(
        service.login({ email: 'nobody@example.com', password: 'S3cure!pass' }),
      ).rejects.toThrow('hashing failed');
    } finally {
      process.off('unhandledRejection', unhandled);
    }
  });
});
