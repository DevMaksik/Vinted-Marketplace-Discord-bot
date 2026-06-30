import {
  PermissionFlagsBits,
  type ButtonInteraction,
  type ChatInputCommandInteraction
} from "discord.js";
import type { AppConfig } from "../../../config/env.js";

export class CommandAuthorizationService {
  public constructor(private readonly config: AppConfig) {}

  public isAdmin(interaction: ChatInputCommandInteraction | ButtonInteraction): boolean {
    if (!interaction.inGuild()) return false;
    if (this.config.DISCORD_ADMIN_USER_IDS.includes(interaction.user.id)) return true;
    const roles = interaction.member?.roles;
    if (roles && "cache" in roles) {
      const hasRole = roles.cache.some((role) =>
        this.config.DISCORD_ADMIN_ROLE_IDS.includes(role.id)
      );
      if (hasRole) return true;
    }
    if (this.config.ALLOW_DISCORD_ADMINISTRATOR_PERMISSION) {
      return interaction.memberPermissions?.has(PermissionFlagsBits.Administrator) ?? false;
    }
    return false;
  }
}
