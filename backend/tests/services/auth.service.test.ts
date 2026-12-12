import { ConflictError } from '../../src/errors/httpErrors';
import { AuthService } from '../../src/services/auth.service';
import { FakePasswordHasher } from '../helpers/fakes/fakePasswordHasher';
import { InMemoryUserRepository } from '../helpers/fakes/inMemoryUserRepository';

describe('AuthService.register', () => {
  const input = { email: 'asha@example.com', name: 'Asha', password: 'S3cure!pass' };

  function setup() {
    const users = new InMemoryUserRepository();
    const service = new AuthService(users, new FakePasswordHasher());
    return { users, service };
  }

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
