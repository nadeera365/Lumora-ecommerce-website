// This suite verifies Cart -> Checkout navigation, COD and PayHere CheckoutClient, OrderTrackingClient, and AccountOrdersClient flows.
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CustomerAuthModalProvider } from "@/components/auth/CustomerAuthModalContext";
import { CartClient } from "@/components/cart/CartClient";
import { CartProvider } from "@/components/cart/CartProvider";
import { CheckoutClient } from "@/components/checkout/CheckoutClient";
import { AccountOrdersClient } from "@/components/orders/AccountOrdersClient";
import { OrderTrackingClient } from "@/components/orders/OrderTrackingClient";
import { CART_STORAGE_KEY, type ResolvedCart, type ValidatedCartItem } from "@/lib/cart";
import { formatLkr } from "@/lib/currency";
import type { ClientOrder } from "@/lib/order-ui";

// This hoisted navigation mock captures router.push transitions from CartClient.
const routerPush = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: routerPush, replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/checkout",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

// This helper creates a JSON Response-like stub for global fetch mocks.
function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

// This factory builds a server-validated cart line item for cart and checkout tests.
function makeValidatedItem(overrides: Partial<ValidatedCartItem> = {}): ValidatedCartItem {
  const unitPriceLkr = overrides.unitPriceLkr ?? 4500;
  const quantity = overrides.quantity ?? 2;
  return {
    variantId: "var_tee_m",
    productId: "prod_tee",
    slug: "cotton-tee",
    name: "Cotton Tee",
    category: "TSHIRTS",
    gender: "UNISEX",
    image: "/images/products/adults-plain-cotton-tshirt-2-pack-teal.jpg",
    size: "M",
    sku: "TEE-M",
    unitPriceLkr,
    requestedQuantity: overrides.requestedQuantity ?? quantity,
    quantity,
    availableStock: overrides.availableStock ?? 5,
    lineTotalLkr: overrides.lineTotalLkr ?? unitPriceLkr * quantity,
    status: "OK",
    isValid: true,
    issue: null,
    ...overrides,
  };
}

// This helper builds an authoritative ResolvedCart summary from validated items.
function makeResolvedCart(items: ValidatedCartItem[]): ResolvedCart {
  const itemCount = items.reduce((sum, entry) => sum + entry.quantity, 0);
  const subtotalLkr = items.reduce((sum, entry) => sum + entry.lineTotalLkr, 0);
  const isValid = items.every((entry) => entry.isValid);
  return {
    items,
    itemCount,
    subtotalLkr,
    shippingLkr: 0,
    totalLkr: subtotalLkr,
    isValid,
    hasIssues: !isValid,
  };
}

// This fixture defines a sample serialized order matching Module 4A API responses.
const sampleOrder: ClientOrder = {
  id: "ord_1",
  orderNo: "LUM-20261229-AB12CD34",
  userId: "cust_1",
  customerName: "Nadia Perera",
  email: "nadia@example.com",
  phone: "+94771234567",
  address: "42 Galle Road, Colombo 03",
  city: "Colombo",
  subtotalLkr: 9000,
  shippingLkr: 0,
  totalLkr: 9000,
  status: "PENDING",
  paymentMethod: "COD",
  paymentStatus: "UNPAID",
  createdAt: "2026-12-29T10:00:00.000Z",
  updatedAt: "2026-12-29T10:00:00.000Z",
  items: [
    {
      id: "oi_1",
      productId: "prod_tee",
      variantId: "var_tee_m",
      name: "Cotton Tee",
      size: "M",
      priceLkr: 4500,
      quantity: 2,
      lineTotalLkr: 9000,
    },
  ],
};

// This setup resets mocks and guest storage before each test case.
beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
});

// This teardown removes any temporary PayHere redirect forms appended during jsdom tests.
afterEach(() => {
  document.querySelectorAll("form[data-payhere-redirect-form='true']").forEach((node) => node.remove());
  vi.restoreAllMocks();
});

describe("CartClient checkout navigation gating", () => {
  // This case verifies Proceed to Checkout navigates to /checkout when authenticated & valid and stays disabled when hasIssues is true.
  it("navigates to /checkout when authenticated cart is valid and disables checkout when hasIssues is true", async () => {
    const user = userEvent.setup();

    // Valid authenticated cart enables button and pushes /checkout.
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/cart") {
          return jsonResponse({ success: true, data: { ...makeResolvedCart([makeValidatedItem()]), source: "database" } });
        }
        return jsonResponse({ success: false }, 404);
      }),
    );

    const { unmount } = render(
      <CustomerAuthModalProvider initialUser={{ id: "cust_1", name: "Nadia Perera", email: "nadia@example.com", role: "CUSTOMER" }}>
        <CartProvider>
          <CartClient />
        </CartProvider>
      </CustomerAuthModalProvider>,
    );

    const proceedButton = await screen.findByRole("button", { name: "Proceed to Checkout" });
    await waitFor(() => expect(proceedButton).toBeEnabled());
    await user.click(proceedButton);
    expect(routerPush).toHaveBeenCalledWith("/checkout");
    unmount();

    // Cart with hasIssues disables Proceed to Checkout cleanly.
    routerPush.mockClear();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/cart") {
          return jsonResponse({
            success: true,
            data: {
              ...makeResolvedCart([
                makeValidatedItem({
                  status: "INSUFFICIENT_STOCK",
                  isValid: false,
                  availableStock: 1,
                  requestedQuantity: 2,
                  quantity: 1,
                  lineTotalLkr: 4500,
                  issue: "Only 1 left in stock.",
                }),
              ]),
              source: "database",
            },
          });
        }
        return jsonResponse({ success: false }, 404);
      }),
    );

    render(
      <CustomerAuthModalProvider initialUser={{ id: "cust_1", name: "Nadia Perera", email: "nadia@example.com", role: "CUSTOMER" }}>
        <CartProvider>
          <CartClient />
        </CartProvider>
      </CustomerAuthModalProvider>,
    );

    expect(await screen.findByText(/Only 1 left in stock/i)).toBeVisible();
    expect(screen.getByRole("button", { name: "Proceed to Checkout" })).toBeDisabled();
    expect(routerPush).not.toHaveBeenCalled();
  });
});

describe("CheckoutClient COD submission, conflict handling, and confirmation", () => {
  // This case verifies strict payload shape (zero price/total keys), pending submit disable, and confirmation view.
  it("submits valid COD payload without prices, disables submit during request, and shows confirmation with orderNo", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify([{ variantId: "var_tee_m", quantity: 2 }]));

    const deferredOrder: { resolve: ((value: unknown) => void) | null } = { resolve: null };
    const capturedOrderBodies: Record<string, unknown>[] = [];

    const fetchMock = vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/cart") {
        return Promise.resolve(jsonResponse({ success: true, data: { ...makeResolvedCart([]), source: "guest" } }));
      }
      if (url === "/api/cart/validate") {
        return Promise.resolve(jsonResponse({ success: true, data: makeResolvedCart([makeValidatedItem()]) }));
      }
      if (url === "/api/orders" && init?.method === "POST") {
        capturedOrderBodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
        return new Promise((resolve) => {
          deferredOrder.resolve = resolve;
        });
      }
      return Promise.resolve(jsonResponse({ success: false }, 404));
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <CustomerAuthModalProvider initialUser={{ id: "cust_1", name: "Nadia Perera", email: "nadia@example.com", role: "CUSTOMER" }}>
        <CartProvider>
          <CheckoutClient />
        </CartProvider>
      </CustomerAuthModalProvider>,
    );

    // Wait for pre-filled fields and authoritative whole-LKR summary.
    expect(await screen.findByDisplayValue("Nadia Perera")).toBeVisible();
    expect(screen.getByDisplayValue("nadia@example.com")).toBeVisible();

    await user.type(screen.getByLabelText("Phone number"), "+94771234567");
    await user.type(screen.getByLabelText("Delivery address"), "42 Galle Road, Colombo 03");
    await user.type(screen.getByLabelText("City"), "Colombo");

    const submitButton = screen.getByRole("button", { name: /Place COD Order/i });
    await user.click(submitButton);

    // Button disables immediately while POST /api/orders is pending to prevent duplicate submissions.
    await waitFor(() => expect(submitButton).toBeDisabled());
    expect(capturedOrderBodies).toHaveLength(1);
    expect(capturedOrderBodies[0]).toEqual({
      items: [{ variantId: "var_tee_m", quantity: 2 }],
      customer: {
        name: "Nadia Perera",
        email: "nadia@example.com",
        phone: "+94771234567",
        address: "42 Galle Road, Colombo 03",
        city: "Colombo",
      },
      paymentMethod: "COD",
    });
    expect(capturedOrderBodies[0]).not.toHaveProperty("priceLkr");
    expect(capturedOrderBodies[0]).not.toHaveProperty("subtotalLkr");
    expect(capturedOrderBodies[0]).not.toHaveProperty("totalLkr");

    // Resolve the order response and verify the confirmation view renders orderNo and tracking link.
    deferredOrder.resolve?.(jsonResponse({ success: true, data: sampleOrder }, 201));

    expect(await screen.findByTestId("confirmed-order-no")).toHaveTextContent("LUM-20261229-AB12CD34");
    expect(screen.getAllByText(formatLkr(9000)).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole("link", { name: /Track Order/i })).toHaveAttribute(
      "href",
      "/tracking?orderNo=LUM-20261229-AB12CD34",
    );
  });

  // This case verifies 409 stock conflict responses surface a clear inline alert to the shopper.
  it("displays a clear alert when POST /api/orders returns 409 stock conflict", async () => {
    const user = userEvent.setup();

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url === "/api/cart") {
          return jsonResponse({ success: true, data: { ...makeResolvedCart([makeValidatedItem()]), source: "database" } });
        }
        if (url === "/api/orders" && init?.method === "POST") {
          return jsonResponse(
            { success: false, error: { code: "CONFLICT", message: "Insufficient stock for Cotton Tee (Size M)." } },
            409,
          );
        }
        return jsonResponse({ success: false }, 404);
      }),
    );

    render(
      <CustomerAuthModalProvider initialUser={{ id: "cust_1", name: "Nadia Perera", email: "nadia@example.com", role: "CUSTOMER" }}>
        <CartProvider>
          <CheckoutClient />
        </CartProvider>
      </CustomerAuthModalProvider>,
    );

    expect(await screen.findByDisplayValue("Nadia Perera")).toBeVisible();
    await user.type(screen.getByLabelText("Phone number"), "+94771234567");
    await user.type(screen.getByLabelText("Delivery address"), "42 Galle Road, Colombo 03");
    await user.type(screen.getByLabelText("City"), "Colombo");
    await user.click(screen.getByRole("button", { name: /Place COD Order/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Insufficient stock for Cotton Tee (Size M).");
  });

  // This case verifies a 401 response from POST /api/orders displays a clear sign-in alert and opens the login modal.
  it("opens the login modal and displays a sign-in alert when POST /api/orders returns 401", async () => {
    const user = userEvent.setup();

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url === "/api/cart") {
          return jsonResponse({ success: true, data: { ...makeResolvedCart([makeValidatedItem()]), source: "database" } });
        }
        if (url === "/api/orders" && init?.method === "POST") {
          return jsonResponse(
            { success: false, error: { code: "UNAUTHORIZED", message: "Sign in required to place an order." } },
            401,
          );
        }
        return jsonResponse({ success: false }, 404);
      }),
    );

    render(
      <CustomerAuthModalProvider initialUser={{ id: "cust_1", name: "Nadia Perera", email: "nadia@example.com", role: "CUSTOMER" }}>
        <CartProvider>
          <CheckoutClient />
        </CartProvider>
      </CustomerAuthModalProvider>,
    );

    expect(await screen.findByDisplayValue("Nadia Perera")).toBeVisible();
    await user.type(screen.getByLabelText("Phone number"), "+94771234567");
    await user.type(screen.getByLabelText("Delivery address"), "42 Galle Road, Colombo 03");
    await user.type(screen.getByLabelText("City"), "Colombo");
    await user.click(screen.getByRole("button", { name: /Place COD Order/i }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/Please sign in to place your order/i);
    const dialog = await screen.findByRole("dialog");
    expect(dialog).toBeVisible();
    expect(screen.getByText("WELCOME BACK")).toBeVisible();
    expect(screen.getByRole("tab", { name: "Sign In" })).toHaveAttribute("aria-selected", "true");
  });
});

describe("OrderTrackingClient lookup and error states", () => {
  // This case verifies tracking queries /api/orders/track/[orderNo], renders status/total, and handles 404 safely.
  it("queries /api/orders/track/[orderNo], displays status and total, and shows safe error on 404", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/orders/track/LUM-20261229-AB12CD34") {
        return jsonResponse({
          success: true,
          data: {
            orderNo: "LUM-20261229-AB12CD34",
            status: "SHIPPED",
            paymentStatus: "UNPAID",
            createdAt: "2026-12-29T10:00:00.000Z",
            totalLkr: 9000,
          },
        });
      }
      if (url === "/api/orders/track/LUM-UNKNOWN-0000") {
        return jsonResponse({ success: false, error: { code: "NOT_FOUND", message: "Order was not found." } }, 404);
      }
      return jsonResponse({ success: false }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<OrderTrackingClient />);

    const input = screen.getByLabelText("Order number");
    await user.type(input, "LUM-20261229-AB12CD34");
    await user.click(screen.getByRole("button", { name: "Track Order" }));

    expect(await screen.findByTestId("tracking-result")).toBeVisible();
    expect(screen.getByText("SHIPPED")).toBeVisible();
    expect(screen.getByText("Payment: UNPAID")).toBeVisible();
    expect(screen.getByText(formatLkr(9000))).toBeVisible();

    // Unknown order number surfaces a safe 404 error without crashing.
    await user.clear(input);
    await user.type(input, "LUM-UNKNOWN-0000");
    await user.click(screen.getByRole("button", { name: "Track Order" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("Order was not found.");
    expect(screen.queryByTestId("tracking-result")).not.toBeInTheDocument();
  });
});

describe("AccountOrdersClient order history and empty state", () => {
  // This case verifies customer orders render from GET /api/orders/my and empty history renders EmptyState to /shop.
  it("renders customer orders with detail inspection and shows EmptyState when no orders exist", async () => {
    const user = userEvent.setup();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.startsWith("/api/orders/my")) {
          return jsonResponse({
            success: true,
            data: { items: [sampleOrder], page: 1, pageSize: 10, total: 1 },
          });
        }
        if (url === "/api/orders/ord_1") {
          return jsonResponse({ success: true, data: sampleOrder });
        }
        return jsonResponse({ success: false }, 404);
      }),
    );

    const { unmount } = render(<AccountOrdersClient />);

    expect(await screen.findByTestId("account-order-LUM-20261229-AB12CD34")).toBeVisible();
    expect(screen.getByText("PENDING")).toBeVisible();
    expect(screen.getAllByText(formatLkr(9000)).length).toBeGreaterThanOrEqual(2);

    await user.click(screen.getByRole("button", { name: "View Details" }));
    expect(await screen.findByRole("dialog")).toBeVisible();
    expect(screen.getByText("Order LUM-20261229-AB12CD34")).toBeVisible();
    unmount();

    // Empty order history renders EmptyState linking to /shop.
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input).startsWith("/api/orders/my")) {
          return jsonResponse({ success: true, data: { items: [], page: 1, pageSize: 10, total: 0 } });
        }
        return jsonResponse({ success: false }, 404);
      }),
    );

    render(<AccountOrdersClient />);
    expect(await screen.findByText("No orders yet")).toBeVisible();
    expect(screen.getByRole("link", { name: /Shop Clothing/i })).toHaveAttribute("href", "/shop");
  });
});

describe("Module 4B-2C PayHere Checkout UI and Safe Return/Cancel Views", () => {
  // This fixture defines a server-signed PayHere redirect payload returned on 201 POST /api/orders.
  const signedPayHereResponse = {
    ...sampleOrder,
    id: "ord_ph_ui_1",
    orderNo: "LUM-20270102-11223344",
    paymentMethod: "PAYHERE" as const,
    paymentStatus: "UNPAID" as const,
    payhere: {
      actionUrl: "https://sandbox.payhere.lk/pay/checkout",
      fields: {
        merchant_id: "1211149",
        return_url: "https://lumora.example.lk/tracking?orderNo=LUM-20270102-11223344&payment=return",
        cancel_url: "https://lumora.example.lk/checkout?payment=cancelled&orderNo=LUM-20270102-11223344",
        notify_url: "https://lumora.example.lk/api/payments/payhere/notify",
        order_id: "LUM-20270102-11223344",
        items: "Cotton Tee (M) x2",
        currency: "LKR",
        amount: "9000.00",
        first_name: "Nadia",
        last_name: "Perera",
        email: "nadia@example.com",
        phone: "+94771234567",
        address: "42 Galle Road, Colombo 03",
        city: "Colombo",
        country: "Sri Lanka",
        hash: "AABBCCDDEEFF00112233445566778899",
      },
    },
  };

  // This case verifies payhereEnabled={false} disables PayHere selection and displays the sandbox notice.
  it("keeps PayHere disabled with sandbox notice when payhereEnabled is false", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        if (String(input) === "/api/cart") {
          return jsonResponse({ success: true, data: { ...makeResolvedCart([makeValidatedItem()]), source: "database" } });
        }
        return jsonResponse({ success: false }, 404);
      }),
    );

    render(
      <CustomerAuthModalProvider initialUser={{ id: "cust_1", name: "Nadia Perera", email: "nadia@example.com", role: "CUSTOMER" }}>
        <CartProvider>
          <CheckoutClient payhereEnabled={false} />
        </CartProvider>
      </CustomerAuthModalProvider>,
    );

    const payhereRadio = await screen.findByRole("radio", { name: /PayHere \(Card \/ Bank \/ Wallet\)/i });
    expect(payhereRadio).toBeDisabled();
    expect(screen.getByText(/PayHere sandbox keys are not configured yet — Cash on Delivery is available/i)).toBeVisible();
    expect(screen.getByRole("button", { name: /Place COD Order/i })).toBeEnabled();
  });

  // This case verifies payhereEnabled={true} handles 503 safely and submits the hidden signed POST form on 201.
  it("handles 503 cleanly and submits the server-signed hidden POST form on PayHere 201", async () => {
    const user = userEvent.setup({ delay: null });
    const submitSpy = vi.spyOn(HTMLFormElement.prototype, "submit").mockImplementation(() => {});
    const capturedBodies: Record<string, unknown>[] = [];
    let attempt = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url === "/api/cart") {
          const items = attempt >= 2 ? [] : [makeValidatedItem()];
          return jsonResponse({ success: true, data: { ...makeResolvedCart(items), source: "database" } });
        }
        if (url === "/api/orders" && init?.method === "POST") {
          attempt += 1;
          capturedBodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
          if (attempt === 1) {
            return jsonResponse(
              { success: false, error: { code: "SERVICE_UNAVAILABLE", message: "Online payment service is currently unavailable." } },
              503,
            );
          }
          return jsonResponse({ success: true, data: signedPayHereResponse }, 201);
        }
        return jsonResponse({ success: false }, 404);
      }),
    );

    render(
      <CustomerAuthModalProvider initialUser={{ id: "cust_1", name: "Nadia Perera", email: "nadia@example.com", role: "CUSTOMER" }}>
        <CartProvider>
          <CheckoutClient payhereEnabled />
        </CartProvider>
      </CustomerAuthModalProvider>,
    );

    expect(await screen.findByDisplayValue("Nadia Perera")).toBeVisible();
    await user.type(screen.getByLabelText("Phone number"), "+94771234567");
    await user.type(screen.getByLabelText("Delivery address"), "42 Galle Road, Colombo 03");
    await user.type(screen.getByLabelText("City"), "Colombo");

    const payhereRadio = screen.getByRole("radio", { name: /PayHere \(Card \/ Bank \/ Wallet\)/i });
    expect(payhereRadio).toBeEnabled();
    await user.click(payhereRadio);

    const continueButton = screen.getByRole("button", { name: /Continue to PayHere/i });
    expect(continueButton).toBeEnabled();

    // First submit returns 503: alert shows cleanly and submit re-enables.
    await user.click(continueButton);
    expect(await screen.findByRole("alert")).toHaveTextContent("Online payment service is currently unavailable.");
    await waitFor(() => expect(continueButton).toBeEnabled());
    expect(submitSpy).not.toHaveBeenCalled();

    // Second submit returns 201 with signed PayHere payload and builds/submits the hidden POST form.
    await user.click(continueButton);
    await waitFor(() => expect(submitSpy).toHaveBeenCalledTimes(1));
    expect(await screen.findByTestId("payhere-redirecting")).toHaveTextContent("Redirecting to PayHere...");

    expect(capturedBodies).toHaveLength(2);
    expect(capturedBodies[1]).toEqual({
      items: [{ variantId: "var_tee_m", quantity: 2 }],
      customer: {
        name: "Nadia Perera",
        email: "nadia@example.com",
        phone: "+94771234567",
        address: "42 Galle Road, Colombo 03",
        city: "Colombo",
      },
      paymentMethod: "PAYHERE",
    });
    expect(capturedBodies[1]).not.toHaveProperty("priceLkr");
    expect(capturedBodies[1]).not.toHaveProperty("totalLkr");
    expect(capturedBodies[1]).not.toHaveProperty("hash");

    const redirectForm = document.querySelector("form[data-payhere-redirect-form='true']") as HTMLFormElement | null;
    expect(redirectForm).not.toBeNull();
    expect(redirectForm?.method.toUpperCase()).toBe("POST");
    expect(redirectForm?.action).toBe("https://sandbox.payhere.lk/pay/checkout");

    const hiddenInputs = Array.from(redirectForm?.querySelectorAll("input[type='hidden']") ?? []) as HTMLInputElement[];
    const submittedFields = Object.fromEntries(hiddenInputs.map((input) => [input.name, input.value]));
    expect(submittedFields).toEqual(signedPayHereResponse.payhere.fields);
  });

  // This case verifies return and cancel notices stay honest and never claim verified payment from URL params alone.
  it("renders honest awaiting-confirmation return notice on tracking and calm cancel notice on checkout", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/orders/track/LUM-20270102-11223344") {
          return jsonResponse({
            success: true,
            data: {
              orderNo: "LUM-20270102-11223344",
              status: "PENDING",
              paymentStatus: "UNPAID",
              createdAt: "2027-01-02T05:00:00.000Z",
            },
          });
        }
        if (url === "/api/cart") {
          return jsonResponse({ success: true, data: { ...makeResolvedCart([]), source: "database" } });
        }
        return jsonResponse({ success: false }, 404);
      }),
    );

    const { unmount } = render(
      <OrderTrackingClient initialOrderNo="LUM-20270102-11223344" paymentNotice="return" />,
    );

    const returnNotice = screen.getByTestId("payhere-return-notice");
    expect(returnNotice).toHaveTextContent(
      "Payment submitted — awaiting server confirmation from PayHere. Check live order status below or in your Account.",
    );
    expect(returnNotice.textContent).not.toMatch(/payment verified/i);
    expect(screen.getByRole("link", { name: /Track Order/i })).toHaveAttribute(
      "href",
      "/tracking?orderNo=LUM-20270102-11223344",
    );
    expect(screen.getAllByRole("link", { name: /My Account/i })[0]).toHaveAttribute("href", "/account");
    expect(await screen.findByText("Payment: UNPAID")).toBeVisible();
    unmount();

    render(
      <CustomerAuthModalProvider initialUser={{ id: "cust_1", name: "Nadia Perera", email: "nadia@example.com", role: "CUSTOMER" }}>
        <CartProvider>
          <CheckoutClient payhereEnabled paymentNotice="cancelled" paymentOrderNo="LUM-20270102-11223344" />
        </CartProvider>
      </CustomerAuthModalProvider>,
    );

    const cancelNotice = await screen.findByTestId("payhere-cancel-notice");
    expect(cancelNotice).toHaveTextContent(/cancelled or left incomplete/i);
    expect(cancelNotice.textContent).not.toMatch(/payment verified/i);
    expect(screen.getByRole("link", { name: /Track Order/i })).toHaveAttribute(
      "href",
      "/tracking?orderNo=LUM-20270102-11223344",
    );
    expect(screen.getByRole("link", { name: /My Account/i })).toHaveAttribute("href", "/account");
  });
});
