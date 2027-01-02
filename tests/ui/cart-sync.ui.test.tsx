// This suite verifies CartProvider auth transitions, DB clearCart error handling, cross-tab sync, and safe /login redirects.
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LoginPage from "@/app/(auth)/login/page";
import { CustomerAuthModalProvider, useCustomerAuthModal } from "@/components/auth/CustomerAuthModalContext";
import { CartProvider, useCart } from "@/components/cart/CartProvider";
import { CART_STORAGE_KEY, type ResolvedCart, type ValidatedCartItem } from "@/lib/cart";

// This hoisted navigation mock captures push and refresh calls from login and auth modal flows.
const navigation = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => navigation,
  usePathname: () => "/login",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

// This factory builds a minimal valid server-resolved cart line item for test responses.
function makeItem(variantId: string, quantity: number, unitPriceLkr = 4500): ValidatedCartItem {
  return {
    variantId,
    productId: `prod_${variantId}`,
    slug: `product-${variantId}`,
    name: `Item ${variantId}`,
    category: "TSHIRTS",
    gender: "UNISEX",
    image: "/images/products/adults-plain-cotton-tshirt-2-pack-teal.jpg",
    size: "M",
    sku: `SKU-${variantId}`,
    unitPriceLkr,
    requestedQuantity: quantity,
    quantity,
    availableStock: 10,
    lineTotalLkr: unitPriceLkr * quantity,
    status: "OK",
    isValid: true,
    issue: null,
  };
}

// This helper wraps validated line items into an authoritative ResolvedCart summary.
function makeResolvedCart(items: ValidatedCartItem[]): ResolvedCart {
  const itemCount = items.reduce((sum, entry) => sum + entry.quantity, 0);
  const subtotalLkr = items.reduce((sum, entry) => sum + entry.lineTotalLkr, 0);
  return {
    items,
    itemCount,
    subtotalLkr,
    shippingLkr: 0,
    totalLkr: subtotalLkr,
    isValid: true,
    hasIssues: false,
  };
}

// This helper creates a JSON Response-like stub for global fetch mocks.
function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

// This harness exposes CartProvider and CustomerAuthModal state for deterministic UI assertions.
function CartSyncHarness() {
  const { mode, itemCount, cart, error, clearCart } = useCart();
  const { markAuthenticated } = useCustomerAuthModal();

  return (
    <div>
      <p data-testid="cart-mode">{mode}</p>
      <p data-testid="cart-count">{itemCount}</p>
      <p data-testid="cart-total">{cart.totalLkr}</p>
      {error ? <p role="alert">{error}</p> : null}
      <button
        type="button"
        onClick={() =>
          markAuthenticated({ id: "cust_1", name: "Nadia", email: "nadia@example.com", role: "CUSTOMER" })
        }
      >
        Simulate Login
      </button>
      <button type="button" onClick={() => void clearCart()}>
        Clear Cart
      </button>
    </div>
  );
}

// This setup resets mocks, localStorage, and browser URL between independent UI tests.
beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  window.history.replaceState({}, "", "/login");
});

describe("CartProvider auth merge, clearCart errors, and cross-tab sync", () => {
  // This case verifies transitioning guest -> authenticated merges localStorage items into PUT /api/cart/items and reloads GET /api/cart.
  it("merges guest localStorage items into PUT /api/cart/items on login and loads GET /api/cart", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(
      CART_STORAGE_KEY,
      JSON.stringify([{ variantId: "var_guest_1", quantity: 2 }]),
    );

    let signedIn = false;
    const mergedDbItems: ValidatedCartItem[] = [];

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url === "/api/cart" && method === "GET") {
        if (!signedIn) {
          return jsonResponse({ success: true, data: { ...makeResolvedCart([]), source: "guest" } });
        }
        return jsonResponse({ success: true, data: { ...makeResolvedCart(mergedDbItems), source: "database" } });
      }
      if (url === "/api/cart/validate" && method === "POST") {
        const payload = JSON.parse(String(init?.body ?? "{}")) as { items: Array<{ variantId: string; quantity: number }> };
        return jsonResponse({
          success: true,
          data: makeResolvedCart(payload.items.map((entry) => makeItem(entry.variantId, entry.quantity))),
        });
      }
      if (url === "/api/cart/items" && method === "PUT") {
        const payload = JSON.parse(String(init?.body ?? "{}")) as { variantId: string; quantity: number };
        mergedDbItems.push(makeItem(payload.variantId, payload.quantity));
        return jsonResponse({
          success: true,
          data: { ...makeResolvedCart(mergedDbItems), source: "database" },
        });
      }
      return jsonResponse({ success: false }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <CustomerAuthModalProvider initialUser={null}>
        <CartProvider>
          <CartSyncHarness />
        </CartProvider>
      </CustomerAuthModalProvider>,
    );

    // Wait for initial guest hydration and server validation.
    await waitFor(() => expect(screen.getByTestId("cart-count")).toHaveTextContent("2"));
    expect(screen.getByTestId("cart-mode")).toHaveTextContent("guest");

    // Trigger authenticated transition and verify merge + DB reload + storage cleanup.
    signedIn = true;
    await user.click(screen.getByRole("button", { name: "Simulate Login" }));

    await waitFor(() => expect(screen.getByTestId("cart-mode")).toHaveTextContent("database"));
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/cart/items",
      expect.objectContaining({
        method: "PUT",
        body: JSON.stringify({ variantId: "var_guest_1", quantity: 2 }),
      }),
    );
    expect(screen.getByTestId("cart-count")).toHaveTextContent("2");
    expect(window.localStorage.getItem(CART_STORAGE_KEY)).toBeNull();
  });

  // This case verifies database clearCart() retains failed items and surfaces an error when DELETE returns 500.
  it("keeps state and shows an error when a database DELETE returns 500 during clearCart", async () => {
    const user = userEvent.setup();
    const dbItem = makeItem("var_db_fail", 2, 5000);

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url === "/api/cart" && method === "GET") {
        return jsonResponse({ success: true, data: { ...makeResolvedCart([dbItem]), source: "database" } });
      }
      if (url === "/api/cart/items/var_db_fail" && method === "DELETE") {
        return jsonResponse({ success: false, error: { message: "Database error" } }, 500);
      }
      return jsonResponse({ success: false }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <CustomerAuthModalProvider initialUser={{ id: "cust_1", name: "Nadia", email: "nadia@example.com", role: "CUSTOMER" }}>
        <CartProvider>
          <CartSyncHarness />
        </CartProvider>
      </CustomerAuthModalProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("cart-mode")).toHaveTextContent("database"));
    expect(screen.getByTestId("cart-count")).toHaveTextContent("2");

    await user.click(screen.getByRole("button", { name: "Clear Cart" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(/Unable to clear/i);
    expect(screen.getByTestId("cart-count")).toHaveTextContent("2");
    expect(screen.getByTestId("cart-total")).toHaveTextContent("10000");
  });

  // This case verifies guest cross-tab storage events re-sync and re-validate cart counts from localStorage.
  it("synchronizes guest cart state and count when another tab fires a storage event", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";
      if (url === "/api/cart" && method === "GET") {
        return jsonResponse({ success: true, data: { ...makeResolvedCart([]), source: "guest" } });
      }
      if (url === "/api/cart/validate" && method === "POST") {
        const payload = JSON.parse(String(init?.body ?? "{}")) as { items: Array<{ variantId: string; quantity: number }> };
        return jsonResponse({
          success: true,
          data: makeResolvedCart(payload.items.map((entry) => makeItem(entry.variantId, entry.quantity, 3000))),
        });
      }
      return jsonResponse({ success: false }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <CustomerAuthModalProvider initialUser={null}>
        <CartProvider>
          <CartSyncHarness />
        </CartProvider>
      </CustomerAuthModalProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("cart-mode")).toHaveTextContent("guest"));
    expect(screen.getByTestId("cart-count")).toHaveTextContent("0");
    // Server-seeded guest mounts with empty carts skip redundant GET /api/cart probes completely.
    expect(fetchMock).not.toHaveBeenCalledWith("/api/cart", expect.anything());

    // Simulate another tab writing guest cart items to localStorage and dispatching a StorageEvent.
    const nextValue = JSON.stringify([{ variantId: "var_tab_2", quantity: 3 }]);
    window.localStorage.setItem(CART_STORAGE_KEY, nextValue);
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: CART_STORAGE_KEY, newValue: nextValue }));
    });

    await waitFor(() => expect(screen.getByTestId("cart-count")).toHaveTextContent("3"));
    expect(screen.getByTestId("cart-total")).toHaveTextContent("9000");
  });
});

describe("LoginPage safe ?next= redirect handling", () => {
  // This case verifies /login follows a valid relative ?next=/checkout target and calls router.refresh().
  it("redirects to a validated relative ?next=/checkout path after login", async () => {
    const user = userEvent.setup();
    window.history.replaceState({}, "", "/login?next=/checkout");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        jsonResponse({ success: true, data: { id: "cust_1", name: "Nadia", email: "nadia@example.com", role: "CUSTOMER" } }),
      ),
    );

    render(
      <CustomerAuthModalProvider initialUser={null}>
        <LoginPage />
      </CustomerAuthModalProvider>,
    );

    await user.type(screen.getByLabelText("Email"), "nadia@example.com");
    await user.type(screen.getByLabelText("Password"), "StrongPass1!");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith("/checkout"));
    expect(navigation.refresh).toHaveBeenCalled();
  });

  // This case rejects protocol-relative open redirects like ?next=//evil.com and falls back to /account.
  it("rejects unsafe ?next=//evil.com redirects and falls back to /account", async () => {
    const user = userEvent.setup();
    window.history.replaceState({}, "", "/login?next=//evil.com");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValueOnce(
        jsonResponse({ success: true, data: { id: "cust_1", name: "Nadia", email: "nadia@example.com", role: "CUSTOMER" } }),
      ),
    );

    render(
      <CustomerAuthModalProvider initialUser={null}>
        <LoginPage />
      </CustomerAuthModalProvider>,
    );

    await user.type(screen.getByLabelText("Email"), "nadia@example.com");
    await user.type(screen.getByLabelText("Password"), "StrongPass1!");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => expect(navigation.push).toHaveBeenCalledWith("/account"));
  });
});
