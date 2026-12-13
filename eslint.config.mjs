// This file applies Next.js core web vitals and TypeScript lint rules.
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { FlatCompat } from "@eslint/eslintrc";

// This function creates an absolute project directory for ESLint compatibility.
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// This function exports Next.js ESLint compatibility configuration.
const compat = new FlatCompat({ baseDirectory: __dirname });
const eslintConfig = [
  // This block prevents generated, dependency, and preserved legacy files from linting.
  {
    ignores: [".next/**", "node_modules/**", "legacy-frontend/**", "next-env.d.ts"],
  },
  ...compat.extends("next/core-web-vitals", "next/typescript"),
];

export default eslintConfig;
