import { loadConfig } from '../../src/config/env';

describe('loadConfig', () => {
  const databaseUrl = 'postgresql://user:pw@localhost:5432/app';

  it('reads DATABASE_URL, PORT and BCRYPT_ROUNDS from the environment', () => {
    const config = loadConfig({ DATABASE_URL: databaseUrl, PORT: '4000', BCRYPT_ROUNDS: '4' });

    expect(config).toEqual({ databaseUrl, port: 4000, bcryptRounds: 4 });
  });

  it('defaults PORT to 3000 and BCRYPT_ROUNDS to 10', () => {
    const config = loadConfig({ DATABASE_URL: databaseUrl });

    expect(config).toEqual({ databaseUrl, port: 3000, bcryptRounds: 10 });
  });

  it('throws when DATABASE_URL is missing', () => {
    expect(() => loadConfig({})).toThrow('DATABASE_URL is required');
  });

  it.each(['abc', '3', '32', '10.5'])('throws when BCRYPT_ROUNDS is %p', (rounds) => {
    expect(() => loadConfig({ DATABASE_URL: databaseUrl, BCRYPT_ROUNDS: rounds })).toThrow(
      'BCRYPT_ROUNDS must be an integer between 4 and 31',
    );
  });
});
