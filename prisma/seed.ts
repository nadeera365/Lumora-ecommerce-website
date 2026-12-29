// This file seeds only the initial Lumora administrator from environment variables.
import { hash } from "@node-rs/argon2";
import { Category, Gender, PrismaClient, Size, UserRole } from "@prisma/client";
import { z } from "zod";

// This function validates seed values without importing runtime-only server modules.
const seedSchema = z.object({
  INITIAL_ADMIN_NAME: z.string().min(1),
  INITIAL_ADMIN_EMAIL: z.string().email(),
  INITIAL_ADMIN_PASSWORD: z.string().min(12),
});

// This function creates the Prisma seed client.
const prisma = new PrismaClient();

// This catalog provides one idempotent sample product for every clothing category.
const sampleProducts = [
  { name: "Everyday Cotton Tee", slug: "everyday-cotton-tee", description: "A soft cotton staple made for repeat wear.", category: Category.TSHIRTS, gender: Gender.UNISEX, priceLkr: 3500, image: "/images/products/adults-plain-cotton-tshirt-2-pack-teal.jpg", isFeatured: true },
  { name: "Classic Polo Shirt", slug: "classic-polo-shirt", description: "A considered polo shirt with an easy everyday fit.", category: Category.SHIRTS, gender: Gender.MEN, priceLkr: 5200, image: "/images/products/men-golf-polo-t-shirt-gray.jpg", isFeatured: true },
  { name: "Striped Day Dress", slug: "striped-day-dress", description: "A light striped dress for warm days and relaxed evenings.", category: Category.DRESSES, gender: Gender.WOMEN, priceLkr: 8900, image: "/images/products/women-striped-beach-dress.jpg", isFeatured: true },
  { name: "Relaxed Chino Pants", slug: "relaxed-chino-pants", description: "Versatile chino pants with a relaxed straight leg.", category: Category.PANTS, gender: Gender.UNISEX, priceLkr: 6900, image: "/images/products/men-chino-pants-beige.jpg", isFeatured: false },
  { name: "Soft Fleece Hoodie", slug: "soft-fleece-hoodie", description: "A warm fleece layer for cooler days.", category: Category.HOODIES, gender: Gender.MEN, priceLkr: 7500, image: "/images/products/men-cozy-fleece-hoodie-light-teal.jpg", isFeatured: true },
  { name: "Wool Blend Sweater", slug: "wool-blend-sweater", description: "A refined outer layer with a comfortable wool blend.", category: Category.OUTERWEAR, gender: Gender.WOMEN, priceLkr: 12500, image: "/images/products/men-stretch-wool-sweater-black.jpg", isFeatured: false },
] as const;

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

// This function upserts catalog products and S, M, L, XL inventory for repeatable seeds.
async function seedSampleProducts(): Promise<void> {
  // This transaction keeps each product and its size inventory in sync on every seed run.
  for (const productData of sampleProducts) {
    await prisma.$transaction(async (transaction) => {
      const product = await transaction.product.upsert({
        where: { slug: productData.slug },
        update: { ...productData, image: productData.image, images: [productData.image], isActive: true },
        create: { ...productData, images: [productData.image], isActive: true },
      });
      const sizes = [Size.S, Size.M, Size.L, Size.XL] as const;
      for (const [index, size] of sizes.entries()) {
        // This upsert ensures every sample product has one stable SKU per requested size.
        await transaction.productVariant.upsert({
          where: { productId_size: { productId: product.id, size } },
          update: { sku: `LUM-${productData.slug.toUpperCase()}-${size}`, stock: 12 + index, priceLkr: productData.priceLkr, isActive: true },
          create: { productId: product.id, size, sku: `LUM-${productData.slug.toUpperCase()}-${size}`, stock: 12 + index, priceLkr: productData.priceLkr, isActive: true },
        });
      }
    });
  }
}

// This block executes the seed and always closes the Prisma connection.
seedInitialAdmin()
  .then(seedSampleProducts)
  .catch((error: unknown) => {
    // This block prints seed failures without exposing credentials.
    console.error("Lumora database seed failed.", error instanceof Error ? error.message : "Unknown error");
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
