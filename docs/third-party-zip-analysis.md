# Analiza dostarczonych ZIP-ów

Data analizy: 2026-06-28.

Przeanalizowane pliki:

- `C:/Users/PC/Downloads/facebook-marketplace-scraper-main.zip`
- `C:/Users/PC/Downloads/Vinted-Discord-Bot-main.zip`

Wniosek: paczki nie mogą zostać połączone z botem jako aktywne providery produkcyjne, bo realizują scraping i automatyzację niezgodną z wcześniejszymi wymaganiami projektu. Projekt został rozszerzony tak, aby rozpoznawać te paczki jako zablokowane źródła i pokazywać administratorowi bezpieczny status diagnostyczny.

## Facebook Marketplace scraper

Pliki istotne:

- `app.py`
- `gui.py`
- `requirements.txt`

Wykryte mechanizmy:

- Playwright / Chromium,
- próba logowania do Facebooka przez formularz `email` i `pass`,
- parsowanie HTML przez BeautifulSoup,
- selektory CSS zależne od prywatnego DOM Facebooka,
- endpoint lokalny zwracający wyniki scrapingu,
- ostrzeżenie autora o ryzyku banów.

Decyzja: kod nie został skopiowany ani uruchomiony w projekcie. `FacebookMarketplaceProvider` pozostaje wyłączony/misconfigured bez zatwierdzonego oficjalnego dostępu Meta.

## Vinted Discord Bot

Pliki istotne:

- `internal/scrapers/vinted/vinted.go`
- `pkg/stealth/client.go`
- `.env`
- `README.md`

Wykryte mechanizmy:

- prywatny endpoint `https://www.vinted.fr/api/v2/catalog/items`,
- TLS fingerprinting przez `bogdanfinn/tls-client`,
- profil klienta Chrome,
- nagłówki imitujące przeglądarkę,
- opis funkcji anti-ban,
- deduplikacja pod scraping, nie oficjalne API.

Decyzja: kod nie został skopiowany ani uruchomiony w projekcie. `VintedProvider` pozostaje wyłączony/misconfigured bez oficjalnego dostępu Vinted.

## Co zostało bezpiecznie wykorzystane

- nazwy paczek i lista ryzyk zostały zapisane w kodzie diagnostycznym providerów,
- `/status` i cykl monitorowania zwracają informację, że te źródła są zablokowane,
- dokumentacja opisuje, jak zastąpić je oficjalnym API, zatwierdzonym dostawcą danych albo bezpiecznym providerem e-mail.

## Jak podłączyć prawdziwe źródło w przyszłości

1. Uzyskać pisemnie zatwierdzony dostęp do oficjalnego API lub partnerskiego kanału danych.
2. Dodać adapter implementujący `ListingProvider`.
3. Nie przechowywać zwykłych haseł, cookies ani tokenów sesji.
4. Użyć limitów providera jako nadrzędnych wobec `POLL_INTERVAL_MINUTES`.
5. Dodać testy health, rate limiting, deduplikacji i mapowania danych.
