/** Application settings read from environment variables. */
export interface AppConfig {
  databaseUrl: string;
  port: number;
  bcryptRounds: number;
}

/**
 * Not implemented yet (RED stub).
 *
 * @param _env - Environment variables, e.g. `process.env`.
 * @returns Placeholder config.
 */
export function loadConfig(_env: NodeJS.ProcessEnv): AppConfig {
  return { databaseUrl: '', port: 0, bcryptRounds: 0 };
}
