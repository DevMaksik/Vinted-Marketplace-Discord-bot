import pino from "pino";
import type { AppConfig } from "../../config/env.js";

export function createLogger(config: Pick<AppConfig, "LOG_LEVEL" | "NODE_ENV">) {
  const options: pino.LoggerOptions = {
    level: config.LOG_LEVEL,
    redact: {
      paths: ["DISCORD_TOKEN", "*.token", "*.secret", "*.password", "req.headers.authorization"],
      censor: "[UKRYTE]"
    }
  };
  if (config.NODE_ENV === "development") {
    options.transport = {
      target: "pino-pretty",
      options: { colorize: true, translateTime: "SYS:standard" }
    };
  }
  return pino(options);
}
