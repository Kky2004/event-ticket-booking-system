/** Application settings read from environment variables. */
export interface AppConfig {
  databaseUrl: string;
  port: number;
  bcryptRounds: number;
  jwtSecret: string;
  jwtExpiresIn: string;
}

const DEFAULT_PORT = 3000;
const DEFAULT_BCRYPT_ROUNDS = 10;
const MIN_BCRYPT_ROUNDS = 4;
const MAX_BCRYPT_ROUNDS = 31;

/**
 * Reads and validates the application settings.
 *
 * @param env - Environment variables, e.g. `process.env`.
 * @returns The validated config, with defaults for PORT (3000) and BCRYPT_ROUNDS (10).
 * @throws {Error} If DATABASE_URL is missing or BCRYPT_ROUNDS is not an integer in 4..31.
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
    // RED stub: JWT settings are not read yet.
    jwtSecret: '',
    jwtExpiresIn: '',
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
