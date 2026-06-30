import { loadConfig } from "./config/env.js";
import { createPrismaClient } from "./infrastructure/database/prismaClient.js";
import { createLogger } from "./infrastructure/logging/logger.js";
import { createApp } from "./app.js";

const config = loadConfig();
const logger = createLogger(config);
const prisma = createPrismaClient();
const app = createApp(config, prisma, logger);

const shutdown = async (signal: string) => {
  logger.info({ signal }, "Odebrano sygnal zatrzymania.");
  await app.stop();
  process.exit(0);
};

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});
process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});

try {
  await app.start();
} catch (error) {
  logger.fatal({ error }, "Nie udalo sie uruchomic aplikacji.");
  await prisma.$disconnect();
  process.exit(1);
}
