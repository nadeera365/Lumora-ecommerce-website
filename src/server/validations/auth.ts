// This file defines strict Zod payload schemas for customer and admin authentication.
import { z } from "zod";

// This schema accepts normalized customer registration credentials.
export const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(8).max(128).regex(/[A-Z]/).regex(/[a-z]/).regex(/[0-9]/).regex(/[^A-Za-z0-9]/),
  confirmPassword: z.string().optional(),
}).strict().refine((data) => !data.confirmPassword || data.password === data.confirmPassword, {
  path: ["confirmPassword"], message: "Passwords do not match.",
});

// This schema validates customer login credentials without transforming the password.
export const loginSchema = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(1).max(128),
}).strict();

// This schema validates administrator login and an optional six-digit TOTP code.
export const adminLoginSchema = loginSchema.extend({ totpCode: z.string().regex(/^\d{6}$/).optional() }).strict();

// This schema validates the six-digit code that confirms an administrator enrollment.
export const confirm2faSchema = z.object({ totpCode: z.string().regex(/^\d{6}$/) }).strict();
