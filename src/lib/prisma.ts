// This file creates a single Prisma client across hot reloads.
import { PrismaClient } from "@prisma/client";

// This type describes the global Prisma singleton cache.
const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

// This export reuses the cached client or creates the Prisma singleton.
export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: ["error", "warn"],
  });

// This block keeps the singleton in development only.
if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
