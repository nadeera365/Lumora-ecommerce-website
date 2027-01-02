// This suite validates Module 4B-2B PayHere signing, authenticated initiation, webhook verification, idempotency, and static security rules.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// This hoisted mock set isolates Prisma transactions and session guards for route-handler tests.
const mocks = vi.hoisted(() => ({
  transaction: vi.fn(),
  variantFindMany: vi.fn(),
  variantUpdateMany: vi.fn(),
  orderCreate: vi.fn(),
  orderFindUnique: vi.fn(),
  orderUpdateMany: vi.fn(),
  cartDeleteMany: vi.fn(),
  getCurrentUser: vi.fn(),
}));

// This mock routes Prisma operations and interactive transactions to deterministic spies.
vi.mock("@/lib/prisma", () => {
  const tx = {
    productVariant: {
      findMany: mocks.variantFindMany,
      updateMany: mocks.variantUpdateMany,
    },
    order: {
      create: mocks.orderCreate,
      findUnique: mocks.orderFindUnique,
      updateMany: mocks.orderUpdateMany,
    },
    cartItem: {
      deleteMany: mocks.cartDeleteMany,
    },
  };
  return {
    prisma: {
      $transaction: mocks.transaction.mockImplementation(async (callback: (client: typeof tx) => unknown) => callback(tx)),
    },
  };
});

// This mock redirects backend customer session verification to deterministic test stubs.
vi.mock("@/server/guards", () => ({
  getCurrentUser: mocks.getCurrentUser,
}));

// This constant holds synthetic test-only PayHere merchant settings never used in production.
const TEST_MERCHANT_ID = "1211149";
const TEST_MERCHANT_SECRET = "TestPayHereSecretValue123456";
const TEST_APP_URL = "https://lumora.example.lk";

// This fixture defines a valid PayHere customer checkout payload without any client pricing.
const validPayHereOrderPayload = {
  items: [{ variantId: "var_polo_m", quantity: 2 }],
  customer: {
    name: "Kasun Perera",
    email: "kasun@example.com",
    phone: "+94771234567",
    address: "18 Ward Place, Colombo 07",
    city: "Colombo",
  },
  paymentMethod: "PAYHERE" as const,
};

// This helper computes an uppercase MD5 digest matching PayHere's published specification.
function md5Upper(value: string): string {
  return createHash("md5").update(value, "utf8").digest("hex").toUpperCase();
}

// This helper generates a valid PayHere webhook signature for synthetic test cases.
function signNotifyPayload(fields: {
  merchant_id: string;
  order_id: string;
  payhere_amount: string;
  payhere_currency: string;
  status_code: string;
  secret?: string;
}): string {
  const secretHash = md5Upper(fields.secret ?? TEST_MERCHANT_SECRET);
  return md5Upper(
    `${fields.merchant_id}${fields.order_id}${fields.payhere_amount}${fields.payhere_currency}${fields.status_code}${secretHash}`,
  );
}

// This helper builds a form-urlencoded Request matching PayHere server-to-server webhook delivery.
function formNotifyRequest(fields: Record<string, string>, contentType = "application/x-www-form-urlencoded"): Request {
  const body = new URLSearchParams(fields).toString();
  return new Request("http://localhost/api/payments/payhere/notify", {
    method: "POST",
    headers: { "content-type": contentType },
    body,
  });
}

// This helper builds a JSON POST Request for authenticated PayHere order initiation tests.
function jsonOrderRequest(body: unknown, origin?: string): Request {
  return new Request("http://localhost/api/orders", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(origin ? { origin } : {}),
    },
    body: JSON.stringify(body),
  });
}

// This helper recursively lists source files under a directory for static security scanning.
function walkFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, acc);
    else acc.push(full);
  }
  return acc;
}

// This snapshot preserves original PayHere env values across test cases.
const originalEnv = {
  PAYHERE_MERCHANT_ID: process.env.PAYHERE_MERCHANT_ID,
  PAYHERE_MERCHANT_SECRET: process.env.PAYHERE_MERCHANT_SECRET,
  PAYHERE_MODE: process.env.PAYHERE_MODE,
  NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
};

// This helper applies valid synthetic PayHere test env values.
function enableTestPayHereEnv(mode: "sandbox" | "live" = "sandbox"): void {
  process.env.PAYHERE_MERCHANT_ID = TEST_MERCHANT_ID;
  process.env.PAYHERE_MERCHANT_SECRET = TEST_MERCHANT_SECRET;
  process.env.PAYHERE_MODE = mode;
  process.env.NEXT_PUBLIC_APP_URL = TEST_APP_URL;
}

// This helper clears PayHere env values to simulate COD-only or unconfigured environments.
function clearTestPayHereEnv(): void {
  delete process.env.PAYHERE_MERCHANT_ID;
  delete process.env.PAYHERE_MERCHANT_SECRET;
  delete process.env.PAYHERE_MODE;
  delete process.env.NEXT_PUBLIC_APP_URL;
}

// This setup resets mocks and applies clean configured test env before each test case.
beforeEach(() => {
  vi.clearAllMocks();
  enableTestPayHereEnv("sandbox");
  mocks.getCurrentUser.mockResolvedValue(null);
  mocks.variantFindMany.mockResolvedValue([]);
  mocks.variantUpdateMany.mockResolvedValue({ count: 1 });
  mocks.cartDeleteMany.mockResolvedValue({ count: 1 });
  mocks.orderUpdateMany.mockResolvedValue({ count: 1 });
});

// This teardown restores original PayHere environment variables after each test case.
afterEach(() => {
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

describe("Module 4B-2B PayHere crypto and config helpers", () => {
  // This case verifies whole-LKR amount formatting, checkout URL mode switching, hash generation, and timingSafeEqual verification.
  it("formats whole-LKR amounts, computes checkout hashes, and verifies webhook signatures in constant time", async () => {
    const {
      formatPayHereAmount,
      generatePayHereCheckoutHash,
      getPayHereCheckoutUrl,
      isPayHereConfigured,
      verifyPayHereSignature,
    } = await import("@/lib/payhere");

    expect(isPayHereConfigured()).toBe(true);
    expect(getPayHereCheckoutUrl()).toBe("https://sandbox.payhere.lk/pay/checkout");
    enableTestPayHereEnv("live");
    expect(getPayHereCheckoutUrl()).toBe("https://www.payhere.lk/pay/checkout");

    clearTestPayHereEnv();
    expect(isPayHereConfigured()).toBe(false);
    enableTestPayHereEnv("sandbox");

    expect(formatPayHereAmount(5200)).toBe("5200.00");
    expect(formatPayHereAmount(10400)).toBe("10400.00");
    expect(() => formatPayHereAmount(0)).toThrow();
    expect(() => formatPayHereAmount(-100)).toThrow();
    expect(() => formatPayHereAmount(45.5)).toThrow();

    const expectedCheckoutHash = md5Upper(
      `${TEST_MERCHANT_ID}LUM-20270102-AABBCCDD10400.00LKR${md5Upper(TEST_MERCHANT_SECRET)}`,
    );
    expect(
      generatePayHereCheckoutHash({
        merchantId: TEST_MERCHANT_ID,
        orderId: "LUM-20270102-AABBCCDD",
        amountFormatted: "10400.00",
        currency: "LKR",
        merchantSecret: TEST_MERCHANT_SECRET,
      }),
    ).toBe(expectedCheckoutHash);

    const validSig = signNotifyPayload({
      merchant_id: TEST_MERCHANT_ID,
      order_id: "LUM-20270102-AABBCCDD",
      payhere_amount: "10400.00",
      payhere_currency: "LKR",
      status_code: "2",
    });

    expect(
      verifyPayHereSignature({
        merchantId: TEST_MERCHANT_ID,
        orderId: "LUM-20270102-AABBCCDD",
        payhereAmount: "10400.00",
        payhereCurrency: "LKR",
        statusCode: "2",
        md5sig: validSig,
        merchantSecret: TEST_MERCHANT_SECRET,
      }),
    ).toBe(true);

    // Tampered single character or wrong secret or non-hex signature must fail closed.
    const flipped = `${validSig[0] === "A" ? "B" : "A"}${validSig.slice(1)}`;
    expect(
      verifyPayHereSignature({
        merchantId: TEST_MERCHANT_ID,
        orderId: "LUM-20270102-AABBCCDD",
        payhereAmount: "10400.00",
        payhereCurrency: "LKR",
        statusCode: "2",
        md5sig: flipped,
        merchantSecret: TEST_MERCHANT_SECRET,
      }),
    ).toBe(false);
    expect(
      verifyPayHereSignature({
        merchantId: TEST_MERCHANT_ID,
        orderId: "LUM-20270102-AABBCCDD",
        payhereAmount: "10400.00",
        payhereCurrency: "LKR",
        statusCode: "2",
        md5sig: "not-a-valid-md5-hex",
        merchantSecret: TEST_MERCHANT_SECRET,
      }),
    ).toBe(false);
  });
});

describe("Module 4B-2B authenticated PayHere initiation on POST /api/orders", () => {
  // This case verifies unauthenticated PayHere requests fail closed with 401 before touching DB or stock.
  it("returns 401 with zero DB transaction or stock decrement when unauthenticated", async () => {
    const { POST } = await import("@/app/api/orders/route");
    const response = await POST(jsonOrderRequest(validPayHereOrderPayload));

    expect(response.status).toBe(401);
    expect((await response.json()).error?.code).toBe("UNAUTHORIZED");
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.variantUpdateMany).not.toHaveBeenCalled();
    expect(mocks.orderCreate).not.toHaveBeenCalled();
  });

  // This case verifies missing PayHere env config returns 503 before creating any dangling order or leaking env names.
  it("returns 503 without creating a dangling order or decrementing stock when PayHere is unconfigured", async () => {
    clearTestPayHereEnv();
    mocks.getCurrentUser.mockResolvedValueOnce({ id: "cust_1", role: "CUSTOMER", isActive: true });

    const { POST } = await import("@/app/api/orders/route");
    const response = await POST(jsonOrderRequest(validPayHereOrderPayload));
    const rawText = await response.text();
    const body = JSON.parse(rawText);

    expect(response.status).toBe(503);
    expect(body.error?.code).toBe("SERVICE_UNAVAILABLE");
    expect(rawText).not.toContain("PAYHERE_MERCHANT_SECRET");
    expect(rawText).not.toContain("PAYHERE_MERCHANT_ID");
    expect(mocks.transaction).not.toHaveBeenCalled();
    expect(mocks.variantUpdateMany).not.toHaveBeenCalled();
    expect(mocks.orderCreate).not.toHaveBeenCalled();
  });

  // This case verifies configured initiation creates an unpaid order atomically and returns signed form fields with zero secret leakage.
  it("creates an unpaid order atomically and returns signed PayHere checkout fields without exposing PAYHERE_MERCHANT_SECRET", async () => {
    mocks.getCurrentUser.mockResolvedValueOnce({ id: "cust_1", role: "CUSTOMER", isActive: true });
    mocks.variantFindMany.mockResolvedValueOnce([
      {
        id: "var_polo_m",
        productId: "prod_polo",
        size: "M",
        sku: "LUM-CLASSIC-POLO-SHIRT-M",
        priceLkr: 5200,
        stock: 13,
        isActive: true,
        product: {
          id: "prod_polo",
          name: "Classic Polo Shirt",
          priceLkr: 5200,
          isActive: true,
        },
      },
    ]);
    mocks.orderCreate.mockResolvedValueOnce({
      id: "ord_ph_1",
      orderNo: "LUM-20270102-11223344",
      userId: "cust_1",
      customerName: validPayHereOrderPayload.customer.name,
      email: validPayHereOrderPayload.customer.email,
      phone: validPayHereOrderPayload.customer.phone,
      address: validPayHereOrderPayload.customer.address,
      city: validPayHereOrderPayload.customer.city,
      totalLkr: 10400,
      status: "PENDING",
      paymentMethod: "PAYHERE",
      paymentStatus: "UNPAID",
      createdAt: new Date("2027-01-02T05:00:00Z"),
      updatedAt: new Date("2027-01-02T05:00:00Z"),
      items: [
        {
          id: "oi_ph_1",
          productId: "prod_polo",
          variantId: "var_polo_m",
          name: "Classic Polo Shirt",
          size: "M",
          priceLkr: 5200,
          quantity: 2,
        },
      ],
    });

    const { POST } = await import("@/app/api/orders/route");
    const response = await POST(jsonOrderRequest(validPayHereOrderPayload));
    const rawText = await response.text();
    const body = JSON.parse(rawText);

    expect(response.status).toBe(201);
    expect(body.success).toBe(true);
    expect(rawText).not.toContain(TEST_MERCHANT_SECRET);
    expect(body.data.status).toBe("PENDING");
    expect(body.data.paymentStatus).toBe("UNPAID");
    expect(body.data.paymentMethod).toBe("PAYHERE");
    expect(body.data.payhere.actionUrl).toBe("https://sandbox.payhere.lk/pay/checkout");
    expect(body.data.payhere.fields).toMatchObject({
      merchant_id: TEST_MERCHANT_ID,
      return_url: `${TEST_APP_URL}/tracking?orderNo=LUM-20270102-11223344&payment=return`,
      cancel_url: `${TEST_APP_URL}/checkout?payment=cancelled&orderNo=LUM-20270102-11223344`,
      notify_url: `${TEST_APP_URL}/api/payments/payhere/notify`,
      order_id: "LUM-20270102-11223344",
      currency: "LKR",
      amount: "10400.00",
      first_name: "Kasun",
      last_name: "Perera",
      email: "kasun@example.com",
      phone: "+94771234567",
      address: "18 Ward Place, Colombo 07",
      city: "Colombo",
      country: "Sri Lanka",
    });

    const expectedHash = md5Upper(
      `${TEST_MERCHANT_ID}LUM-20270102-1122334410400.00LKR${md5Upper(TEST_MERCHANT_SECRET)}`,
    );
    expect(body.data.payhere.fields.hash).toBe(expectedHash);
    expect(mocks.transaction).toHaveBeenCalledOnce();
    expect(mocks.variantUpdateMany).toHaveBeenCalledWith({
      where: { id: "var_polo_m", isActive: true, stock: { gte: 2 } },
      data: { stock: { decrement: 2 } },
    });
  });
});

describe("Module 4B-2B POST /api/payments/payhere/notify webhook verification and idempotency", () => {
  // This fixture builds a persisted unpaid PayHere order returned inside webhook transactions.
  const makePayHereOrder = (overrides: Record<string, unknown> = {}) => ({
    id: "ord_ph_1",
    orderNo: "LUM-20270102-11223344",
    totalLkr: 10400,
    status: "PENDING",
    paymentMethod: "PAYHERE",
    paymentStatus: "UNPAID",
    items: [{ variantId: "var_polo_m", quantity: 2 }],
    ...overrides,
  });

  // This case verifies unconfigured webhook returns 503 and malformed/tampered webhooks fail closed.
  it("rejects unconfigured env (503), invalid md5sig (403), wrong merchant_id (403), wrong currency (400), and tampered amount (400)", async () => {
    const { POST } = await import("@/app/api/payments/payhere/notify/route");

    clearTestPayHereEnv();
    const unconfigured = await POST(
      formNotifyRequest({
        merchant_id: TEST_MERCHANT_ID,
        order_id: "LUM-20270102-11223344",
        payhere_amount: "10400.00",
        payhere_currency: "LKR",
        status_code: "2",
        md5sig: "0123456789ABCDEF0123456789ABCDEF",
      }),
    );
    expect(unconfigured.status).toBe(503);
    enableTestPayHereEnv("sandbox");

    // Invalid md5sig fails with 403 before touching the database.
    const badSig = await POST(
      formNotifyRequest({
        merchant_id: TEST_MERCHANT_ID,
        order_id: "LUM-20270102-11223344",
        payhere_amount: "10400.00",
        payhere_currency: "LKR",
        status_code: "2",
        md5sig: "FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF",
      }),
    );
    expect(badSig.status).toBe(403);

    // Wrong merchant_id fails with 403 before touching the database.
    const wrongMerchant = await POST(
      formNotifyRequest({
        merchant_id: "9999999",
        order_id: "LUM-20270102-11223344",
        payhere_amount: "10400.00",
        payhere_currency: "LKR",
        status_code: "2",
        md5sig: signNotifyPayload({
          merchant_id: "9999999",
          order_id: "LUM-20270102-11223344",
          payhere_amount: "10400.00",
          payhere_currency: "LKR",
          status_code: "2",
        }),
      }),
    );
    expect(wrongMerchant.status).toBe(403);

    // Wrong currency (USD) fails with 400 before touching the database.
    const wrongCurrency = await POST(
      formNotifyRequest({
        merchant_id: TEST_MERCHANT_ID,
        order_id: "LUM-20270102-11223344",
        payhere_amount: "10400.00",
        payhere_currency: "USD",
        status_code: "2",
        md5sig: signNotifyPayload({
          merchant_id: TEST_MERCHANT_ID,
          order_id: "LUM-20270102-11223344",
          payhere_amount: "10400.00",
          payhere_currency: "USD",
          status_code: "2",
        }),
      }),
    );
    expect(wrongCurrency.status).toBe(400);
    expect(mocks.transaction).not.toHaveBeenCalled();

    // Tampered amount (100.00 instead of 10400.00) fails with 400 inside transaction without updating order.
    mocks.orderFindUnique.mockResolvedValueOnce(makePayHereOrder());
    const tamperedAmount = await POST(
      formNotifyRequest({
        merchant_id: TEST_MERCHANT_ID,
        order_id: "LUM-20270102-11223344",
        payhere_amount: "100.00",
        payhere_currency: "LKR",
        status_code: "2",
        md5sig: signNotifyPayload({
          merchant_id: TEST_MERCHANT_ID,
          order_id: "LUM-20270102-11223344",
          payhere_amount: "100.00",
          payhere_currency: "LKR",
          status_code: "2",
        }),
      }),
    );
    expect(tamperedAmount.status).toBe(400);
    expect(mocks.orderUpdateMany).not.toHaveBeenCalled();
    expect(mocks.variantUpdateMany).not.toHaveBeenCalled();
  });

  // This case verifies status 2 marks an unpaid order PAID once and handles duplicate status 2 idempotently.
  it("marks order PAID and PROCESSING once on status 2 and treats duplicate status 2 idempotently", async () => {
    const { POST } = await import("@/app/api/payments/payhere/notify/route");
    const fields = {
      merchant_id: TEST_MERCHANT_ID,
      order_id: "LUM-20270102-11223344",
      payhere_amount: "10400.00",
      payhere_currency: "LKR",
      status_code: "2",
      md5sig: signNotifyPayload({
        merchant_id: TEST_MERCHANT_ID,
        order_id: "LUM-20270102-11223344",
        payhere_amount: "10400.00",
        payhere_currency: "LKR",
        status_code: "2",
      }),
    };

    // First callback transitions UNPAID/PENDING -> PAID/PROCESSING.
    mocks.orderFindUnique.mockResolvedValueOnce(makePayHereOrder());
    mocks.orderUpdateMany.mockResolvedValueOnce({ count: 1 });
    const first = await POST(formNotifyRequest(fields));
    expect(first.status).toBe(200);
    expect((await first.json()).data).toMatchObject({ received: true, outcome: "PAID" });
    expect(mocks.orderUpdateMany).toHaveBeenCalledWith({
      where: {
        id: "ord_ph_1",
        paymentMethod: "PAYHERE",
        paymentStatus: "UNPAID",
        status: "PENDING",
      },
      data: {
        paymentStatus: "PAID",
        status: "PROCESSING",
      },
    });

    // Duplicate callback sees conditional update count 0 and returns 200 idempotently.
    mocks.orderFindUnique.mockResolvedValueOnce(makePayHereOrder({ paymentStatus: "PAID", status: "PROCESSING" }));
    mocks.orderUpdateMany.mockResolvedValueOnce({ count: 0 });
    const duplicate = await POST(formNotifyRequest(fields));
    expect(duplicate.status).toBe(200);
    expect((await duplicate.json()).data).toMatchObject({ received: true, outcome: "ALREADY_PROCESSED" });
    expect(mocks.variantUpdateMany).not.toHaveBeenCalled();
  });

  // This case verifies status -2 cancels/fails and restores variant stock exactly once, with duplicate -2 skipping restock.
  it("cancels and restores variant stock once on status -2 and never double-restocks on duplicate -2", async () => {
    const { POST } = await import("@/app/api/payments/payhere/notify/route");
    const fields = {
      merchant_id: TEST_MERCHANT_ID,
      order_id: "LUM-20270102-11223344",
      payhere_amount: "10400.00",
      payhere_currency: "LKR",
      status_code: "-2",
      md5sig: signNotifyPayload({
        merchant_id: TEST_MERCHANT_ID,
        order_id: "LUM-20270102-11223344",
        payhere_amount: "10400.00",
        payhere_currency: "LKR",
        status_code: "-2",
      }),
    };

    // First failed notification transitions UNPAID/PENDING -> FAILED/CANCELLED and increments stock once.
    mocks.orderFindUnique.mockResolvedValueOnce(makePayHereOrder());
    mocks.orderUpdateMany.mockResolvedValueOnce({ count: 1 });
    const first = await POST(formNotifyRequest(fields));
    expect(first.status).toBe(200);
    expect((await first.json()).data).toMatchObject({ received: true, outcome: "CANCELLED_AND_RESTOCKED" });
    expect(mocks.variantUpdateMany).toHaveBeenCalledTimes(1);
    expect(mocks.variantUpdateMany).toHaveBeenCalledWith({
      where: { id: "var_polo_m" },
      data: { stock: { increment: 2 } },
    });

    // Duplicate failed notification sees conditional update count 0 and must not restock again.
    mocks.orderFindUnique.mockResolvedValueOnce(makePayHereOrder({ paymentStatus: "FAILED", status: "CANCELLED" }));
    mocks.orderUpdateMany.mockResolvedValueOnce({ count: 0 });
    const duplicate = await POST(formNotifyRequest(fields));
    expect(duplicate.status).toBe(200);
    expect((await duplicate.json()).data).toMatchObject({ received: true, outcome: "ALREADY_PROCESSED" });
    expect(mocks.variantUpdateMany).toHaveBeenCalledTimes(1);
  });

  // This case verifies chargeback (-3) marks FAILED without auto-restocking and pending (0) leaves state unchanged.
  it("handles chargeback (-3) without auto-restocking and pending (0) without mutating order state", async () => {
    const { POST } = await import("@/app/api/payments/payhere/notify/route");

    mocks.orderFindUnique.mockResolvedValueOnce(makePayHereOrder({ status: "SHIPPED", paymentStatus: "PAID" }));
    mocks.orderUpdateMany.mockResolvedValueOnce({ count: 1 });
    const chargeback = await POST(
      formNotifyRequest({
        merchant_id: TEST_MERCHANT_ID,
        order_id: "LUM-20270102-11223344",
        payhere_amount: "10400.00",
        payhere_currency: "LKR",
        status_code: "-3",
        md5sig: signNotifyPayload({
          merchant_id: TEST_MERCHANT_ID,
          order_id: "LUM-20270102-11223344",
          payhere_amount: "10400.00",
          payhere_currency: "LKR",
          status_code: "-3",
        }),
      }),
    );
    expect(chargeback.status).toBe(200);
    expect((await chargeback.json()).data).toMatchObject({ received: true, outcome: "CHARGEDBACK" });
    expect(mocks.variantUpdateMany).not.toHaveBeenCalled();

    mocks.orderFindUnique.mockResolvedValueOnce(makePayHereOrder());
    const pending = await POST(
      formNotifyRequest({
        merchant_id: TEST_MERCHANT_ID,
        order_id: "LUM-20270102-11223344",
        payhere_amount: "10400.00",
        payhere_currency: "LKR",
        status_code: "0",
        md5sig: signNotifyPayload({
          merchant_id: TEST_MERCHANT_ID,
          order_id: "LUM-20270102-11223344",
          payhere_amount: "10400.00",
          payhere_currency: "LKR",
          status_code: "0",
        }),
      }),
    );
    expect(pending.status).toBe(200);
    expect((await pending.json()).data).toMatchObject({ received: true, outcome: "PENDING" });
    expect(mocks.orderUpdateMany).toHaveBeenCalledTimes(1);
    expect(mocks.variantUpdateMany).not.toHaveBeenCalled();
  });
});

describe("Module 4B-2B static security and privacy invariants", () => {
  // This static scan guarantees PAYHERE_MERCHANT_SECRET is never referenced in client components and zero IP/User-Agent tracking exists.
  it("contains zero PAYHERE_MERCHANT_SECRET references in client files and zero IP or User-Agent tracking in PayHere backend files", () => {
    const srcFiles = walkFiles(resolve(process.cwd(), "src")).filter((file) => /\.(ts|tsx)$/.test(file));
    for (const file of srcFiles) {
      const source = readFileSync(file, "utf8");
      const trimmedStart = source.trimStart();
      if (trimmedStart.startsWith('"use client"') || trimmedStart.startsWith("'use client'")) {
        expect(source.includes("PAYHERE_MERCHANT_SECRET"), `${file} must never reference PAYHERE_MERCHANT_SECRET`).toBe(false);
        expect(source.includes("@/lib/payhere"), `${file} must never import server-only payhere helper`).toBe(false);
      }
    }

    const backendFiles = [
      "src/lib/env.ts",
      "src/lib/payhere.ts",
      "src/server/validations/payhere.ts",
      "src/server/orders.ts",
      "src/app/api/orders/route.ts",
      "src/app/api/payments/payhere/notify/route.ts",
    ];
    const forbidden = /x-forwarded-for|x-real-ip|user-agent|req\.ip|\$queryRawUnsafe|localStorage/i;
    for (const file of backendFiles) {
      const source = readFileSync(resolve(process.cwd(), file), "utf8");
      expect(forbidden.test(source), `${file} contains forbidden privacy or security pattern`).toBe(false);
    }
  });
});
