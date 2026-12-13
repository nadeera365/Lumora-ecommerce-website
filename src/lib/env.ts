// This file validates startup environment variables with Zod.
import { z } from "zod";

// This schema requires all Lumora infrastructure and initial-admin variables.
const environmentSchema = z.object({
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(32),
  TOTP_ENCRYPTION_KEY: z.string().min(32),
  PAYHERE_MERCHANT_ID: z.string().min(1),
  PAYHERE_MERCHANT_SECRET: z.string().min(1),
  PAYHERE_MODE: z.enum(["sandbox", "live"]),
  NEXT_PUBLIC_APP_URL: z.string().url(),
  INITIAL_ADMIN_NAME: z.string().min(1),
  INITIAL_ADMIN_EMAIL: z.string().email(),
  INITIAL_ADMIN_PASSWORD: z.string().min(12),
});

// This export validates process environment at module startup.
export const env = environmentSchema.parse(process.env);
