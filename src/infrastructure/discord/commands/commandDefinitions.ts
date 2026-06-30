import { SlashCommandBuilder } from "discord.js";

export const commandDefinitions = [
  new SlashCommandBuilder().setName("status").setDescription("Pokazuje status providerow i bota."),
  new SlashCommandBuilder().setName("zdrowie").setDescription("Pokazuje diagnostyke aplikacji."),
  new SlashCommandBuilder()
    .setName("konfiguracja")
    .setDescription("Pokazuje bezpieczne ustawienia bez sekretow."),
  new SlashCommandBuilder()
    .setName("test-powiadomienia")
    .setDescription("Wysyla testowa wiadomosc na kanal powiadomien."),
  new SlashCommandBuilder()
    .setName("harmonogram")
    .setDescription("Zarzadzanie automatycznym monitorowaniem.")
    .addSubcommand((sub) => sub.setName("pokaz").setDescription("Pokazuje aktualny harmonogram."))
    .addSubcommand((sub) =>
      sub
        .setName("ustaw")
        .setDescription("Ustawia interwal automatycznego monitorowania.")
        .addIntegerOption((option) =>
          option
            .setName("godziny")
            .setDescription("Interwal w godzinach, od 2 do 4.")
            .setRequired(true)
            .setMinValue(2)
            .setMaxValue(4)
        )
    )
    .addSubcommand((sub) =>
      sub.setName("uruchom-teraz").setDescription("Uruchamia pojedynczy cykl monitorowania.")
    )
    .addSubcommand((sub) =>
      sub.setName("wstrzymaj").setDescription("Wstrzymuje automatyczne cykle.")
    )
    .addSubcommand((sub) => sub.setName("wznow").setDescription("Wznawia automatyczne cykle.")),
  new SlashCommandBuilder()
    .setName("marka")
    .setDescription("Zarzadzanie markami.")
    .addSubcommand((sub) =>
      sub
        .setName("dodaj")
        .setDescription("Dodaje marke.")
        .addStringOption((option) =>
          option.setName("nazwa").setDescription("Nazwa marki").setRequired(true)
        )
        .addStringOption((option) =>
          option
            .setName("aliasy")
            .setDescription("Alias po przecinku, opcjonalnie")
            .setRequired(false)
        )
    )
    .addSubcommand((sub) => sub.setName("lista").setDescription("Pokazuje liste marek."))
    .addSubcommand((sub) =>
      sub
        .setName("wlacz")
        .setDescription("Wlacza marke.")
        .addStringOption((option) =>
          option.setName("id").setDescription("ID marki").setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName("wylacz")
        .setDescription("Wylacza marke.")
        .addStringOption((option) =>
          option.setName("id").setDescription("ID marki").setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName("usun")
        .setDescription("Usuwa nieuzywana marke.")
        .addStringOption((option) =>
          option.setName("id").setDescription("ID marki").setRequired(true)
        )
    ),
  new SlashCommandBuilder()
    .setName("filtr")
    .setDescription("Zarzadzanie filtrami.")
    .addSubcommand((sub) => sub.setName("lista").setDescription("Pokazuje filtry."))
    .addSubcommand((sub) =>
      sub
        .setName("dodaj")
        .setDescription("Dodaje filtr.")
        .addStringOption((option) =>
          option.setName("nazwa").setDescription("Nazwa filtra").setRequired(true)
        )
        .addStringOption((option) =>
          option
            .setName("provider")
            .setDescription("Zrodlo")
            .setRequired(true)
            .addChoices(
              { name: "Mock", value: "mock" },
              { name: "Manual", value: "manual" },
              { name: "File import", value: "file_import" },
              { name: "Zatwierdzony feed", value: "approved_feed" },
              { name: "Powiadomienia e-mail", value: "email_notifications" },
              { name: "Vinted", value: "vinted" },
              { name: "Facebook Marketplace", value: "facebook_marketplace" }
            )
        )
        .addStringOption((option) =>
          option.setName("brand_id").setDescription("ID marki").setRequired(false)
        )
        .addIntegerOption((option) =>
          option.setName("cena_min").setDescription("Cena min w groszach").setRequired(false)
        )
        .addIntegerOption((option) =>
          option.setName("cena_max").setDescription("Cena max w groszach").setRequired(false)
        )
        .addStringOption((option) =>
          option.setName("rozmiary").setDescription("Rozmiary po przecinku").setRequired(false)
        )
        .addStringOption((option) =>
          option
            .setName("wymagane")
            .setDescription("Slowa wymagane po przecinku")
            .setRequired(false)
        )
        .addStringOption((option) =>
          option
            .setName("wykluczone")
            .setDescription("Slowa wykluczone po przecinku")
            .setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName("wlacz")
        .setDescription("Wlacza filtr.")
        .addStringOption((option) =>
          option.setName("id").setDescription("ID filtra").setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName("wylacz")
        .setDescription("Wylacza filtr.")
        .addStringOption((option) =>
          option.setName("id").setDescription("ID filtra").setRequired(true)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName("usun")
        .setDescription("Usuwa filtr.")
        .addStringOption((option) =>
          option.setName("id").setDescription("ID filtra").setRequired(true)
        )
    )
].map((command) => command.toJSON());
