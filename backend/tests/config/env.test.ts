import { loadConfig } from '../../src/config/env';

describe('loadConfig', () => {
  const databaseUrl = 'postgresql://user:pw@localhost:5432/app';
  const jwtSecret = 'x'.repeat(32);
  const required = { DATABASE_URL: databaseUrl, JWT_SECRET: jwtSecret };

  it('reads every setting from the environment', () => {
    const config = loadConfig({
      ...required,
      PORT: '4000',
      BCRYPT_ROUNDS: '4',
      JWT_EXPIRES_IN: '15m',
    });

    expect(config).toEqual({
      databaseUrl,
      port: 4000,
      bcryptRounds: 4,
      jwtSecret,
      jwtExpiresIn: '15m',
    });
  });

  it('defaults PORT to 3000, BCRYPT_ROUNDS to 10 and JWT_EXPIRES_IN to 1h', () => {
    const config = loadConfig(required);

    expect(config).toEqual({
      databaseUrl,
      port: 3000,
      bcryptRounds: 10,
      jwtSecret,
      jwtExpiresIn: '1h',
    });
  });

  it('throws when DATABASE_URL is missing', () => {
    expect(() => loadConfig({ JWT_SECRET: jwtSecret })).toThrow('DATABASE_URL is required');
  });

  it.each(['abc', '3', '32', '10.5'])('throws when BCRYPT_ROUNDS is %p', (rounds) => {
    expect(() => loadConfig({ ...required, BCRYPT_ROUNDS: rounds })).toThrow(
      'BCRYPT_ROUNDS must be an integer between 4 and 31',
    );
  });

  it('throws when JWT_SECRET is missing (there is no default)', () => {
    expect(() => loadConfig({ DATABASE_URL: databaseUrl })).toThrow(
      'JWT_SECRET is required and must be at least 32 characters',
    );
  });

  it('throws when JWT_SECRET is shorter than 32 characters', () => {
    expect(() => loadConfig({ ...required, JWT_SECRET: 'x'.repeat(31) })).toThrow(
      'JWT_SECRET is required and must be at least 32 characters',
    );
  });

  it.each(['abc', '1x', '-5m', '1.5h', ''])('throws when JWT_EXPIRES_IN is %p', (expiresIn) => {
    expect(() => loadConfig({ ...required, JWT_EXPIRES_IN: expiresIn })).toThrow(
      'JWT_EXPIRES_IN must be a whole number followed by s, m, h or d (e.g. 15m, 1h, 7d)',
    );
  });
});
