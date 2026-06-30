import type { Brand } from "@prisma/client";

export type CreateBrandInput = {
  name: string;
  aliases?: string[];
};

export type UpdateBrandInput = {
  id: string;
  name?: string;
  aliases?: string[];
};

export interface BrandRepository {
  create(input: CreateBrandInput): Promise<Brand>;
  update(input: UpdateBrandInput): Promise<Brand>;
  delete(id: string): Promise<void>;
  findById(id: string): Promise<Brand | null>;
  findByNormalizedName(normalizedName: string): Promise<Brand | null>;
  list(): Promise<Brand[]>;
  setEnabled(id: string, enabled: boolean): Promise<Brand>;
  countFiltersUsingBrand(id: string): Promise<number>;
}
