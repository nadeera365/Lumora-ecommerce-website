// This file seeds only the initial Lumora administrator from environment variables.
import { hash } from "@node-rs/argon2";
import { PrismaClient, UserRole } from "@prisma/client";
import { z } from "zod";

// This function validates seed values without importing runtime-only server modules.
const seedSchema = z.object({
  INITIAL_ADMIN_NAME: z.string().min(1),
  INITIAL_ADMIN_EMAIL: z.string().email(),
  INITIAL_ADMIN_PASSWORD: z.string().min(12),
});

// This function creates the Prisma seed client.
const prisma = new PrismaClient();

// This function hashes and upserts the initial administrator.
async function seedInitialAdmin(): Promise<void> {
  // This block parses only zero-hardcode seed credentials from process.env.
  const seedEnv = seedSchema.parse(process.env);
  const passwordHash = await hash(seedEnv.INITIAL_ADMIN_PASSWORD, {
    algorithm: 2,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });

  await prisma.user.upsert({
    where: { email: seedEnv.INITIAL_ADMIN_EMAIL.toLowerCase() },
    update: {
      name: seedEnv.INITIAL_ADMIN_NAME,
      passwordHash,
      role: UserRole.ADMIN,
      isActive: true,
    },
    create: {
      name: seedEnv.INITIAL_ADMIN_NAME,
      email: seedEnv.INITIAL_ADMIN_EMAIL.toLowerCase(),
      passwordHash,
      role: UserRole.ADMIN,
      isActive: true,
      totpEnabled: false,
    },
  });
}

// This block executes the seed and always closes the Prisma connection.
seedInitialAdmin()
  .catch((error: unknown) => {
    // This block prints seed failures without exposing credentials.
    console.error("Lumora initial admin seed failed.", error instanceof Error ? error.message : "Unknown error");
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
