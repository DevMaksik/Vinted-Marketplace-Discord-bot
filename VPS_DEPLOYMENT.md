# Wdrozenie na VPS Ubuntu 24.04

Instrukcja zaklada, ze masz dostep SSH do VPS i chcesz uruchomic bota w Docker Compose.

## 1. Pierwsze logowanie

Na Windows PowerShell:

```powershell
ssh root@ADRES_IP_VPS
```

Na VPS:

```bash
apt update && apt upgrade -y
apt install -y ca-certificates curl git ufw fail2ban unattended-upgrades sqlite3
```

## 2. Docker

```bash
curl -fsSL https://get.docker.com | sh
systemctl enable docker
systemctl start docker
docker --version
docker compose version
```

## 3. Katalog aplikacji

```bash
mkdir -p /opt/devmaks
cd /opt/devmaks
```

Najprosciej wrzucic projekt przez Git:

```bash
git clone ADRES_TWOJEGO_REPO bot-discord
cd bot-discord
```

Jesli nie masz repo Git, spakuj lokalny folder bez `node_modules`, `.env`, `dist`, `data` i wyslij ZIP na VPS:

```powershell
scp .\bot-discord.zip root@ADRES_IP_VPS:/opt/devmaks/
```

Na VPS:

```bash
cd /opt/devmaks
unzip bot-discord.zip -d bot-discord
cd bot-discord
```

## 4. Konfiguracja `.env`

```bash
cp .env.example .env
nano .env
```

Ustaw minimum:

```env
NODE_ENV=production
DATABASE_URL=file:/app/data/bot.sqlite

DISCORD_TOKEN=UZUPELNIJ_NOWY_TOKEN
DISCORD_CLIENT_ID=1520852195829092362
DISCORD_GUILD_ID=1520853920908448004
DISCORD_NOTIFICATION_CHANNEL_ID=1520853924863545431
DISCORD_DEAL_CHANNEL_ID=1521506066280480850
DISCORD_ADMIN_USER_IDS=1063584550946619392

ENABLE_MOCK_PROVIDER=false
ENABLE_VINTED_PROVIDER=true
VINTED_BASE_URL=https://www.vinted.pl
VINTED_CATALOG_PATH=/api/v2/catalog/items
VINTED_LOCALE=pl
VINTED_CURRENCY=PLN
VINTED_RESULTS_PER_PAGE=20
VINTED_MAX_PAGES=1

ENABLE_FACEBOOK_MARKETPLACE_PROVIDER=true
FACEBOOK_MARKETPLACE_API_BASE_URL=http://facebook-marketplace-api:8000
FACEBOOK_MARKETPLACE_DEFAULT_CITY=Warsaw
FACEBOOK_MARKETPLACE_DEFAULT_QUERY=ralph lauren
FACEBOOK_MARKETPLACE_DEFAULT_MAX_PRICE=1000

ENABLE_APPROVED_FEED_PROVIDER=false
ENABLE_EMAIL_NOTIFICATION_PROVIDER=false

NOTIFICATION_MAX_PER_CYCLE=10
CHEAP_DEAL_ALERTS_ENABLED=true
CHEAP_DEAL_MEDIAN_RATIO=0.65
```

Wazne: token Discord, ktory byl wklejony w rozmowie, nalezy obrocic w Discord Developer Portal i wpisac nowy. Stary token traktuj jako ujawniony.

## 5. Start z Facebook Marketplace API

```bash
mkdir -p data backups data/facebook-session
docker compose --profile facebook build
docker compose --profile facebook run --rm bot npx prisma migrate deploy
docker compose --profile facebook run --rm bot node dist/prisma/seed.js
docker compose --profile facebook up -d
```

Sprawdzenie:

```bash
docker compose --profile facebook ps
docker compose --profile facebook logs -f bot
docker compose --profile facebook logs -f facebook-marketplace-api
```

## 6. Rejestracja komend Discord

```bash
docker compose --profile facebook run --rm bot node dist/scripts/register-commands.js
```

Potem na Discordzie:

```text
/status
/harmonogram pokaz
/test-powiadomienia
/harmonogram uruchom-teraz
```

## 7. Facebook Marketplace - sesja

Serwis Facebook Marketplace dziala przez Playwright. Publiczne strony czasem dzialaja bez sesji, ale Facebook moze wymagac zalogowanego storage state.

Docelowy plik sesji:

```text
data/facebook-session/storage-state.json
```

Najbezpieczniej utworzyc go lokalnie na zaufanej maszynie przez Playwright i wgrac na VPS do tej sciezki. Nie commituj tego pliku do repo.

Po wgraniu sesji:

```bash
docker compose --profile facebook restart facebook-marketplace-api bot
```

## 8. Kanaly Discord

Normalne oferty:

```env
DISCORD_NOTIFICATION_CHANNEL_ID=1520853924863545431
```

Super okazje:

```env
DISCORD_DEAL_CHANNEL_ID=1521506066280480850
```

Na kanale okazji bot wysyla tylko oferty oznaczone jako tanie wzgledem mediany podobnych ofert.

## 9. Domyslne marki

Seed dodaje i wlacza filtry Vinted dla:

- Ralph Lauren
- Armani
- Tommy Hilfiger
- Hugo Boss

Inne marki mozesz dodawac i usuwac z Discorda:

```text
/marka dodaj
/marka lista
/filtr dodaj
/filtr lista
/filtr wylacz
```

## 10. Backup

```bash
scripts/backup.sh
ls -lh backups
```

Restore:

```bash
docker compose --profile facebook down
scripts/restore.sh backups/NAZWA_BACKUPU.sqlite.gz
docker compose --profile facebook up -d
```

## 11. Aktualizacja

```bash
cd /opt/devmaks/bot-discord
git pull
docker compose --profile facebook build
docker compose --profile facebook run --rm bot npx prisma migrate deploy
docker compose --profile facebook run --rm bot node dist/prisma/seed.js
docker compose --profile facebook up -d
```

## 12. Szybka diagnostyka

```bash
docker compose --profile facebook logs --tail=100 bot
docker compose --profile facebook logs --tail=100 facebook-marketplace-api
docker compose --profile facebook exec bot node dist/scripts/healthcheck.js
```
