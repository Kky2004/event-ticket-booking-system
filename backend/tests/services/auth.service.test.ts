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
});
