/** A token lifetime in the `ms` format jsonwebtoken accepts, restricted to e.g. `15m`, `1h`, `7d`. */
export type JwtDuration = `${number}${'s' | 'm' | 'h' | 'd'}`;

/** Application settings read from environment variables. */
export interface AppConfig {
  databaseUrl: string;
  port: number;
  bcryptRounds: number;
  jwtSecret: string;
  jwtExpiresIn: JwtDuration;
}

const DEFAULT_PORT = 3000;
const DEFAULT_BCRYPT_ROUNDS = 10;
const MIN_BCRYPT_ROUNDS = 4;
const MAX_BCRYPT_ROUNDS = 31;
const MIN_JWT_SECRET_LENGTH = 32;
const DEFAULT_JWT_EXPIRES_IN: JwtDuration = '1h';

/**
 * Reads and validates the application settings.
 *
 * @param env - Environment variables, e.g. `process.env`.
 * @returns The validated config, with defaults for PORT (3000), BCRYPT_ROUNDS (10) and
 *   JWT_EXPIRES_IN (1h). JWT_SECRET has no default.
 * @throws {Error} If DATABASE_URL is missing, JWT_SECRET is missing or shorter than 32
 *   characters, BCRYPT_ROUNDS is not an integer in 4..31, or JWT_EXPIRES_IN is malformed.
 */
export function loadConfig(env: NodeJS.ProcessEnv): AppConfig {
  const databaseUrl = env.DATABASE_URL;
  if (databaseUrl === undefined || databaseUrl === '') {
    throw new Error('DATABASE_URL is required');
  }
  return {
    databaseUrl,
    port: env.PORT === undefined ? DEFAULT_PORT : Number(env.PORT),
    bcryptRounds: parseBcryptRounds(env.BCRYPT_ROUNDS),
    jwtSecret: parseJwtSecret(env.JWT_SECRET),
    jwtExpiresIn: parseJwtExpiresIn(env.JWT_EXPIRES_IN),
  };
}

function parseBcryptRounds(value: string | undefined): number {
  if (value === undefined) {
    return DEFAULT_BCRYPT_ROUNDS;
  }
  const rounds = Number(value);
  if (!Number.isInteger(rounds) || rounds < MIN_BCRYPT_ROUNDS || rounds > MAX_BCRYPT_ROUNDS) {
    throw new Error(
      `BCRYPT_ROUNDS must be an integer between ${String(MIN_BCRYPT_ROUNDS)} and ${String(MAX_BCRYPT_ROUNDS)}`,
    );
  }
  return rounds;
}

function parseJwtSecret(value: string | undefined): string {
  if (value === undefined || value.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(
      `JWT_SECRET is required and must be at least ${String(MIN_JWT_SECRET_LENGTH)} characters`,
    );
  }
  return value;
}

function isJwtDuration(value: string): value is JwtDuration {
  return /^\d+[smhd]$/.test(value);
}

function parseJwtExpiresIn(value: string | undefined): JwtDuration {
  if (value === undefined) {
    return DEFAULT_JWT_EXPIRES_IN;
  }
  if (!isJwtDuration(value)) {
    throw new Error(
      'JWT_EXPIRES_IN must be a whole number followed by s, m, h or d (e.g. 15m, 1h, 7d)',
    );
  }
  return value;
}
