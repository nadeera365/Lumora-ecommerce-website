// This suite tests CartProvider, Header badge sync, ProductDetailClient Add-to-Cart, and CartClient flows.
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CartClient } from "@/components/cart/CartClient";
import { CartProvider } from "@/components/cart/CartProvider";
import { Header } from "@/components/layout/Header";
import { ProductDetailClient, type ProductDetail } from "@/components/shop/ProductDetailClient";
import { CART_STORAGE_KEY, type ResolvedCart, type ValidatedCartItem } from "@/lib/cart";
import { formatLkr } from "@/lib/currency";

// This mock provides deterministic Next.js navigation, Link, and customer auth modal state in jsdom.
const routerPush = vi.hoisted(() => vi.fn());
const openAuthModalMock = vi.hoisted(() => vi.fn());
const authModalState = vi.hoisted<{
  current: {
    isOpen: boolean;
    mode: "login" | "register";
    user: { id: string; name: string; email: string; role: "CUSTOMER" | "ADMIN" } | null;
    isAuthenticated: boolean;
    openAuthModal: ReturnType<typeof vi.fn>;
    closeAuthModal: ReturnType<typeof vi.fn>;
    setMode: ReturnType<typeof vi.fn>;
    markAuthenticated: ReturnType<typeof vi.fn>;
    refreshSession: ReturnType<typeof vi.fn>;
  } | null;
}>(() => ({ current: null }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: routerPush, replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/cart",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));
vi.mock("@/components/auth/CustomerAuthModalContext", () => ({
  useOptionalCustomerAuthModal: () => authModalState.current,
}));

// This fixture defines a clothing product with limited stock for Add-to-Cart testing.
const sampleProduct: ProductDetail = {
  id: "prod_1",
  slug: "linen-overshirt",
  name: "Linen Overshirt",
  description: "Breathable woven linen overshirt.",
  category: "SHIRTS",
  gender: "MEN",
  image: "/images/products/linen-overshirt.jpg",
  images: ["/images/products/linen-overshirt.jpg"],
  priceLkr: 6500,
  variants: [
    { id: "var_m", size: "M", stock: 2, priceLkr: 6500 },
    { id: "var_l", size: "L", stock: 0, priceLkr: 6500 },
  ],
};

// This factory builds a server-validated cart line item for mocked API responses.
function makeValidatedItem(overrides: Partial<ValidatedCartItem> = {}): ValidatedCartItem {
  const unitPriceLkr = overrides.unitPriceLkr ?? 4500;
  const quantity = overrides.quantity ?? 1;
  return {
    variantId: "var_tee_s",
    productId: "prod_tee",
    slug: "cotton-tee",
    name: "Cotton Tee",
    category: "TSHIRTS",
    gender: "UNISEX",
    image: "/images/products/cotton-tee.jpg",
    size: "S",
    sku: "TEE-S",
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

// This helper builds a complete server-resolved cart summary from validated line items.
function makeResolvedCart(items: ValidatedCartItem[]): ResolvedCart {
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const subtotalLkr = items.reduce((sum, item) => sum + item.lineTotalLkr, 0);
  const isValid = items.every((item) => item.isValid);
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

// This helper creates a JSON Response-like mock object for global fetch stubs.
function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

// This setup clears browser storage and mocks before each independent UI test.
beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  authModalState.current = null;
});

describe("ProductDetailClient + CartProvider + Header integration", () => {
  // This case verifies adding a size updates the Header badge, shows a /cart link, and enforces stock limits.
  it("updates Header cart badge, shows /cart confirmation, and prevents exceeding stock", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/cart") {
        return jsonResponse({ success: true, data: { ...makeResolvedCart([]), source: "guest" } });
      }
      if (url === "/api/cart/validate") {
        const payload = JSON.parse(String(init?.body ?? "{}")) as { items: Array<{ variantId: string; quantity: number }> };
        const qty = payload.items.find((entry) => entry.variantId === "var_m")?.quantity ?? 0;
        const resolved = makeResolvedCart([
          makeValidatedItem({
            variantId: "var_m",
            productId: sampleProduct.id,
            slug: sampleProduct.slug,
            name: sampleProduct.name,
            category: "SHIRTS",
            gender: "MEN",
            size: "M",
            unitPriceLkr: 6500,
            requestedQuantity: qty,
            quantity: Math.min(qty, 2),
            availableStock: 2,
          }),
        ]);
        return jsonResponse({ success: true, data: resolved });
      }
      return jsonResponse({ success: false, error: { message: "Unexpected endpoint" } }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <CartProvider>
        <Header />
        <ProductDetailClient product={sampleProduct} />
      </CartProvider>,
    );

    // Initially no size is selected so Add to Cart is disabled.
    const addButton = screen.getByRole("button", { name: "Add to Cart" });
    expect(addButton).toBeDisabled();

    // Select size M (stock = 2), increment quantity to 2, and add to cart.
    await user.click(screen.getByRole("button", { name: "M" }));
    await user.click(screen.getByRole("button", { name: "Increase quantity" }));
    expect(screen.getByRole("button", { name: "Increase quantity" })).toBeDisabled();

    await user.click(addButton);

    // Header badge reflects live validated item count and confirmation links directly to /cart.
    await waitFor(() => {
      expect(screen.getByTestId("header-cart-badge")).toHaveTextContent("2");
    });
    expect(screen.getByText(/Added 2 × Linen Overshirt \(M\) to your cart\./i)).toBeVisible();
    const cartLinks = screen.getAllByRole("link", { name: /View cart/i });
    expect(cartLinks[0]).toHaveAttribute("href", "/cart");

    // Combined cart quantity now equals stock (2), so adding more is prevented.
    expect(screen.getByRole("button", { name: "Max Stock in Cart" })).toBeDisabled();
  });
});

describe("CartClient interactive flows", () => {
  // This case verifies server-computed whole-LKR prices, free shipping, quantity updates, and removal.
  it("renders server-computed whole-LKR prices, updates quantity, and removes items", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify([{ variantId: "var_tee_s", quantity: 2 }]));

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/cart") {
        return jsonResponse({ success: false, error: { message: "Unauthorized" } }, 401);
      }
      if (url === "/api/cart/validate") {
        const payload = JSON.parse(String(init?.body ?? "{}")) as { items: Array<{ variantId: string; quantity: number }> };
        if (payload.items.length === 0) {
          return jsonResponse({ success: true, data: makeResolvedCart([]) });
        }
        const entry = payload.items[0];
        return jsonResponse({
          success: true,
          data: makeResolvedCart([
            makeValidatedItem({
              variantId: entry.variantId,
              unitPriceLkr: 4500,
              quantity: entry.quantity,
              requestedQuantity: entry.quantity,
              availableStock: 5,
            }),
          ]),
        });
      }
      return jsonResponse({ success: false }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <CartProvider>
        <CartClient />
      </CartProvider>,
    );

    // Server-computed whole-LKR unit price, line total, subtotal, free shipping, and total render accurately.
    expect(await screen.findByRole("link", { name: "Cotton Tee" })).toHaveAttribute("href", "/product/cotton-tee");
    expect(screen.getByText(`${formatLkr(4500)} each`)).toBeVisible();
    expect(screen.getAllByText(formatLkr(9000)).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(`Free (${formatLkr(0)})`)).toBeVisible();

    // Increasing quantity triggers server re-validation and updates whole-LKR totals.
    await user.click(screen.getByRole("button", { name: "Increase quantity for Cotton Tee" }));
    await waitFor(() => {
      expect(screen.getAllByText(formatLkr(13500)).length).toBeGreaterThanOrEqual(2);
    });

    // Removing the item empties the cart and renders EmptyState linking to /shop.
    await user.click(screen.getByRole("button", { name: "Remove Cotton Tee" }));
    expect(await screen.findByText("Your cart is empty")).toBeVisible();
    expect(screen.getByRole("link", { name: "Continue Shopping" })).toHaveAttribute("href", "/shop");
  });

  // This case verifies OUT_OF_STOCK, INSUFFICIENT_STOCK (Adjust to X), and INACTIVE/MISSING warnings block checkout.
  it("surfaces server status warnings, disables checkout, and supports quick-fix actions", async () => {
    const user = userEvent.setup();
    authModalState.current = {
      isOpen: false,
      mode: "login",
      user: null,
      isAuthenticated: false,
      openAuthModal: openAuthModalMock,
      closeAuthModal: vi.fn(),
      setMode: vi.fn(),
      markAuthenticated: vi.fn(),
      refreshSession: vi.fn(),
    };
    window.localStorage.setItem(
      CART_STORAGE_KEY,
      JSON.stringify([
        { variantId: "var_low", quantity: 5 },
        { variantId: "var_oos", quantity: 1 },
        { variantId: "var_missing", quantity: 1 },
      ]),
    );

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/cart") {
        return jsonResponse({ success: true, data: { ...makeResolvedCart([]), source: "guest" } });
      }
      if (url === "/api/cart/validate") {
        const payload = JSON.parse(String(init?.body ?? "{}")) as { items: Array<{ variantId: string; quantity: number }> };
        const resolvedItems: ValidatedCartItem[] = payload.items.map((entry) => {
          if (entry.variantId === "var_low") {
            const insufficient = entry.quantity > 2;
            const qty = Math.min(entry.quantity, 2);
            return makeValidatedItem({
              variantId: "var_low",
              name: "Oxford Shirt",
              slug: "oxford-shirt",
              size: "M",
              unitPriceLkr: 5000,
              requestedQuantity: entry.quantity,
              quantity: qty,
              availableStock: 2,
              lineTotalLkr: 5000 * qty,
              status: insufficient ? "INSUFFICIENT_STOCK" : "OK",
              isValid: !insufficient,
              issue: insufficient ? "Only 2 left in stock." : null,
            });
          }
          if (entry.variantId === "var_oos") {
            return makeValidatedItem({
              variantId: "var_oos",
              name: "Tailored Chinos",
              slug: "tailored-chinos",
              size: "L",
              unitPriceLkr: 7000,
              requestedQuantity: 1,
              quantity: 0,
              availableStock: 0,
              lineTotalLkr: 0,
              status: "OUT_OF_STOCK",
              isValid: false,
              issue: "This size is currently out of stock.",
            });
          }
          return makeValidatedItem({
            variantId: "var_missing",
            productId: null,
            slug: null,
            name: null,
            category: null,
            gender: null,
            image: null,
            size: null,
            sku: null,
            unitPriceLkr: 0,
            requestedQuantity: 1,
            quantity: 0,
            availableStock: 0,
            lineTotalLkr: 0,
            status: "MISSING",
            isValid: false,
            issue: "This item is no longer available.",
          });
        });
        return jsonResponse({ success: true, data: makeResolvedCart(resolvedItems) });
      }
      return jsonResponse({ success: false }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <CartProvider>
        <CartClient />
      </CartProvider>,
    );

    // All three warning states render clearly and Proceed to Checkout is disabled.
    expect(await screen.findByText(/Only 2 left in stock \(requested 5\)\./i)).toBeVisible();
    expect(screen.getByText("This size is currently out of stock.")).toBeVisible();
    expect(screen.getByText("This item is no longer available.")).toBeVisible();
    expect(screen.getByRole("button", { name: "Proceed to Checkout" })).toBeDisabled();

    // Clicking "Adjust to 2" fixes INSUFFICIENT_STOCK.
    await user.click(screen.getByRole("button", { name: "Adjust to 2" }));
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Adjust to 2" })).not.toBeInTheDocument();
    });

    // Remove the out-of-stock and missing items via their quick-fix buttons.
    const oosCard = screen.getByTestId("cart-item-var_oos");
    await user.click(within(oosCard).getByRole("button", { name: "Remove item" }));
    const missingCard = screen.getByTestId("cart-item-var_missing");
    await user.click(within(missingCard).getByRole("button", { name: "Remove item" }));

    // Once all issues are resolved, Proceed to Checkout becomes enabled and prompts sign-in when logged out.
    const checkoutButton = screen.getByRole("button", { name: "Proceed to Checkout" });
    await waitFor(() => expect(checkoutButton).toBeEnabled());
    await user.click(checkoutButton);
    expect(openAuthModalMock).toHaveBeenCalledWith("login");
    expect(routerPush).not.toHaveBeenCalled();
  });

  // This case verifies logged-out checkout opens the login modal while logged-in valid carts navigate to /checkout.
  it("opens login modal for logged-out checkout clicks and navigates to /checkout when logged in", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify([{ variantId: "var_tee_s", quantity: 1 }]));

    // Logged-out shopper sees inline sign-in guidance and opens login modal instead of pushing /checkout.
    authModalState.current = {
      isOpen: false,
      mode: "login",
      user: null,
      isAuthenticated: false,
      openAuthModal: openAuthModalMock,
      closeAuthModal: vi.fn(),
      setMode: vi.fn(),
      markAuthenticated: vi.fn(),
      refreshSession: vi.fn(),
    };

    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url === "/api/cart") return jsonResponse({ success: true, data: { ...makeResolvedCart([]), source: "guest" } });
        if (url === "/api/cart/validate") return jsonResponse({ success: true, data: makeResolvedCart([makeValidatedItem()]) });
        return jsonResponse({ success: false }, 404);
      }),
    );

    const { unmount } = render(
      <CartProvider>
        <CartClient />
      </CartProvider>,
    );

    expect(await screen.findByText("Sign in required to place an order — your cart items will be saved.")).toBeVisible();
    const guestCheckoutButton = screen.getByRole("button", { name: "Proceed to Checkout" });
    await waitFor(() => expect(guestCheckoutButton).toBeEnabled());
    await user.click(guestCheckoutButton);
    expect(openAuthModalMock).toHaveBeenCalledWith("login");
    expect(routerPush).not.toHaveBeenCalled();
    unmount();

    // Logged-in shopper with a valid cart proceeds directly to /checkout without opening the auth modal.
    vi.clearAllMocks();
    window.localStorage.clear();
    authModalState.current = {
      isOpen: false,
      mode: "login",
      user: { id: "cust_1", name: "Nadia Perera", email: "nadia@example.com", role: "CUSTOMER" },
      isAuthenticated: true,
      openAuthModal: openAuthModalMock,
      closeAuthModal: vi.fn(),
      setMode: vi.fn(),
      markAuthenticated: vi.fn(),
      refreshSession: vi.fn(),
    };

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

    render(
      <CartProvider>
        <CartClient />
      </CartProvider>,
    );

    const authCheckoutButton = await screen.findByRole("button", { name: "Proceed to Checkout" });
    await waitFor(() => expect(authCheckoutButton).toBeEnabled());
    expect(screen.queryByText("Sign in required to place an order — your cart items will be saved.")).not.toBeInTheDocument();
    await user.click(authCheckoutButton);
    expect(routerPush).toHaveBeenCalledWith("/checkout");
    expect(openAuthModalMock).not.toHaveBeenCalled();
  });

  // This case verifies EmptyState renders with a /shop link when the cart has no items.
  it("renders EmptyState linking to /shop when cart is empty", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse({ success: true, data: { ...makeResolvedCart([]), source: "guest" } })),
    );

    render(
      <CartProvider>
        <CartClient />
      </CartProvider>,
    );

    expect(await screen.findByText("Your cart is empty")).toBeVisible();
    expect(screen.getByRole("link", { name: "Continue Shopping" })).toHaveAttribute("href", "/shop");
  });

  // This case verifies a visible error state with Retry recovers cleanly when validation succeeds on retry.
  it("renders a visible error message with Retry button on API failure", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify([{ variantId: "var_tee_s", quantity: 1 }]));

    let validateAttempts = 0;
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/cart") {
        return jsonResponse({ success: true, data: { ...makeResolvedCart([]), source: "guest" } });
      }
      if (url === "/api/cart/validate") {
        validateAttempts += 1;
        if (validateAttempts === 1) {
          return jsonResponse({ success: false, error: { message: "Inventory service unavailable." } }, 500);
        }
        return jsonResponse({ success: true, data: makeResolvedCart([makeValidatedItem()]) });
      }
      return jsonResponse({ success: false }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <CartProvider>
        <CartClient />
      </CartProvider>,
    );

    expect(await screen.findByRole("alert")).toHaveTextContent("Inventory service unavailable.");
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByRole("link", { name: "Cotton Tee" })).toBeVisible();
    expect(validateAttempts).toBe(2);
  });

  // This case verifies authenticated database mode uses PUT /api/cart/items and DELETE /api/cart/items/[variantId].
  it("syncs authenticated carts through PUT /api/cart/items and DELETE /api/cart/items/[variantId]", async () => {
    const user = userEvent.setup();
    let dbQty = 1;

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url === "/api/cart" && method === "GET") {
        const items = dbQty > 0 ? [makeValidatedItem({ variantId: "var_db_1", quantity: dbQty, requestedQuantity: dbQty, availableStock: 4 })] : [];
        return jsonResponse({ success: true, data: { ...makeResolvedCart(items), source: "database" } });
      }
      if (url === "/api/cart/items" && method === "PUT") {
        const payload = JSON.parse(String(init?.body ?? "{}")) as { variantId: string; quantity: number };
        dbQty = payload.quantity;
        const items = [makeValidatedItem({ variantId: payload.variantId, quantity: dbQty, requestedQuantity: dbQty, availableStock: 4 })];
        return jsonResponse({ success: true, data: { ...makeResolvedCart(items), source: "database" } });
      }
      if (url === "/api/cart/items/var_db_1" && method === "DELETE") {
        dbQty = 0;
        return { ok: true, status: 204, json: async () => null };
      }
      return jsonResponse({ success: false }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <CartProvider>
        <CartClient />
      </CartProvider>,
    );

    expect(await screen.findByRole("link", { name: "Cotton Tee" })).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Increase quantity for Cotton Tee" }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/cart/items",
        expect.objectContaining({ method: "PUT", body: JSON.stringify({ variantId: "var_db_1", quantity: 2 }) }),
      );
    });

    await user.click(screen.getByRole("button", { name: "Remove Cotton Tee" }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith("/api/cart/items/var_db_1", expect.objectContaining({ method: "DELETE" }));
    });
    expect(await screen.findByText("Your cart is empty")).toBeVisible();
  });
});
