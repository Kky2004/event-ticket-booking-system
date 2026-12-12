import { ConflictError } from '../../src/errors/httpErrors';
import { AuthService } from '../../src/services/auth.service';
import { FakePasswordHasher } from '../helpers/fakes/fakePasswordHasher';
import { FakeTokenService } from '../helpers/fakes/fakeTokenService';
import { InMemoryUserRepository } from '../helpers/fakes/inMemoryUserRepository';

const input = { email: 'asha@example.com', name: 'Asha', password: 'S3cure!pass' };

function setup() {
  const users = new InMemoryUserRepository();
  const tokens = new FakeTokenService();
  const service = new AuthService(users, new FakePasswordHasher(), tokens);
  return { users, tokens, service };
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
