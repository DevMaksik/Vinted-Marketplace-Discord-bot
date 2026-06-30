import {
  Client,
  Events,
  GatewayIntentBits,
  type ButtonInteraction,
  type ChatInputCommandInteraction
} from "discord.js";
import type { Logger } from "pino";
import type { ProviderKey } from "@prisma/client";
import type { AppConfig } from "../../config/env.js";
import type { BrandRepository } from "../../domain/repositories/BrandRepository.js";
import type { FilterRepository } from "../../domain/repositories/FilterRepository.js";
import type { NotificationProvider } from "../../domain/types/notifications.js";
import type { ProviderRegistry } from "../../application/services/ProviderRegistry.js";
import type { Scheduler } from "../scheduler/Scheduler.js";
import { normalizeName } from "../../shared/utils/text.js";
import { parseStringArrayJson } from "../../shared/utils/json.js";
import { CommandAuthorizationService } from "./permissions/CommandAuthorizationService.js";

export class DiscordBot {
  public readonly client = new Client({ intents: [GatewayIntentBits.Guilds] });
  private readonly auth: CommandAuthorizationService;

  public constructor(
    private readonly config: AppConfig,
    private readonly logger: Logger,
    private readonly brands: BrandRepository,
    private readonly filters: FilterRepository,
    private readonly providers: ProviderRegistry,
    private notifications: NotificationProvider,
    private scheduler?: Scheduler
  ) {
    this.auth = new CommandAuthorizationService(config);
  }

  public setNotificationProvider(provider: NotificationProvider): void {
    this.notifications = provider;
  }

  public setScheduler(scheduler: Scheduler): void {
    this.scheduler = scheduler;
  }

  public async start(): Promise<void> {
    if (!this.config.DISCORD_TOKEN) {
      this.logger.warn("DISCORD_TOKEN nie jest ustawiony. Bot Discord nie zostanie uruchomiony.");
      return;
    }
    this.client.once(Events.ClientReady, (client) => {
      this.logger.info({ user: client.user.tag }, "Bot Discord zalogowany.");
    });
    this.client.on(Events.InteractionCreate, (interaction) => {
      if (interaction.isChatInputCommand()) {
        void this.handleCommand(interaction);
        return;
      }
      if (interaction.isButton()) {
        void this.handleButton(interaction);
      }
    });
    await this.client.login(this.config.DISCORD_TOKEN);
  }

  public async stop(): Promise<void> {
    await this.client.destroy();
  }

  private async handleButton(interaction: ButtonInteraction): Promise<void> {
    try {
      if (interaction.customId !== "scheduler:pause") return;
      if (!this.auth.isAdmin(interaction)) {
        await interaction.reply({ content: "Nie masz uprawnien do tej akcji.", ephemeral: true });
        return;
      }
      if (!this.scheduler) {
        await interaction.reply({ content: "Scheduler nie jest jeszcze gotowy.", ephemeral: true });
        return;
      }
      await this.scheduler.pause();
      await interaction.reply({
        content: "Automatyczny harmonogram zostal wstrzymany.",
        ephemeral: true
      });
    } catch (error) {
      this.logger.error({ error }, "Blad obslugi przycisku Discord.");
      const content = "Nie udalo sie wykonac akcji. Szczegoly sa w logach.";
      if (interaction.replied || interaction.deferred)
        await interaction.followUp({ content, ephemeral: true });
      else await interaction.reply({ content, ephemeral: true });
    }
  }

  private async handleCommand(interaction: ChatInputCommandInteraction): Promise<void> {
    try {
      if (!this.auth.isAdmin(interaction)) {
        await interaction.reply({ content: "Nie masz uprawnien do tej komendy.", ephemeral: true });
        return;
      }
      switch (interaction.commandName) {
        case "status":
          await this.handleStatus(interaction);
          return;
        case "zdrowie":
          await interaction.reply({
            content: "Aplikacja odpowiada. Szczegoly providerow sa w /status.",
            ephemeral: true
          });
          return;
        case "konfiguracja":
          await this.handleConfig(interaction);
          return;
        case "test-powiadomienia":
          await this.notifications.sendTestNotification({
            message: "Test powiadomienia DevMaks Listing Bot."
          });
          await interaction.reply({ content: "Wyslano testowe powiadomienie.", ephemeral: true });
          return;
        case "harmonogram":
          await this.handleSchedule(interaction);
          return;
        case "marka":
          await this.handleBrand(interaction);
          return;
        case "filtr":
          await this.handleFilter(interaction);
          return;
        default:
          await interaction.reply({ content: "Nieznana komenda.", ephemeral: true });
      }
    } catch (error) {
      this.logger.error({ error }, "Blad obslugi komendy Discord.");
      const content = "Wystapil blad. Szczegoly zapisano w logach bez ujawniania sekretow.";
      if (interaction.replied || interaction.deferred)
        await interaction.followUp({ content, ephemeral: true });
      else await interaction.reply({ content, ephemeral: true });
    }
  }

  private async handleStatus(interaction: ChatInputCommandInteraction): Promise<void> {
    const rows = await Promise.all(
      this.providers.list().map(async (provider) => {
        const health = await provider.getHealth();
        return `${provider.displayName}: ${health.status} - ${health.message}`;
      })
    );
    await interaction.reply({ content: rows.join("\n").slice(0, 1900), ephemeral: true });
  }

  private async handleConfig(interaction: ChatInputCommandInteraction): Promise<void> {
    await interaction.reply({
      content: [
        `Mock: ${this.config.ENABLE_MOCK_PROVIDER}`,
        `Vinted: ${this.config.ENABLE_VINTED_PROVIDER}`,
        `Facebook Marketplace: ${this.config.ENABLE_FACEBOOK_MARKETPLACE_PROVIDER}`,
        `E-mail: ${this.config.ENABLE_EMAIL_NOTIFICATION_PROVIDER}`,
        `Interwal domyslny: ${this.config.POLL_INTERVAL_MINUTES} min`,
        `Retencja: ${this.config.LISTING_RETENTION_DAYS} dni`
      ].join("\n"),
      ephemeral: true
    });
  }

  private async handleSchedule(interaction: ChatInputCommandInteraction): Promise<void> {
    if (!this.scheduler) {
      await interaction.reply({
        content: "Scheduler nie jest jeszcze gotowy.",
        ephemeral: true
      });
      return;
    }
    const sub = interaction.options.getSubcommand();
    if (sub === "pokaz") {
      const snapshot = await this.scheduler.getSnapshot();
      const providerRows = await Promise.all(
        this.providers.list().map(async (provider) => {
          const health = await provider.getHealth();
          return `${provider.displayName}: ${health.status}`;
        })
      );
      await interaction.reply({
        content: [
          `Interwal: ${snapshot.intervalMinutes} min`,
          `Status: ${snapshot.paused ? "wstrzymany" : snapshot.running ? "cykl trwa" : "aktywny"}`,
          `Ostatni cykl: ${formatDate(snapshot.lastCycleAt)}`,
          `Ostatni udany cykl: ${formatDate(snapshot.lastSuccessfulCycleAt)}`,
          `Nastepny cykl: ${formatDate(snapshot.nextCycleAt)}`,
          `Providery w ostatnim cyklu: ${snapshot.lastProvidersChecked}`,
          `Oferty w ostatnim cyklu: ${snapshot.lastListingsFetched}`,
          `Powiadomienia w ostatnim cyklu: ${snapshot.lastNotificationsSent}`,
          `Bledy z rzedu: ${snapshot.consecutiveFailures}`,
          "",
          "Providery:",
          ...providerRows
        ]
          .join("\n")
          .slice(0, 1900),
        ephemeral: true
      });
      return;
    }
    if (sub === "ustaw") {
      const hours = interaction.options.getInteger("godziny", true);
      const snapshot = await this.scheduler.setIntervalHours(hours);
      await interaction.reply({
        content: `Ustawiono automatyczny cykl co ${snapshot.intervalMinutes} min.`,
        ephemeral: true
      });
      return;
    }
    if (sub === "uruchom-teraz") {
      await interaction.deferReply({ ephemeral: true });
      const result = await this.scheduler.runNow();
      await interaction.editReply(
        [
          "Cykl monitorowania zakonczony.",
          `Providery: ${result.providersChecked}`,
          `Pobrane oferty: ${result.listingsFetched}`,
          `Powiadomienia: ${result.notificationsSent}`,
          result.warnings.length > 0
            ? `Ostrzezenia: ${result.warnings.slice(0, 5).join(" | ")}`
            : "Ostrzezenia: brak"
        ].join("\n")
      );
      return;
    }
    if (sub === "wstrzymaj") {
      await this.scheduler.pause();
      await interaction.reply({
        content: "Automatyczne cykle zostaly wstrzymane.",
        ephemeral: true
      });
      return;
    }
    if (sub === "wznow") {
      await this.scheduler.resume();
      await interaction.reply({
        content: "Automatyczne cykle zostaly wznowione.",
        ephemeral: true
      });
    }
  }

  private async handleBrand(interaction: ChatInputCommandInteraction): Promise<void> {
    const sub = interaction.options.getSubcommand();
    if (sub === "dodaj") {
      const name = interaction.options.getString("nazwa", true);
      const aliases = csv(interaction.options.getString("aliasy"));
      const existing = await this.brands.findByNormalizedName(normalizeName(name));
      if (existing) {
        await interaction.reply({ content: `Marka juz istnieje: ${existing.id}`, ephemeral: true });
        return;
      }
      const brand = await this.brands.create({ name, aliases });
      await interaction.reply({
        content: `Dodano marke ${brand.name} (${brand.id}).`,
        ephemeral: true
      });
      return;
    }
    if (sub === "lista") {
      const brands = await this.brands.list();
      const lines = await Promise.all(
        brands.map(async (brand) => {
          const count = await this.brands.countFiltersUsingBrand(brand.id);
          return `${brand.enabled ? "ON" : "OFF"} ${brand.name} (${brand.id}) - filtrow: ${count}`;
        })
      );
      await interaction.reply({
        content: lines.join("\n").slice(0, 1900) || "Brak marek.",
        ephemeral: true
      });
      return;
    }
    const id = interaction.options.getString("id", true);
    if (sub === "wlacz" || sub === "wylacz") {
      const brand = await this.brands.setEnabled(id, sub === "wlacz");
      await interaction.reply({
        content: `Zmieniono status marki ${brand.name}.`,
        ephemeral: true
      });
      return;
    }
    if (sub === "usun") {
      const count = await this.brands.countFiltersUsingBrand(id);
      if (count > 0) {
        await interaction.reply({
          content: "Nie mozna usunac marki uzywanej przez filtry.",
          ephemeral: true
        });
        return;
      }
      await this.brands.delete(id);
      await interaction.reply({ content: "Usunieto marke.", ephemeral: true });
    }
  }

  private async handleFilter(interaction: ChatInputCommandInteraction): Promise<void> {
    const sub = interaction.options.getSubcommand();
    if (sub === "lista") {
      const filters = await this.filters.list();
      const lines = filters.map(
        (filter) =>
          `${filter.enabled ? "ON" : "OFF"} ${filter.name} (${filter.id}) provider=${filter.providerKey} rozmiary=${parseStringArrayJson(filter.sizesJson).join(",") || "-"}`
      );
      await interaction.reply({
        content: lines.join("\n").slice(0, 1900) || "Brak filtrow.",
        ephemeral: true
      });
      return;
    }
    if (sub === "dodaj") {
      const providerKey = interaction.options.getString("provider", true) as ProviderKey;
      const provider = this.providers.get(providerKey);
      const health = provider ? await provider.getHealth() : null;
      const enabled = health?.status === "healthy" || health?.status === "degraded";
      const input = {
        name: interaction.options.getString("nazwa", true),
        providerKey,
        enabled,
        currency: "PLN",
        sizes: csv(interaction.options.getString("rozmiary")),
        requiredKeywords: csv(interaction.options.getString("wymagane")),
        excludedKeywords: csv(interaction.options.getString("wykluczone"))
      };
      const brandId = interaction.options.getString("brand_id");
      const minPriceCents = interaction.options.getInteger("cena_min");
      const maxPriceCents = interaction.options.getInteger("cena_max");
      const filter = await this.filters.create({
        ...input,
        ...(brandId ? { brandId } : {}),
        ...(minPriceCents !== null ? { minPriceCents } : {}),
        ...(maxPriceCents !== null ? { maxPriceCents } : {})
      });
      const suffix = enabled
        ? "Filtr jest aktywny."
        : `Filtr zapisano jako wylaczony. Powod: ${health?.message ?? "provider nieznany"}`;
      await interaction.reply({
        content: `Dodano filtr ${filter.name} (${filter.id}). ${suffix}`,
        ephemeral: true
      });
      return;
    }
    const id = interaction.options.getString("id", true);
    if (sub === "wlacz" || sub === "wylacz") {
      const filter = await this.filters.setEnabled(id, sub === "wlacz");
      await interaction.reply({
        content: `Zmieniono status filtra ${filter.name}.`,
        ephemeral: true
      });
      return;
    }
    if (sub === "usun") {
      await this.filters.delete(id);
      await interaction.reply({ content: "Usunieto filtr.", ephemeral: true });
    }
  }
}

function csv(value: string | null): string[] {
  return value
    ? value
        .split(",")
        .map((item) => item.trim())
        .filter(Boolean)
    : [];
}

function formatDate(value: Date | null): string {
  return value ? value.toISOString() : "brak";
}
