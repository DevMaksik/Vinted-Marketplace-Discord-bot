import type { ProviderKey } from "@prisma/client";
import type { ListingProvider } from "../../domain/types/provider.js";

export class ProviderRegistry {
  private readonly providers = new Map<ProviderKey, ListingProvider>();

  public register(provider: ListingProvider): void {
    this.providers.set(provider.key, provider);
  }

  public get(key: ProviderKey): ListingProvider | undefined {
    return this.providers.get(key);
  }

  public list(): ListingProvider[] {
    return Array.from(this.providers.values());
  }
}
