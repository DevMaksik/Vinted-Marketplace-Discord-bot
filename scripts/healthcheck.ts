import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

try {
  await prisma.$queryRaw`SELECT 1`;
  console.log("OK");
  await prisma.$disconnect();
} catch {
  await prisma.$disconnect();
  process.exit(1);
}
