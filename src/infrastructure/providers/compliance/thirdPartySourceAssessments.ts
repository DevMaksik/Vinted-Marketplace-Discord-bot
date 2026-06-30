export type ThirdPartySourceAssessment = {
  packageName: string;
  sourcePath: string;
  status: "blocked";
  reason: string;
  detectedRisks: string[];
  allowedReplacement: string;
};

export const facebookMarketplaceScraperAssessment: ThirdPartySourceAssessment = {
  packageName: "facebook-marketplace-scraper-main.zip",
  sourcePath: "C:/Users/PC/Downloads/facebook-marketplace-scraper-main.zip",
  status: "blocked",
  reason:
    "Paczka uzywa Playwright do automatyzacji Facebook Marketplace, probuje logowac sie na prywatne konto i parsuje HTML strony.",
  detectedRisks: [
    "browser automation",
    "private account login",
    "HTML scraping",
    "fragile CSS selector parsing",
    "non-official Marketplace access"
  ],
  allowedReplacement:
    "Zatwierdzone oficjalne API Meta z zakresem uprawnien obejmujacym dokladnie dane, ktore wolno wyswietlac w bocie Discord."
};

export const vintedDiscordBotAssessment: ThirdPartySourceAssessment = {
  packageName: "Vinted-Discord-Bot-main.zip",
  sourcePath: "C:/Users/PC/Downloads/Vinted-Discord-Bot-main.zip",
  status: "blocked",
  reason:
    "Paczka uzywa prywatnego endpointu Vinted /api/v2/catalog/items, TLS fingerprintingu i naglowkow przegladarki.",
  detectedRisks: [
    "private Vinted endpoint",
    "TLS fingerprinting",
    "browser header spoofing",
    "anti-ban design",
    "non-official automated catalog access"
  ],
  allowedReplacement:
    "Oficjalny kanal partnerski Vinted albo automatyczne oficjalne powiadomienia e-mail, jezeli platforma rzeczywiscie udostepnia je dla danego zastosowania."
};

export function summarizeAssessment(assessment: ThirdPartySourceAssessment): string {
  return `${assessment.packageName}: ${assessment.reason} Zamiast tego: ${assessment.allowedReplacement}`;
}
