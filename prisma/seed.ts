import { PrismaClient, type ProviderKey } from "@prisma/client";
import { normalizeName } from "../src/shared/utils/text.js";

const prisma = new PrismaClient();

const defaultBrands = [
  { name: "Ralph Lauren", aliases: ["Polo Ralph Lauren", "Ralph"] },
  { name: "Armani", aliases: ["Emporio Armani", "Giorgio Armani"] },
  { name: "Tommy Hilfiger", aliases: ["Tommy"] },
  { name: "Hugo Boss", aliases: ["Boss"] }
];

for (const brandInput of defaultBrands) {
  const brand = await prisma.brand.upsert({
    where: { normalizedName: normalizeName(brandInput.name) },
    update: {
      aliasesJson: JSON.stringify(brandInput.aliases),
      enabled: true
    },
    create: {
      name: brandInput.name,
      normalizedName: normalizeName(brandInput.name),
      aliasesJson: JSON.stringify(brandInput.aliases),
      enabled: true
    }
  });

  await ensureFilter({
    name: `Vinted: ${brandInput.name}`,
    providerKey: "vinted",
    brandId: brand.id,
    requiredKeywords: [brandInput.name],
    excludedKeywords: ["uszkodzona", "podrobka", "fake", "replika"]
  });
}

await prisma.listingFilter.updateMany({
  where: {
    providerKey: { in: ["mock", "email_notifications", "approved_feed"] }
  },
  data: { enabled: false }
});

await prisma.$disconnect();

async function ensureFilter(input: {
  name: string;
  providerKey: ProviderKey;
  brandId: string;
  requiredKeywords: string[];
  excludedKeywords: string[];
}) {
  const existing = await prisma.listingFilter.findFirst({
    where: { name: input.name, providerKey: input.providerKey }
  });

  const data = {
    brandId: input.brandId,
    enabled: true,
    minPriceCents: 1_000,
    maxPriceCents: 100_000,
    currency: "PLN",
    sizesJson: JSON.stringify([]),
    requiredKeywordsJson: JSON.stringify(input.requiredKeywords),
    excludedKeywordsJson: JSON.stringify(input.excludedKeywords),
    notifyPriceDrops: true
  };

  if (existing) {
    await prisma.listingFilter.update({
      where: { id: existing.id },
      data
    });
    return;
  }

  await prisma.listingFilter.create({
    data: {
      name: input.name,
      providerKey: input.providerKey,
      ...data
    }
  });
}
