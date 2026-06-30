import type { BrandRepository } from "../../domain/repositories/BrandRepository.js";
import type { FilterRepository } from "../../domain/repositories/FilterRepository.js";
import type { ListingRepository } from "../../domain/repositories/ListingRepository.js";
import type { NotificationProvider } from "../../domain/types/notifications.js";
import type { ListingProvider, ProviderListing } from "../../domain/types/provider.js";
import { ListingMatcher } from "./ListingMatcher.js";
import type { ProviderRegistry } from "./ProviderRegistry.js";

export type MonitoringCycleResult = {
  providersChecked: number;
  listingsFetched: number;
  notificationsSent: number;
  warnings: string[];
  providerResults: Array<{
    providerKey: string;
    status: string;
    listingsFetched: number;
    warnings: string[];
  }>;
};

export class MonitoringService {
  public constructor(
    private readonly providers: ProviderRegistry,
    private readonly brandRepository: BrandRepository,
    private readonly filterRepository: FilterRepository,
    private readonly listingRepository: ListingRepository,
    private readonly notificationProvider: NotificationProvider,
    private readonly matcher = new ListingMatcher(),
    private readonly maxNotificationsPerCycle = 10,
    private readonly cheapDealAlertsEnabled = true,
    private readonly cheapDealMedianRatio = 0.65
  ) {}

  public async runCycle(now = new Date()): Promise<MonitoringCycleResult> {
    const filters = await this.filterRepository.listEnabled();
    const brands = await this.brandRepository.list();
    const activeProviders = this.providers
      .list()
      .filter((provider) => filters.some((filter) => filter.providerKey === provider.key));
    const warnings: string[] = [];
    let listingsFetched = 0;
    let notificationsSent = 0;
    const providerResults: MonitoringCycleResult["providerResults"] = [];
    const notifiedListingIds = new Set<string>();

    for (const provider of activeProviders) {
      const providerFilters = filters.filter((filter) => filter.providerKey === provider.key);
      const result = await this.fetchProvider(provider, now, providerFilters, brands);
      warnings.push(...result.warnings);
      listingsFetched += result.listings.length;
      const cheapDeals = this.findCheapDeals(result.listings);
      providerResults.push({
        providerKey: provider.key,
        status: result.status,
        listingsFetched: result.listings.length,
        warnings: result.warnings
      });
      for (const listing of result.listings) {
        const matchingFilters = filters.filter((filter) =>
          this.matcher.matches(filter, listing, { brands })
        );
        if (matchingFilters.length === 0) continue;
        const saveResult = await this.listingRepository.saveFirstSeen(listing);
        for (const filter of matchingFilters) {
          const firstMatch = await this.listingRepository.recordMatch(
            saveResult.listing.id,
            filter.id
          );
          const shouldNotify =
            firstMatch ||
            (filter.notifyPriceDrops && saveResult.priceChanged && saveResult.priceDropped);
          if (shouldNotify) {
            if (notifiedListingIds.has(saveResult.listing.id)) {
              await this.listingRepository.markMatchNotified(saveResult.listing.id, filter.id);
              continue;
            }
            try {
              if (notificationsSent >= this.maxNotificationsPerCycle) {
                if (!warnings.some((warning) => warning.includes("limit powiadomien"))) {
                  warnings.push(
                    `Osiagnieto limit powiadomien w cyklu: ${this.maxNotificationsPerCycle}. Reszta zostanie tylko zapisana w bazie.`
                  );
                }
                continue;
              }
              await this.notificationProvider.sendListingNotification({
                listing: saveResult.listing,
                filter,
                priceDropped: saveResult.priceDropped,
                cheapDeal: cheapDeals.get(this.listingKey(listing))
              });
              await this.listingRepository.markMatchNotified(saveResult.listing.id, filter.id);
              notifiedListingIds.add(saveResult.listing.id);
              notificationsSent += 1;
            } catch (error) {
              const message = error instanceof Error ? error.message : "Nieznany blad Discord.";
              warnings.push(
                `Nie wyslano powiadomienia dla oferty ${saveResult.listing.id}: ${message}`
              );
            }
          }
        }
      }
    }

    return {
      providersChecked: activeProviders.length,
      listingsFetched,
      notificationsSent,
      warnings,
      providerResults
    };
  }

  private findCheapDeals(listings: ProviderListing[]) {
    const deals = new Map<string, { medianPriceCents: number; ratio: number }>();
    if (!this.cheapDealAlertsEnabled) return deals;

    const groups = new Map<string, ProviderListing[]>();
    for (const listing of listings) {
      if (typeof listing.priceCents !== "number" || listing.priceCents <= 0) continue;
      const groupKey = normalizeDealGroup(listing);
      const group = groups.get(groupKey) ?? [];
      group.push(listing);
      groups.set(groupKey, group);
    }

    for (const group of groups.values()) {
      const prices = group
        .map((listing) => listing.priceCents)
        .filter((price): price is number => typeof price === "number")
        .sort((a, b) => a - b);
      if (prices.length < 5) continue;
      const median = prices[Math.floor(prices.length / 2)];
      if (!median) continue;
      for (const listing of group) {
        if (typeof listing.priceCents !== "number") continue;
        const ratio = listing.priceCents / median;
        if (ratio <= this.cheapDealMedianRatio) {
          deals.set(this.listingKey(listing), { medianPriceCents: median, ratio });
        }
      }
    }

    return deals;
  }

  private listingKey(listing: ProviderListing): string {
    return `${listing.providerKey}:${listing.externalId}`;
  }

  private async fetchProvider(
    provider: ListingProvider,
    now: Date,
    filters: Awaited<ReturnType<FilterRepository["listEnabled"]>>,
    brands: Awaited<ReturnType<BrandRepository["list"]>>
  ) {
    try {
      const health = await provider.getHealth();
      if (health.status !== "healthy" && health.status !== "degraded") {
        return {
          listings: [],
          status: health.status,
          warnings: [`${provider.displayName}: ${health.message}`]
        };
      }
      const result = await provider.fetchListings({
        providerKey: provider.key,
        now,
        limit: 500,
        filters,
        brands
      });
      return { ...result, status: health.status };
    } catch (error) {
      const message = error instanceof Error ? error.message : "Nieznany blad providera.";
      return {
        listings: [],
        status: "failed",
        warnings: [`${provider.displayName}: ${message}`]
      };
    }
  }
}

function normalizeDealGroup(listing: ProviderListing): string {
  const brand = listing.brandName?.toLowerCase().trim() || "unknown";
  const category = listing.category?.toLowerCase().trim() || "odziez";
  return `${listing.providerKey}:${brand}:${category}`;
}
