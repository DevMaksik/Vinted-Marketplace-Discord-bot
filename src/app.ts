import type { PrismaClient } from "@prisma/client";
import type { Logger } from "pino";
import type { AppConfig } from "./config/env.js";
import { MonitoringService } from "./application/services/MonitoringService.js";
import { ProviderRegistry } from "./application/services/ProviderRegistry.js";
import { PrismaBrandRepository } from "./infrastructure/database/repositories/PrismaBrandRepository.js";
import { PrismaFilterRepository } from "./infrastructure/database/repositories/PrismaFilterRepository.js";
import { PrismaListingRepository } from "./infrastructure/database/repositories/PrismaListingRepository.js";
import { PrismaSchedulerStateRepository } from "./infrastructure/database/repositories/PrismaSchedulerStateRepository.js";
import { DiscordBot } from "./infrastructure/discord/DiscordBot.js";
import {
  ApprovedFeedProvider,
  parseApprovedFeedSources
} from "./infrastructure/providers/approved-feed/ApprovedFeedProvider.js";
import { FacebookMarketplaceProvider } from "./infrastructure/providers/facebook-marketplace/FacebookMarketplaceProvider.js";
import { EmailNotificationListingProvider } from "./infrastructure/providers/email/EmailNotificationListingProvider.js";
import { FileImportProvider } from "./infrastructure/providers/file/FileImportProvider.js";
import { ManualListingProvider } from "./infrastructure/providers/manual/ManualListingProvider.js";
import { MockListingProvider } from "./infrastructure/providers/mock/MockListingProvider.js";
import { VintedProvider } from "./infrastructure/providers/vinted/VintedProvider.js";
import { DiscordNotificationProvider } from "./infrastructure/notifications/DiscordNotificationProvider.js";
import { NullNotificationProvider } from "./infrastructure/notifications/NullNotificationProvider.js";
import { Scheduler } from "./infrastructure/scheduler/Scheduler.js";

export type AppRuntime = {
  start(): Promise<void>;
  stop(): Promise<void>;
  monitoringService: MonitoringService;
  providers: ProviderRegistry;
};

export function createApp(config: AppConfig, prisma: PrismaClient, logger: Logger): AppRuntime {
  const brands = new PrismaBrandRepository(prisma);
  const filters = new PrismaFilterRepository(prisma);
  const listings = new PrismaListingRepository(prisma);
  const schedulerState = new PrismaSchedulerStateRepository(prisma);
  const providers = new ProviderRegistry();
  providers.register(new MockListingProvider(config.ENABLE_MOCK_PROVIDER));
  providers.register(
    new VintedProvider({
      enabled: config.ENABLE_VINTED_PROVIDER,
      baseUrl: config.VINTED_BASE_URL,
      catalogPath: config.VINTED_CATALOG_PATH,
      locale: config.VINTED_LOCALE,
      currency: config.VINTED_CURRENCY,
      sessionCookie: config.VINTED_SESSION_COOKIE,
      resultsPerPage: config.VINTED_RESULTS_PER_PAGE,
      maxPages: config.VINTED_MAX_PAGES,
      timeoutMs: config.PROVIDER_TIMEOUT_MS,
      maxRetries: config.PROVIDER_MAX_RETRIES
    })
  );
  providers.register(
    new FacebookMarketplaceProvider({
      enabled: config.ENABLE_FACEBOOK_MARKETPLACE_PROVIDER,
      apiBaseUrl: config.FACEBOOK_MARKETPLACE_API_BASE_URL,
      defaultCity: config.FACEBOOK_MARKETPLACE_DEFAULT_CITY,
      defaultQuery: config.FACEBOOK_MARKETPLACE_DEFAULT_QUERY,
      defaultMaxPrice: config.FACEBOOK_MARKETPLACE_DEFAULT_MAX_PRICE,
      timeoutMs: config.PROVIDER_TIMEOUT_MS,
      maxRetries: config.PROVIDER_MAX_RETRIES
    })
  );
  providers.register(
    new EmailNotificationListingProvider({
      enabled: config.ENABLE_EMAIL_NOTIFICATION_PROVIDER,
      host: config.EMAIL_IMAP_HOST,
      port: config.EMAIL_IMAP_PORT,
      secure: config.EMAIL_IMAP_SECURE,
      user: config.EMAIL_IMAP_USER,
      appPassword: config.EMAIL_IMAP_APP_PASSWORD,
      mailbox: config.EMAIL_IMAP_MAILBOX,
      approvedSenders: config.EMAIL_APPROVED_SENDERS,
      markSeen: config.EMAIL_MARK_SEEN,
      maxMessages: config.EMAIL_MAX_MESSAGES_PER_CYCLE
    })
  );
  providers.register(
    new ApprovedFeedProvider(
      config.ENABLE_APPROVED_FEED_PROVIDER,
      parseApprovedFeedSources(config.APPROVED_FEED_URLS),
      config.APPROVED_FEED_REQUIRE_HTTPS
    )
  );
  providers.register(new ManualListingProvider(config.ENABLE_MANUAL_PROVIDER));
  providers.register(
    new FileImportProvider(config.ENABLE_FILE_IMPORT_PROVIDER, process.env.FILE_IMPORT_PATH)
  );

  const nullNotifications = new NullNotificationProvider();
  let scheduler: Scheduler | undefined;

  const monitoringService = new MonitoringService(
    providers,
    brands,
    filters,
    listings,
    nullNotifications,
    undefined,
    config.NOTIFICATION_MAX_PER_CYCLE,
    config.CHEAP_DEAL_ALERTS_ENABLED,
    config.CHEAP_DEAL_MEDIAN_RATIO
  );

  return {
    monitoringService,
    providers,
    async start() {
      await prisma.$connect();
      const bot = new DiscordBot(config, logger, brands, filters, providers, nullNotifications);
      const notificationProvider = config.DISCORD_TOKEN
        ? new DiscordNotificationProvider(
            bot.client,
            config.DISCORD_NOTIFICATION_CHANNEL_ID,
            config.DISCORD_DEAL_CHANNEL_ID
          )
        : nullNotifications;
      bot.setNotificationProvider(notificationProvider);
      scheduler = new Scheduler(
        new MonitoringService(
          providers,
          brands,
          filters,
          listings,
          notificationProvider,
          undefined,
          config.NOTIFICATION_MAX_PER_CYCLE,
          config.CHEAP_DEAL_ALERTS_ENABLED,
          config.CHEAP_DEAL_MEDIAN_RATIO
        ),
        schedulerState,
        notificationProvider,
        config.POLL_INTERVAL_MINUTES,
        config.POLL_JITTER_MINUTES !== undefined
          ? config.POLL_JITTER_MINUTES * 60
          : config.POLL_JITTER_SECONDS,
        logger
      );
      bot.setScheduler(scheduler);
      await bot.start();
      activeBot = bot;
      await scheduler.start();
      logger.info("Aplikacja uruchomiona.");
    },
    async stop() {
      scheduler?.stop();
      await activeBot?.stop();
      await prisma.$disconnect();
      logger.info("Aplikacja zatrzymana.");
    }
  };
}

let activeBot: DiscordBot | undefined;
