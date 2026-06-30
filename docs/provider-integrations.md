# Integracje providerow

Ten dokument opisuje aktualny sposob podlaczenia providerow Vinted i Facebook Marketplace w glownej aplikacji Node.js.

## VintedProvider

`VintedProvider` jest adapterem HTTP. Po wlaczeniu przez `ENABLE_VINTED_PROVIDER=true` pobiera najnowsze oferty z adresu zlozonego z:

- `VINTED_BASE_URL`, domyslnie `https://www.vinted.pl`,
- `VINTED_CATALOG_PATH`, domyslnie `/api/v2/catalog/items`,
- `VINTED_LOCALE`, domyslnie `pl`,
- `VINTED_CURRENCY`, domyslnie `PLN`.

Adapter normalizuje wynik do wspolnego formatu `ProviderListing`, przelicza cene na grosze, usuwa parametry trackingowe z URL-i i obsluguje timeout oraz retry przez:

- `PROVIDER_TIMEOUT_MS`,
- `PROVIDER_MAX_RETRIES`.

## FacebookMarketplaceProvider

`FacebookMarketplaceProvider` nie uruchamia Playwrighta w procesie bota. Dziala jako adapter do osobnej uslugi FastAPI z dostarczonego modulu Python.

Wymagane zmienne:

- `ENABLE_FACEBOOK_MARKETPLACE_PROVIDER=true`,
- `FACEBOOK_MARKETPLACE_API_BASE_URL`, np. `http://127.0.0.1:8000`,
- `FACEBOOK_MARKETPLACE_DEFAULT_CITY`,
- `FACEBOOK_MARKETPLACE_DEFAULT_QUERY`,
- `FACEBOOK_MARKETPLACE_DEFAULT_MAX_PRICE`.

Endpoint wymagany po stronie uslugi:

```text
GET /crawl_facebook_marketplace?city=Warsaw&query=ubrania&max_price=1000
```

Oczekiwany wynik to tablica obiektow zawierajacych co najmniej `title` albo `name` oraz `link`, `post_url` albo `url`. Adapter mapuje tez `price`, `location`, `image` i `description`, jezeli wystepuja.

## Uwagi produkcyjne

- Sekrety, cookies i hasla sesji nie moga byc wpisane do repozytorium.
- Jezeli usluga Facebook wymaga jednorazowego logowania, jej stan powinien byc przechowywany w trwalym volume poza repozytorium.
- Testy jednostkowe providerow mockuja `fetch` i nie wykonuja prawdziwych zapytan do platform.
