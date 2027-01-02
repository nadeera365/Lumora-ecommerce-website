// This file validates startup environment variables with Zod.
import { z } from "zod";
import { payHereEnvSchema } from "@/server/validations/payhere";

// This schema requires core infrastructure and initial-admin variables while keeping PayHere settings optional.
const environmentSchema = z
  .object({
    DATABASE_URL: z.string().url(),
    JWT_SECRET: z.string().min(32),
    TOTP_ENCRYPTION_KEY: z.string().min(32),
    INITIAL_ADMIN_NAME: z.string().min(1),
    INITIAL_ADMIN_EMAIL: z.string().email(),
    INITIAL_ADMIN_PASSWORD: z.string().min(12),
  })
  .merge(payHereEnvSchema);

// This export validates process environment at module startup.
export const env = environmentSchema.parse(process.env);
