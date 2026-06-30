import os
import re
from urllib.parse import quote_plus, urljoin

import uvicorn
from bs4 import BeautifulSoup
from fastapi import FastAPI, HTTPException
from playwright.sync_api import TimeoutError as PlaywrightTimeoutError
from playwright.sync_api import sync_playwright

app = FastAPI(title="Facebook Marketplace Adapter")


def env_bool(name: str, default: bool = False) -> bool:
    return os.getenv(name, str(default)).lower() in {"1", "true", "yes", "on"}


def clean_text(value: str | None) -> str:
    return re.sub(r"\s+", " ", value or "").strip()


def parse_price(text: str) -> str | None:
    match = re.search(r"(\d[\d\s,.]*)(?:\s*)(zł|PLN|€|EUR|\$|USD)?", text, re.IGNORECASE)
    if not match:
        return None
    amount = clean_text(match.group(1))
    currency = match.group(2) or "PLN"
    return f"{amount} {currency.upper()}"


def build_marketplace_url(city: str, query: str, max_price: int) -> str:
    city_slug = re.sub(r"[^a-z0-9-]", "", city.lower().replace(" ", "-")) or "warsaw"
    url = f"https://www.facebook.com/marketplace/{city_slug}/search/?query={quote_plus(query)}"
    if max_price > 0:
        url += f"&maxPrice={max_price}"
    return url


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/crawl_facebook_marketplace")
def crawl_facebook_marketplace(city: str = "Warsaw", query: str = "ubrania", max_price: int = 1000):
    headless = env_bool("FACEBOOK_MARKETPLACE_HEADLESS", True)
    timeout_ms = int(os.getenv("FACEBOOK_MARKETPLACE_TIMEOUT_MS", "45000"))
    storage_state = os.getenv("FACEBOOK_MARKETPLACE_STORAGE_STATE")
    max_items = int(os.getenv("FACEBOOK_MARKETPLACE_MAX_ITEMS", "30"))
    marketplace_url = build_marketplace_url(city, query, max_price)

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(headless=headless)
            context_kwargs = {}
            if storage_state and os.path.exists(storage_state):
                context_kwargs["storage_state"] = storage_state
            context = browser.new_context(**context_kwargs)
            page = context.new_page()
            page.goto(marketplace_url, wait_until="domcontentloaded", timeout=timeout_ms)
            page.wait_for_timeout(2500)
            for _ in range(3):
                page.mouse.wheel(0, 1800)
                page.wait_for_timeout(1000)
            html = page.content()
            browser.close()
    except PlaywrightTimeoutError as exc:
        raise HTTPException(status_code=504, detail=f"Facebook Marketplace timeout: {exc}") from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Facebook Marketplace error: {exc}") from exc

    soup = BeautifulSoup(html, "html.parser")
    results: list[dict[str, str]] = []
    seen: set[str] = set()

    for anchor in soup.find_all("a", href=True):
        href = anchor.get("href") or ""
        if "/marketplace/item/" not in href:
            continue
        link = urljoin("https://www.facebook.com", href.split("?")[0])
        if link in seen:
            continue
        text = clean_text(anchor.get_text(" "))
        if not text:
            continue
        image = None
        img = anchor.find("img")
        if img and img.get("src"):
            image = img.get("src")
        price = parse_price(text)
        title = text
        if price:
            title = clean_text(text.replace(price.split(" ")[0], "", 1))
        seen.add(link)
        results.append(
            {
                "id": link.rsplit("/", 1)[-1],
                "title": title[:180] or query,
                "price": price or "",
                "location": city,
                "image": image or "",
                "link": link,
                "url": link,
                "description": text[:500],
            }
        )
        if len(results) >= max_items:
            break

    return results


if __name__ == "__main__":
    uvicorn.run(
        "app:app",
        host=os.getenv("FACEBOOK_MARKETPLACE_HOST", "127.0.0.1"),
        port=int(os.getenv("FACEBOOK_MARKETPLACE_PORT", "8000")),
    )
