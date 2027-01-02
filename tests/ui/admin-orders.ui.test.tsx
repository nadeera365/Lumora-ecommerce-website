// This suite verifies AdminOrdersClient pagination, filtering, detail inspection, status transitions, and AdminShell nav labels.
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminOrdersClient } from "@/components/admin/AdminOrdersClient";
import { AdminShell } from "@/components/layout/AdminShell";
import { formatLkr } from "@/lib/currency";
import type { ClientOrder } from "@/lib/order-ui";

// This hoisted navigation mock isolates Next.js App Router hooks in jsdom tests.
const routerPush = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: routerPush, replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/admin/orders",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

// This helper builds a Response-like JSON stub for mocked fetch calls.
function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

// This fixture factory constructs serialized admin order payloads matching GET /api/admin/orders.
function makeOrder(overrides: Partial<ClientOrder> = {}): ClientOrder {
  return {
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
    ...overrides,
  };
}

// This setup clears mocks before each admin orders UI test.
beforeEach(() => {
  vi.clearAllMocks();
});

describe("AdminOrdersClient", () => {
  // This case verifies paginated order rendering with whole-LKR totals, badges, and Next/Prev navigation.
  it("renders paginated orders with whole-LKR totals, badges, and bounded Prev/Next pagination", async () => {
    const user = userEvent.setup();
    const page1Order = makeOrder();
    const page2Order = makeOrder({
      id: "ord_2",
      orderNo: "LUM-20261229-EF56GH78",
      customerName: "Kasun Silva",
      email: "kasun@example.com",
      status: "SHIPPED",
      paymentMethod: "PAYHERE",
      paymentStatus: "PAID",
      subtotalLkr: 6500,
      totalLkr: 6500,
      items: [
        {
          id: "oi_2",
          productId: "prod_shirt",
          variantId: "var_shirt_l",
          name: "Linen Overshirt",
          size: "L",
          priceLkr: 6500,
          quantity: 1,
          lineTotalLkr: 6500,
        },
      ],
    });

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/admin/orders?page=1&pageSize=10") {
        return jsonResponse({
          success: true,
          data: { items: [page1Order], page: 1, pageSize: 10, total: 12 },
        });
      }
      if (url === "/api/admin/orders?page=2&pageSize=10") {
        return jsonResponse({
          success: true,
          data: { items: [page2Order], page: 2, pageSize: 10, total: 12 },
        });
      }
      return jsonResponse({ success: false, error: { code: "NOT_FOUND", message: "Not found." } }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<AdminOrdersClient />);

    const row = await screen.findByTestId("admin-order-row-LUM-20261229-AB12CD34");
    expect(within(row).getByText("Nadia Perera")).toBeVisible();
    expect(within(row).getByText("PENDING")).toBeVisible();
    expect(within(row).getByText("UNPAID")).toBeVisible();
    expect(within(row).getByText("Cash on Delivery (COD)")).toBeVisible();
    expect(within(row).getByText("2 items")).toBeVisible();
    expect(within(row).getByText(formatLkr(9000))).toBeVisible();
    expect(screen.getByText("Page 1 of 2")).toBeVisible();
    expect(screen.getByRole("button", { name: "Prev" })).toBeDisabled();

    // Advance to page 2 and verify server query and updated badges/totals.
    await user.click(screen.getByRole("button", { name: "Next" }));
    const row2 = await screen.findByTestId("admin-order-row-LUM-20261229-EF56GH78");
    expect(within(row2).getByText("Kasun Silva")).toBeVisible();
    expect(within(row2).getByText("SHIPPED")).toBeVisible();
    expect(within(row2).getByText("PAID")).toBeVisible();
    expect(within(row2).getByText("1 item")).toBeVisible();
    expect(within(row2).getByText(formatLkr(6500))).toBeVisible();
    expect(screen.getByText("Page 2 of 2")).toBeVisible();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });

  // This case verifies filtering by order status sends the supported query parameter to GET /api/admin/orders.
  it("filters orders by status via GET /api/admin/orders", async () => {
    const user = userEvent.setup();
    const pendingOrder = makeOrder({ id: "ord_1", orderNo: "LUM-20261229-PEND0001", status: "PENDING" });
    const shippedOrder = makeOrder({ id: "ord_2", orderNo: "LUM-20261229-SHIP0002", status: "SHIPPED" });

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === "/api/admin/orders?page=1&pageSize=10") {
        return jsonResponse({
          success: true,
          data: { items: [pendingOrder], page: 1, pageSize: 10, total: 1 },
        });
      }
      if (url === "/api/admin/orders?page=1&pageSize=10&status=SHIPPED") {
        return jsonResponse({
          success: true,
          data: { items: [shippedOrder], page: 1, pageSize: 10, total: 1 },
        });
      }
      return jsonResponse({ success: false }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<AdminOrdersClient />);
    expect(await screen.findByTestId("admin-order-row-LUM-20261229-PEND0001")).toBeVisible();

    await user.selectOptions(screen.getByLabelText("Order status"), "SHIPPED");
    expect(await screen.findByTestId("admin-order-row-LUM-20261229-SHIP0002")).toBeVisible();
    expect(fetchMock).toHaveBeenCalledWith("/api/admin/orders?page=1&pageSize=10&status=SHIPPED", {
      method: "GET",
    });
  });

  // This case verifies opening the detail modal via GET /api/admin/orders/[id], disabling invalid jumps, and submitting a valid transition.
  it("opens detail modal via GET /api/admin/orders/[id], disables invalid jumps, and submits a valid status update", async () => {
    const user = userEvent.setup();
    const initialOrder = makeOrder();
    const updatedOrder = makeOrder({ status: "PROCESSING" });

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/admin/orders?page=1&pageSize=10") {
        return jsonResponse({
          success: true,
          data: { items: [initialOrder], page: 1, pageSize: 10, total: 1 },
        });
      }
      if (url === "/api/admin/orders/ord_1" && (!init?.method || init.method === "GET")) {
        return jsonResponse({ success: true, data: initialOrder });
      }
      if (url === "/api/admin/orders/ord_1/status" && init?.method === "PUT") {
        return jsonResponse({ success: true, data: updatedOrder });
      }
      return jsonResponse({ success: false }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<AdminOrdersClient />);
    const manageButton = await screen.findByRole("button", { name: "Manage order LUM-20261229-AB12CD34" });
    await user.click(manageButton);

    const dialog = await screen.findByRole("dialog", { name: "Order LUM-20261229-AB12CD34" });
    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith("/api/admin/orders/ord_1", { method: "GET" }),
    );
    expect(within(dialog).getByText("42 Galle Road, Colombo 03, Colombo")).toBeVisible();
    expect(within(dialog).getByText("Cotton Tee")).toBeVisible();

    // Invalid jumps from PENDING (SHIPPED and DELIVERED) are disabled in the transition select.
    expect(within(dialog).getByRole("option", { name: "SHIPPED" })).toBeDisabled();
    expect(within(dialog).getByRole("option", { name: "DELIVERED" })).toBeDisabled();
    expect(within(dialog).getByRole("option", { name: "PROCESSING" })).toBeEnabled();

    await user.selectOptions(within(dialog).getByLabelText("Update order status"), "PROCESSING");
    await user.click(within(dialog).getByRole("button", { name: "Update Status" }));

    await waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/admin/orders/ord_1/status",
        expect.objectContaining({
          method: "PUT",
          body: JSON.stringify({ status: "PROCESSING" }),
        }),
      ),
    );

    expect(within(dialog).getByRole("status")).toHaveTextContent(
      "Order LUM-20261229-AB12CD34 updated to PROCESSING.",
    );
    // Table row updates in place without reloading.
    const updatedRow = screen.getByTestId("admin-order-row-LUM-20261229-AB12CD34");
    expect(within(updatedRow).getByText("PROCESSING")).toBeVisible();
  });

  // This case verifies cancellation requires explicit confirmation and surfaces 400 and 409 API errors cleanly.
  it("requires confirmation before cancelling and surfaces 400 and 409 API errors safely", async () => {
    const user = userEvent.setup();
    const initialOrder = makeOrder();
    let statusCallCount = 0;

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/admin/orders?page=1&pageSize=10") {
        return jsonResponse({
          success: true,
          data: { items: [initialOrder], page: 1, pageSize: 10, total: 1 },
        });
      }
      if (url === "/api/admin/orders/ord_1") {
        return jsonResponse({ success: true, data: initialOrder });
      }
      if (url === "/api/admin/orders/ord_1/status" && init?.method === "PUT") {
        statusCallCount += 1;
        if (statusCallCount === 1) {
          return jsonResponse(
            {
              success: false,
              error: { code: "CONFLICT", message: "Cannot transition order from PENDING to CANCELLED." },
            },
            409,
          );
        }
        return jsonResponse(
          {
            success: false,
            error: { code: "VALIDATION_ERROR", message: "Order status update is invalid." },
          },
          400,
        );
      }
      return jsonResponse({ success: false }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<AdminOrdersClient />);
    await user.click(await screen.findByRole("button", { name: "Manage order LUM-20261229-AB12CD34" }));
    const dialog = await screen.findByRole("dialog");

    // Selecting CANCELLED requires confirmation before sending any PUT request.
    await user.selectOptions(within(dialog).getByLabelText("Update order status"), "CANCELLED");
    await user.click(within(dialog).getByRole("button", { name: "Update Status" }));
    expect(within(dialog).getByRole("region", { name: "Confirm order cancellation" })).toBeVisible();
    expect(statusCallCount).toBe(0);

    // Confirming triggers the PUT request and displays the 409 conflict message cleanly.
    await user.click(within(dialog).getByRole("button", { name: "Confirm Cancellation" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "Cannot transition order from PENDING to CANCELLED.",
    );

    // Retrying with a 400 validation error displays the safe validation alert cleanly.
    await user.click(within(dialog).getByRole("button", { name: "Confirm Cancellation" }));
    expect(await within(dialog).findByRole("alert")).toHaveTextContent("Order status update is invalid.");
  });

  // This case verifies EmptyState renders for zero results and Retry recovers from API failures.
  it("renders EmptyState for zero results and supports Retry after API load errors", async () => {
    const user = userEvent.setup();
    let attempt = 0;

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).startsWith("/api/admin/orders")) {
        attempt += 1;
        if (attempt === 1) {
          return jsonResponse(
            { success: false, error: { code: "INTERNAL_ERROR", message: "Unable to load admin orders." } },
            500,
          );
        }
        return jsonResponse({
          success: true,
          data: { items: [], page: 1, pageSize: 10, total: 0 },
        });
      }
      return jsonResponse({ success: false }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<AdminOrdersClient />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Unable to load admin orders.");

    // Clicking Retry reloads and renders the EmptyState when zero orders exist.
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(await screen.findByText("No orders yet")).toBeVisible();
  });
});

describe("AdminShell accessibility", () => {
  // This case verifies mobile icon-only navigation links expose explicit aria-label attributes.
  it("renders explicit aria-label attributes on admin navigation links including Orders", () => {
    render(
      <AdminShell adminName="Admin User" adminEmail="admin@lumora.lk">
        <div>Content</div>
      </AdminShell>,
    );

    const ordersLink = screen.getByRole("link", { name: "Orders" });
    expect(ordersLink).toHaveAttribute("href", "/admin/orders");
    expect(ordersLink).toHaveAttribute("aria-label", "Orders");
    expect(screen.getByRole("link", { name: "Dashboard" })).toHaveAttribute("aria-label", "Dashboard");
    expect(screen.getByRole("link", { name: "Products" })).toHaveAttribute("aria-label", "Products");
  });
});
