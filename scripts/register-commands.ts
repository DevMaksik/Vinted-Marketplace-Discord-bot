import "dotenv/config";
import { REST, Routes } from "discord.js";
import { z } from "zod";
import { commandDefinitions } from "../src/infrastructure/discord/commands/commandDefinitions.js";

const schema = z.object({
  DISCORD_TOKEN: z.string().min(20),
  DISCORD_CLIENT_ID: z.string().regex(/^\d{10,25}$/),
  DISCORD_GUILD_ID: z.string().regex(/^\d{10,25}$/)
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error(
    "Nieprawidlowa konfiguracja rejestracji komend:",
    parsed.error.flatten().fieldErrors
  );
  process.exit(1);
}

const rest = new REST({ version: "10" }).setToken(parsed.data.DISCORD_TOKEN);

try {
  await rest.put(
    Routes.applicationGuildCommands(parsed.data.DISCORD_CLIENT_ID, parsed.data.DISCORD_GUILD_ID),
    {
      body: commandDefinitions
    }
  );
  console.log("Zarejestrowano slash commands dla wskazanego serwera.");
} catch (error) {
  console.error("Nie udalo sie zarejestrowac komend Discord.");
  console.error(error instanceof Error ? error.message : "Nieznany blad");
  process.exit(1);
}
