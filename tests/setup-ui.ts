// This file installs DOM matchers and cleans up React trees after each UI test.
import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// This hook keeps each UI test isolated from rendered DOM left by prior tests.
afterEach(() => cleanup());
