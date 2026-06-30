import "dotenv/config";
import { z } from "zod";

const booleanFromString = z
  .string()
  .default("false")
  .transform((value) => value.toLowerCase() === "true");

const optionalCsv = z
  .string()
  .optional()
  .transform((value) =>
    value
      ? value
          .split(",")
          .map((item) => item.trim())
          .filter(Boolean)
      : []
  );

const discordId = z.string().regex(/^\d{10,25}$/, "Nieprawidlowe ID Discord");

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  LOG_LEVEL: z.enum(["trace", "debug", "info", "warn", "error", "fatal"]).default("info"),
  DATABASE_URL: z.string().min(1),
  DISCORD_TOKEN: z.string().min(20).optional(),
  DISCORD_CLIENT_ID: discordId.optional(),
  DISCORD_GUILD_ID: discordId.optional(),
  DISCORD_NOTIFICATION_CHANNEL_ID: discordId.optional(),
  DISCORD_DEAL_CHANNEL_ID: discordId.optional(),
  DISCORD_ADMIN_USER_IDS: optionalCsv,
  DISCORD_ADMIN_ROLE_IDS: optionalCsv,
  ALLOW_DISCORD_ADMINISTRATOR_PERMISSION: booleanFromString.default("true"),
  ENABLE_MOCK_PROVIDER: booleanFromString.default("true"),
  ENABLE_VINTED_PROVIDER: booleanFromString.default("false"),
  VINTED_BASE_URL: z.string().url().default("https://www.vinted.pl"),
  VINTED_CATALOG_PATH: z.string().default("/api/v2/catalog/items"),
  VINTED_LOCALE: z.string().default("pl"),
  VINTED_CURRENCY: z.string().length(3).default("PLN"),
  VINTED_SESSION_COOKIE: z.string().optional(),
  VINTED_RESULTS_PER_PAGE: z.coerce.number().int().min(1).max(96).default(96),
  VINTED_MAX_PAGES: z.coerce.number().int().min(1).max(20).default(5),
  ENABLE_FACEBOOK_MARKETPLACE_PROVIDER: booleanFromString.default("false"),
  FACEBOOK_MARKETPLACE_API_BASE_URL: z.string().url().optional(),
  FACEBOOK_MARKETPLACE_DEFAULT_CITY: z.string().default("Warsaw"),
  FACEBOOK_MARKETPLACE_DEFAULT_QUERY: z.string().default("ubrania"),
  FACEBOOK_MARKETPLACE_DEFAULT_MAX_PRICE: z.coerce.number().int().min(1).default(1000),
  ENABLE_EMAIL_NOTIFICATION_PROVIDER: booleanFromString.default("false"),
  EMAIL_IMAP_HOST: z.string().optional(),
  EMAIL_IMAP_PORT: z.coerce.number().int().min(1).max(65535).default(993),
  EMAIL_IMAP_SECURE: booleanFromString.default("true"),
  EMAIL_IMAP_USER: z.string().optional(),
  EMAIL_IMAP_APP_PASSWORD: z.string().optional(),
  EMAIL_IMAP_MAILBOX: z.string().default("INBOX"),
  EMAIL_APPROVED_SENDERS: optionalCsv,
  EMAIL_MARK_SEEN: booleanFromString.default("true"),
  EMAIL_MAX_MESSAGES_PER_CYCLE: z.coerce.number().int().min(1).max(100).default(25),
  ENABLE_APPROVED_FEED_PROVIDER: booleanFromString.default("false"),
  APPROVED_FEED_URLS: optionalCsv,
  APPROVED_FEED_REQUIRE_HTTPS: booleanFromString.default("true"),
  ENABLE_MANUAL_PROVIDER: booleanFromString.default("true"),
  ENABLE_FILE_IMPORT_PROVIDER: booleanFromString.default("true"),
  POLL_INTERVAL_MINUTES: z.coerce.number().int().min(120).max(240).default(180),
  POLL_JITTER_SECONDS: z.coerce.number().int().min(0).max(300).default(30),
  POLL_JITTER_MINUTES: z.coerce.number().int().min(0).max(5).optional(),
  PROVIDER_CONCURRENCY: z.coerce.number().int().min(1).max(5).default(2),
  PROVIDER_MAX_CONCURRENCY: z.coerce.number().int().min(1).max(5).optional(),
  PROVIDER_TIMEOUT_MS: z.coerce.number().int().min(1000).max(300000).default(120000),
  PROVIDER_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(3),
  NOTIFICATION_MAX_PER_CYCLE: z.coerce.number().int().min(1).max(50).default(10),
  CHEAP_DEAL_ALERTS_ENABLED: booleanFromString.default("true"),
  CHEAP_DEAL_MEDIAN_RATIO: z.coerce.number().min(0.1).max(0.95).default(0.65),
  LISTING_RETENTION_DAYS: z.coerce.number().int().min(1).default(90),
  PRICE_DROP_ALERTS_ENABLED: booleanFromString.default("true"),
  WEBHOOK_IMPORT_ENABLED: booleanFromString.default("false"),
  WEBHOOK_IMPORT_SECRET: z.string().min(32).optional()
});

export type AppConfig = z.infer<typeof envSchema>;

export function loadConfig(): AppConfig {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const message = parsed.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");
    throw new Error(`Nieprawidlowa konfiguracja .env: ${message}`);
  }
  if (parsed.data.WEBHOOK_IMPORT_ENABLED && !parsed.data.WEBHOOK_IMPORT_SECRET) {
    throw new Error("WEBHOOK_IMPORT_SECRET jest wymagany, gdy WEBHOOK_IMPORT_ENABLED=true");
  }
  if (parsed.data.NODE_ENV === "production" && !parsed.data.DISCORD_TOKEN) {
    throw new Error("DISCORD_TOKEN jest wymagany w trybie produkcyjnym");
  }
  return parsed.data;
}
