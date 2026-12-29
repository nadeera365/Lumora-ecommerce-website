// This suite verifies the blurred-backdrop CustomerAuthModal, Header trigger, tab switching, and login flow.
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CustomerAuthModalProvider } from "@/components/auth/CustomerAuthModalContext";
import { Header } from "@/components/layout/Header";

// This hoisted router mock captures refresh and push calls triggered by the auth modal.
const navigation = vi.hoisted(() => ({ push: vi.fn(), refresh: vi.fn(), pathname: "/" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: navigation.push, replace: vi.fn(), refresh: navigation.refresh }),
  usePathname: () => navigation.pathname,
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

// This setup clears mocks and browser storage before each test case.
beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
});

describe("CustomerAuthModal and Header account trigger", () => {
  // This case verifies opening from Header, tab switching, Escape/backdrop dismissal, and login submission.
  it("opens from Header when logged out, switches tabs, closes on Escape/backdrop, and logs in cleanly", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/auth/me") {
        return jsonResponse({ success: false, error: { message: "Authentication required." } }, 401);
      }
      if (url === "/api/auth/login" && init?.method === "POST") {
        return jsonResponse({
          success: true,
          data: { id: "cust_1", name: "Nadia", email: "nadia@example.com", role: "CUSTOMER" },
        });
      }
      return jsonResponse({ success: false }, 404);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(
      <CustomerAuthModalProvider>
        <Header />
      </CustomerAuthModalProvider>,
    );

    // Clicking Login in Header when logged out opens the modal over the current page.
    await user.click(screen.getByRole("button", { name: "Login" }));
    expect(await screen.findByRole("dialog")).toBeVisible();
    expect(screen.getByRole("heading", { name: "WELCOME BACK" })).toBeVisible();

    // Toggling to Create Account tab updates the heading and renders registration fields.
    await user.click(screen.getByRole("tab", { name: "Create Account" }));
    expect(screen.getByRole("heading", { name: "CREATE ACCOUNT" })).toBeVisible();
    expect(screen.getByLabelText("Full name")).toBeVisible();
    expect(screen.getByLabelText("Confirm password")).toBeVisible();

    // Pressing Escape closes the modal cleanly.
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    // Re-opening and clicking the blurred backdrop also closes the modal cleanly.
    await user.click(screen.getByRole("button", { name: "Login" }));
    const backdrop = await screen.findByTestId("auth-modal-backdrop");
    fireEvent.mouseDown(backdrop);
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    // Re-opening and submitting valid credentials calls POST /api/auth/login, closes modal, and refreshes router.
    await user.click(screen.getByRole("button", { name: "Login" }));
    await user.type(await screen.findByLabelText("Email"), "nadia@example.com");
    await user.type(screen.getByLabelText("Password"), "StrongPass1!");
    await user.click(screen.getByRole("button", { name: "Sign in" }));

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/auth/login",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ email: "nadia@example.com", password: "StrongPass1!" }),
        }),
      );
    });

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(navigation.refresh).toHaveBeenCalledOnce();
    expect(screen.getByRole("link", { name: "Account" })).toHaveAttribute("href", "/account");
    expect(window.localStorage.length).toBe(0);
  });

  // This case verifies an already signed-in customer sees the direct /account link in Header.
  it("renders direct /account navigation when GET /api/auth/me confirms an active session", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        jsonResponse({ success: true, data: { id: "cust_2", name: "Amina", role: "CUSTOMER" } }),
      ),
    );

    render(
      <CustomerAuthModalProvider>
        <Header />
      </CustomerAuthModalProvider>,
    );

    expect(await screen.findByRole("link", { name: "Account" })).toHaveAttribute("href", "/account");
  });

  // This case confirms server-seeded initialUser={null} skips firing an unauthenticated /api/auth/me request on mount.
  it("skips GET /api/auth/me on mount when initialUser is explicitly null", () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    render(
      <CustomerAuthModalProvider initialUser={null}>
        <Header />
      </CustomerAuthModalProvider>,
    );

    expect(screen.getByRole("button", { name: "Login" })).toBeVisible();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
