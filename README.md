# Discord Listing Monitor Bot

Produkcyjny bot Discord do automatycznego, cyklicznego monitorowania ogłoszeń odzieżowych z aktywnych, poprawnie skonfigurowanych i dozwolonych źródeł danych. Projekt jest po polsku dla administratora, używa TypeScript, `discord.js`, SQLite, Prisma, Zod, Pino, Vitest, Docker i Docker Compose.

## Status integracji

| Provider               | Status                         |            Domyślnie aktywny | Rodzaj dostępu            | Uwagi                                                 |
| ---------------------- | ------------------------------ | ---------------------------: | ------------------------- | ----------------------------------------------------- |
| Mock                   | Dostępny                       | Tak w trybie demonstracyjnym | Dane testowe              | Nie są to prawdziwe oferty                            |
| Vinted                 | Zależny od oficjalnego dostępu |                          Nie | Do potwierdzenia          | Nie używać prywatnych endpointów                      |
| Facebook Marketplace   | Zależny od oficjalnego dostępu |                          Nie | Do potwierdzenia          | Nie zakładać publicznego wyszukiwania                 |
| Zatwierdzony feed HTTP | Dostępny                       |           Tak po podaniu URL | JSON Feed, RSS, Atom      | Główne automatyczne źródło bez uploadu plików         |
| Powiadomienia e-mail   | Opcjonalny                     |                          Nie | OAuth lub hasło aplikacji | Wymaga dedykowanej skrzynki i zatwierdzonych nadawców |
| Manual                 | Pomocniczy                     |                          Tak | Ręczne dane               | Nie jest głównym trybem pracy                         |
| File import            | Pomocniczy                     |        Tak, po podaniu pliku | Plik JSON UTF-8           | Nie jest głównym trybem pracy                         |

Szczegóły decyzji regulaminowych są w `LEGAL_AND_PLATFORM_LIMITATIONS.md`.
Analiza dostarczonych ZIP-ów jest w `docs/third-party-zip-analysis.md`.

## Funkcje

- slash commands Discord: `/status`, `/zdrowie`, `/konfiguracja`, `/marka`, `/filtr`, `/harmonogram`, `/test-powiadomienia`,
- marki w SQLite: dodawanie, lista, włączanie, wyłączanie, usuwanie nieużywanych,
- filtry w SQLite: provider, marka, cena min/max, waluta, rozmiary, słowa wymagane i wykluczone,
- deduplikacja po external ID i kanonicznym URL,
- historia cen i alert przy spadku ceny,
- bezpieczne embedy Discord bez niechcianych wzmianek,
- automatyczny scheduler uruchamiany po starcie aplikacji i VPS,
- domyślny cykl co 180 minut przez `POLL_INTERVAL_MINUTES=180`,
- komendy `/harmonogram pokaz`, `/harmonogram ustaw`, `/harmonogram uruchom-teraz`, `/harmonogram wstrzymaj`, `/harmonogram wznow`,
- zapis wyniku cyklu w SQLite: ostatni cykl, ostatni udany cykl, następny cykl, liczba ofert i błędy,
- alert administracyjny po serii błędów,
- graceful shutdown,
- Docker healthcheck,
- backup, restore i diagnostyka bez ujawniania `.env`,
- CI: lint, typecheck, testy, build,
- security workflow: `npm audit` i gitleaks.

## Wymagania

- Node.js 22 LTS,
- npm 10+,
- Docker i Docker Compose na VPS,
- konto Discord Developer Portal,
- bot zaproszony na serwer z uprawnieniami do slash commands i wysyłania embedów.

## Pierwsze uruchomienie lokalne

```bash
npm ci
cp .env.example .env
npm run db:generate
npm run db:migrate:deploy
npm run db:seed
npm run discord:register
npm run dev
```

Na Windows użyj `copy .env.example .env`, a komendy npm uruchamiaj jako `npm.cmd ...`, jeżeli PowerShell blokuje `npm.ps1`.

## Zmienne środowiskowe

Najważniejsze pola w `.env`:

- `DATABASE_URL` - domyślnie `file:./data/bot.sqlite`,
- `DISCORD_TOKEN` - token bota z Discord Developer Portal,
- `DISCORD_CLIENT_ID` - application/client ID,
- `DISCORD_GUILD_ID` - ID serwera do komend serwerowych,
- `DISCORD_NOTIFICATION_CHANNEL_ID` - kanał na powiadomienia,
- `DISCORD_ADMIN_USER_IDS` - ID administratorów po przecinku,
- `DISCORD_ADMIN_ROLE_IDS` - opcjonalne role administracyjne,
- `ENABLE_MOCK_PROVIDER=true` - demonstracyjne oferty,
- `ENABLE_VINTED_PROVIDER=false` - nie włączać bez oficjalnego dostępu,
- `ENABLE_FACEBOOK_MARKETPLACE_PROVIDER=false` - nie włączać bez oficjalnego dostępu.
- `ENABLE_EMAIL_NOTIFICATION_PROVIDER=false` - automatyczne powiadomienia e-mail dopiero po bezpiecznej konfiguracji skrzynki,
- `ENABLE_APPROVED_FEED_PROVIDER=true` - automatyczne pobieranie z zatwierdzonych feedów HTTP,
- `APPROVED_FEED_URLS` - URL-e JSON/RSS/Atom po przecinku, np. `https://twojadomena.pl/feed.json`,
- `APPROVED_FEED_REQUIRE_HTTPS=true` - w produkcji zostaw `true`,
- `POLL_INTERVAL_MINUTES=180` - automatyczny interwał od 60 do 360 minut; komenda Discord pozwala ustawić 2-4 godziny.

Nie commituj `.env`.

## Komendy

```bash
npm run dev
npm run build
npm start
npm run typecheck
npm run lint
npm run lint:fix
npm run format
npm run format:check
npm test
npm run test:watch
npm run test:coverage
npm run discord:register
npm run db:generate
npm run db:migrate:deploy
npm run db:seed
```

## Automatyczne źródła bez uploadu plików

Najprostsze produkcyjne warianty bez ręcznego importu to `email_notifications` i `approved_feed`. Bot sam odpytuje źródła co cykl schedulera, normalizuje dane, przepuszcza je przez filtry, zapisuje deduplikację w SQLite i wysyła nowe dopasowania na Discord.

### E-mail IMAP

Ten tryb sprawdza dedykowaną skrzynkę pocztową, bierze nieprzeczytane wiadomości od zatwierdzonych nadawców, wyciąga linki, tytuł, cenę, markę i rozmiar, a potem wysyła dopasowania na Discord.

Przykład dla Gmaila:

```env
ENABLE_EMAIL_NOTIFICATION_PROVIDER=true
EMAIL_IMAP_HOST=imap.gmail.com
EMAIL_IMAP_PORT=993
EMAIL_IMAP_SECURE=true
EMAIL_IMAP_USER=twoja-skrzynka@gmail.com
EMAIL_IMAP_APP_PASSWORD=haslo-aplikacji-google
EMAIL_IMAP_MAILBOX=INBOX
EMAIL_APPROVED_SENDERS=vinted.pl,facebookmail.com
EMAIL_MARK_SEEN=true
EMAIL_MAX_MESSAGES_PER_CYCLE=25
```

W Gmailu trzeba włączyć IMAP i wygenerować hasło aplikacji. Nie wpisuj zwykłego hasła do konta Google. Najczyściej użyć osobnej skrzynki tylko dla powiadomień o ofertach.

Po `npm run db:seed` istnieje filtr `Demo: Ralph Lauren e-mail`, więc mail z linkiem, ceną i tekstem `Ralph Lauren` powinien zostać przetworzony automatycznie.

### Zatwierdzony feed HTTP i publiczne strony HTML

Obsługiwane formaty:

- JSON Feed: obiekt z `items` lub `listings`, albo tablica rekordów,
- RSS,
- Atom,
- publiczne strony HTML dostępne bez logowania.

W trybie HTML bot pobiera stronę przez zwykły HTTP, szuka linków `<a href>`, wyciąga tekst linku jako tytuł, najbliższy tekst jako opis, cenę, rozmiar i obraz, a potem zapisuje ofertę po kanonicznym URL-u. Ten tryb nadaje się do publicznych katalogów/listingów, które wolno automatycznie odpytywać.

```env
ENABLE_APPROVED_FEED_PROVIDER=true
APPROVED_FEED_URLS=https://twoja-publiczna-strona.pl/oferty,https://partner.pl/feed.json
APPROVED_FEED_REQUIRE_HTTPS=true
```

Minimalny rekord JSON:

```json
{
  "id": "shop-123",
  "title": "Ralph Lauren koszula",
  "url": "https://twojadomena.pl/oferty/shop-123",
  "price": "129.99 PLN",
  "brand": "Ralph Lauren",
  "size": "M",
  "image": "https://twojadomena.pl/images/shop-123.webp"
}
```

Konfiguracja:

```env
ENABLE_APPROVED_FEED_PROVIDER=true
APPROVED_FEED_URLS=https://twojadomena.pl/feed.json,https://partner.pl/rss.xml
APPROVED_FEED_REQUIRE_HTTPS=true
```

Po `npm run db:seed` istnieje przykładowy filtr `Demo: Ralph Lauren zatwierdzony feed`, więc jeśli feed zawiera ofertę Ralph Lauren, bot wyśle ją automatycznie bez żadnego uploadu plików.

## Wdrożenie na Ubuntu 24.04 VPS

1. Zainstaluj Docker:

```bash
sudo apt update
sudo apt install -y ca-certificates curl git sqlite3
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker NAZWA_UZYTKOWNIKA
```

2. Sklonuj repozytorium:

```bash
git clone ADRES_REPOZYTORIUM bot-discord
cd bot-discord
cp .env.example .env
nano .env
```

3. Uzupełnij placeholdery: `DISCORD_TOKEN`, `DISCORD_CLIENT_ID`, `DISCORD_GUILD_ID`, `DISCORD_NOTIFICATION_CHANNEL_ID`, `DISCORD_ADMIN_USER_IDS`.

4. Uruchom migracje i aplikację:

```bash
docker compose build
docker compose run --rm bot npx prisma migrate deploy
docker compose up -d
docker compose logs -f bot
```

Po starcie kontenera scheduler automatycznie planuje kolejny cykl. Nie trzeba uruchamiać komendy Discord, aby monitoring działał. Komenda `/harmonogram uruchom-teraz` służy tylko do jednorazowego testu lub pilnego cyklu administracyjnego.

5. Zarejestruj komendy lokalnie albo na VPS:

```bash
docker compose run --rm bot node dist/scripts/register-commands.js
```

W obecnej konfiguracji skrypt `discord:register` jest wygodniejszy lokalnie przed buildem. Na VPS można też uruchomić `npm ci && npm run discord:register`, jeżeli Node jest zainstalowany poza Dockerem.

## Backup i restore

Backup:

```bash
scripts/backup.sh
```

Restore:

```bash
docker compose down
scripts/restore.sh backups/NAZWA_BACKUPU.sqlite.gz
docker compose up -d
```

Przed migracją produkcyjną wykonaj backup. Rollback schematu SQLite/Prisma wymaga odtworzenia backupu albo przygotowanej migracji naprawczej.

## Koszty

| Element               |                                                Koszt |
| --------------------- | ---------------------------------------------------: |
| OVHcloud VPS-1        | około 20-25 zł brutto/mies., sprawdź aktualny cennik |
| Baza SQLite           |                                                 0 zł |
| Docker                |                                                 0 zł |
| Discord bot           |                                                 0 zł |
| GitHub podstawowy     |                                                 0 zł |
| Backup lokalny na VPS |                           0 zł poza przestrzenią VPS |
| Opcjonalne API        |            zależnie od dostawcy, domyślnie wyłączone |

Podstawowa wersja mieści się poniżej 50 zł miesięcznie przy założeniu niedrogiego VPS.

## Checklist przed uruchomieniem

- `.env` istnieje,
- token Discord ustawiony,
- client ID ustawione,
- guild ID ustawione,
- admin ID lub role ustawione,
- katalogi `data` i `backups` istnieją,
- migracje wykonane,
- komendy zarejestrowane,
- bot zaproszony na serwer,
- kanał pozwala na wysyłanie embedów,
- Mock provider działa,
- `/harmonogram pokaz` wyświetla następny cykl,
- Vinted i Facebook są wyłączone bez oficjalnego dostępu.

## Troubleshooting

### Bot jest offline

Objaw: bot nie pojawia się jako online. Przyczyna: brak tokenu, błędny token albo restart kontenera. Diagnostyka: `docker compose logs --tail=100 bot`. Rozwiązanie: popraw `DISCORD_TOKEN`, przebuduj i uruchom `docker compose up -d`.

### Slash commands się nie pojawiają

Objaw: brak komend na serwerze. Przyczyna: błędny `DISCORD_CLIENT_ID` lub `DISCORD_GUILD_ID`. Diagnostyka: `npm run discord:register`. Rozwiązanie: popraw ID i zarejestruj komendy ponownie.

### Bot nie wysyła embedów

Objaw: komendy działają, ale brak powiadomień. Przyczyna: brak `Embed Links` lub zły kanał. Diagnostyka: `/test-powiadomienia` i logi. Rozwiązanie: nadaj uprawnienia kanału i popraw `DISCORD_NOTIFICATION_CHANNEL_ID`.

### Baza tylko do odczytu

Objaw: błędy SQLite readonly. Przyczyna: uprawnienia volume. Diagnostyka: `ls -la data`. Rozwiązanie: ustaw właściciela katalogu danych dla użytkownika uruchamiającego kontener.

### Provider jest disabled lub misconfigured

Objaw: `/status` pokazuje disabled/misconfigured. Przyczyna: provider celowo wyłączony lub brak oficjalnego dostępu. Diagnostyka: `/status` oraz `/harmonogram pokaz`. Rozwiązanie: użyj aktywnego automatycznego źródła, bezpiecznie skonfigurowanego providera e-mail albo podłącz zatwierdzony adapter.

### Automatyczny cykl się nie uruchamia

Objaw: brak nowych powiadomień mimo aktywnych filtrów. Przyczyna: scheduler wstrzymany, brak aktywnych filtrów albo provider disabled/misconfigured. Diagnostyka: `/harmonogram pokaz` i `docker compose logs --tail=100 bot`. Rozwiązanie: użyj `/harmonogram wznow`, sprawdź filtry przez `/filtr lista`, sprawdź status providerów przez `/status`.

### Identyczne oferty się powtarzają

Objaw: powiadomienie przy każdym cyklu. Przyczyna: zmienny `externalId` lub URL bez kanonizacji w adapterze. Diagnostyka: sprawdź `StoredListing` w SQLite. Rozwiązanie: adapter musi zwracać stabilny `externalId` i poprawny URL.

### Brak miejsca na dysku

Objaw: kontener restartuje się lub backup nie działa. Diagnostyka: `df -h`. Rozwiązanie: usuń stare backupy, zwiększ dysk albo skróć retencję `LISTING_RETENTION_DAYS`.

### Debug logi

Ustaw `LOG_LEVEL=debug`. Nie wklejaj publicznie `.env`; logi redagują typowe pola sekretów, ale `.env` nadal jest tajny.

## Ograniczenia

- Vinted i Facebook Marketplace nie są aktywnymi źródłami bez oficjalnego dostępu.
- Dostarczone ZIP-y `facebook-marketplace-scraper-main.zip` i `Vinted-Discord-Bot-main.zip` zostały przeanalizowane, ale nie zostały podłączone jako aktywne providery, bo używają browser automation, prywatnych endpointów lub fingerprintingu.
- Głównym mechanizmem działania jest automatyczny scheduler; Manual/File są funkcjami pomocniczymi.
- Provider e-mail jest przygotowany jako automatyczna alternatywa, ale nie pobiera wiadomości bez bezpiecznej konfiguracji OAuth lub hasła aplikacji, dedykowanej etykiety/folderu i zatwierdzonych nadawców.
- Testy nie wysyłają prawdziwych wiadomości Discord.
- Plikowy import obsługuje JSON; CSV można dodać jako kolejny adapter bez zmiany domeny.
