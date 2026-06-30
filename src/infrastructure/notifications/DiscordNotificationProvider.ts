import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  DiscordAPIError,
  EmbedBuilder,
  type Client,
  type TextChannel
} from "discord.js";
import type {
  AdminAlertInput,
  ListingNotificationInput,
  NotificationProvider,
  TestNotificationInput
} from "../../domain/types/notifications.js";
import { truncate } from "../../shared/utils/text.js";
import { isSafeHttpUrl } from "../../shared/utils/url.js";

export class DiscordNotificationProvider implements NotificationProvider {
  public constructor(
    private readonly client: Client,
    private readonly defaultChannelId?: string,
    private readonly dealChannelId?: string
  ) {}

  public async sendListingNotification(input: ListingNotificationInput): Promise<void> {
    const targetChannelId =
      input.cheapDeal && this.dealChannelId ? this.dealChannelId : this.defaultChannelId;
    const channel = await this.getChannel(targetChannelId);
    if (!channel) return;
    const price =
      input.listing.priceCents === null
        ? "Brak ceny"
        : `${(input.listing.priceCents / 100).toFixed(2)} ${input.listing.currency ?? ""}`.trim();
    const embed = new EmbedBuilder()
      .setTitle(truncate(input.listing.title, 250))
      .setURL(input.listing.canonicalUrl)
      .setDescription(truncate(input.listing.description ?? "Nowa oferta pasujaca do filtra.", 900))
      .addFields(
        { name: "Filtr", value: truncate(input.filter.name, 100), inline: true },
        { name: "Cena", value: price, inline: true },
        { name: "Provider", value: input.listing.providerKey, inline: true }
      )
      .setColor(input.priceDropped ? 0x1f9d55 : 0x2563eb)
      .setTimestamp(new Date());

    if (input.listing.brandName)
      embed.addFields({ name: "Marka", value: input.listing.brandName, inline: true });
    if (input.listing.sizeLabel)
      embed.addFields({ name: "Rozmiar", value: input.listing.sizeLabel, inline: true });
    if (input.cheapDeal) {
      embed
        .addFields({
          name: "Okazja cenowa",
          value: `Cena jest ok. ${Math.round(input.cheapDeal.ratio * 100)}% mediany (${(input.cheapDeal.medianPriceCents / 100).toFixed(2)} ${input.listing.currency ?? ""}).`,
          inline: false
        })
        .setColor(0x16a34a);
    }
    if (isSafeHttpUrl(input.listing.imageUrl)) embed.setImage(input.listing.imageUrl);

    const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setLabel("Otworz oferte")
        .setStyle(ButtonStyle.Link)
        .setURL(input.listing.canonicalUrl),
      new ButtonBuilder()
        .setCustomId("scheduler:pause")
        .setLabel("Wstrzymaj harmonogram")
        .setStyle(ButtonStyle.Danger)
    );
    try {
      await channel.send({ embeds: [embed], components: [row], allowedMentions: { parse: [] } });
    } catch (error) {
      throw new Error(`Nie udalo sie wyslac powiadomienia Discord: ${formatDiscordError(error)}`);
    }
  }

  public async sendAdminAlert(input: AdminAlertInput): Promise<void> {
    const channel = await this.getChannel(this.defaultChannelId);
    if (!channel) return;
    const color =
      input.severity === "error" ? 0xdc2626 : input.severity === "warning" ? 0xd97706 : 0x2563eb;
    const embed = new EmbedBuilder()
      .setTitle(truncate(input.title, 250))
      .setDescription(truncate(input.message, 1500))
      .setColor(color)
      .setTimestamp(new Date());
    try {
      await channel.send({ embeds: [embed], allowedMentions: { parse: [] } });
    } catch (error) {
      throw new Error(`Nie udalo sie wyslac alertu Discord: ${formatDiscordError(error)}`);
    }
  }

  public async sendTestNotification(input: TestNotificationInput): Promise<void> {
    const channel = await this.getChannel(input.channelId ?? this.defaultChannelId);
    if (!channel) return;
    try {
      await channel.send({
        content: truncate(input.message, 1800),
        allowedMentions: { parse: [] }
      });
    } catch (error) {
      throw new Error(`Nie udalo sie wyslac testu Discord: ${formatDiscordError(error)}`);
    }
  }

  private async getChannel(channelId?: string): Promise<TextChannel | null> {
    if (!channelId) return null;
    let channel;
    try {
      channel = await this.client.channels.fetch(channelId);
    } catch (error) {
      throw new Error(
        `Bot nie ma dostepu do kanalu ${channelId}. Sprawdz DISCORD_NOTIFICATION_CHANNEL_ID i uprawnienia kanalu. Szczegoly: ${formatDiscordError(error)}`
      );
    }
    if (!channel || !("send" in channel)) return null;
    if (channel.type === ChannelType.DM) return null;
    return channel as TextChannel;
  }
}

function formatDiscordError(error: unknown): string {
  if (error instanceof DiscordAPIError) {
    return `Discord API ${error.status}/${error.code}: ${error.message}`;
  }
  if (error instanceof Error) {
    return error.message;
  }
  return "Nieznany blad Discord.";
}
