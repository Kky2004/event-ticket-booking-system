import 'dotenv/config';
import { createApp } from './app';
import { loadConfig } from './config/env';
import { createPrismaClient } from './lib/prisma';
import { PrismaUserRepository } from './repositories/prismaUser.repository';
import { BcryptPasswordHasher } from './services/security/bcryptPasswordHasher';

// Composition root: the only place that builds the Prisma client and real adapters.
const config = loadConfig(process.env);
const prisma = createPrismaClient(config.databaseUrl);

const app = createApp({
  users: new PrismaUserRepository(prisma),
  passwordHasher: new BcryptPasswordHasher(config.bcryptRounds),
});

const server = app.listen(config.port, () => {
  console.log(`API listening on http://localhost:${String(config.port)}`);
});

function shutdown(): void {
  server.close(() => {
    void prisma.$disconnect();
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
