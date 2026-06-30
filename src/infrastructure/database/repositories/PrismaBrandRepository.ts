import type { Brand, PrismaClient } from "@prisma/client";
import type {
  BrandRepository,
  CreateBrandInput,
  UpdateBrandInput
} from "../../../domain/repositories/BrandRepository.js";
import { stringifyStringArray } from "../../../shared/utils/json.js";
import { normalizeName } from "../../../shared/utils/text.js";

export class PrismaBrandRepository implements BrandRepository {
  public constructor(private readonly prisma: PrismaClient) {}

  public async create(input: CreateBrandInput): Promise<Brand> {
    const normalizedName = normalizeName(input.name);
    return this.prisma.brand.create({
      data: {
        name: input.name.trim(),
        normalizedName,
        aliasesJson: stringifyStringArray(input.aliases ?? [])
      }
    });
  }

  public async update(input: UpdateBrandInput): Promise<Brand> {
    const data: { name?: string; normalizedName?: string; aliasesJson?: string } = {};
    if (input.name !== undefined) {
      data.name = input.name.trim();
      data.normalizedName = normalizeName(input.name);
    }
    if (input.aliases !== undefined) {
      data.aliasesJson = stringifyStringArray(input.aliases);
    }
    return this.prisma.brand.update({ where: { id: input.id }, data });
  }

  public async delete(id: string): Promise<void> {
    await this.prisma.brand.delete({ where: { id } });
  }

  public async findById(id: string): Promise<Brand | null> {
    return this.prisma.brand.findUnique({ where: { id } });
  }

  public async findByNormalizedName(normalizedName: string): Promise<Brand | null> {
    return this.prisma.brand.findUnique({ where: { normalizedName } });
  }

  public async list(): Promise<Brand[]> {
    return this.prisma.brand.findMany({ orderBy: { name: "asc" } });
  }

  public async setEnabled(id: string, enabled: boolean): Promise<Brand> {
    return this.prisma.brand.update({ where: { id }, data: { enabled } });
  }

  public async countFiltersUsingBrand(id: string): Promise<number> {
    return this.prisma.listingFilter.count({ where: { brandId: id } });
  }
}
