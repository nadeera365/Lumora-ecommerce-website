// This suite checks customer forms and the administrator password plus TOTP UI flow.
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import LoginPage from "@/app/(auth)/login/page";
import RegisterPage from "@/app/(auth)/register/page";
import AdminLoginPage from "@/app/(public-admin)/admin/login/page";

// This shared router mock captures navigation requested after successful authentication.
const navigation = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => navigation }));
vi.mock("next/link", () => ({ default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => <a href={href} {...props}>{children}</a> }));

// This helper creates a minimal fetch response for the page's JSON API contract.
const jsonResponse = (data: unknown, ok = true) => ({ ok, json: async () => data });

// This setup resets navigation and network mocks before every page interaction test.
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", vi.fn());
});

// This group verifies customer login and registration requests.
describe("Customer auth pages", () => {
  it("submits Customer Login credentials and navigates to the protected account", async () => {
    const user = userEvent.setup();
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ data: { id: "customer-1" } }) as Response);
    render(<LoginPage />);
    await user.type(screen.getByLabelText("Email"), "customer@example.com");
    await user.type(screen.getByLabelText("Password"), "StrongPass1!");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(fetch).toHaveBeenCalledWith("/api/auth/login", expect.objectContaining({ method: "POST", body: JSON.stringify({ email: "customer@example.com", password: "StrongPass1!" }) }));
    expect(navigation.push).toHaveBeenCalledWith("/account");
  });

  // This case checks that registration sends all validated form fields to the API.
  it("submits Customer Register form fields and navigates to the account", async () => {
    const user = userEvent.setup();
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse({ data: { id: "customer-2" } }) as Response);
    render(<RegisterPage />);
    await user.type(screen.getByLabelText("Full name"), "Casey Customer");
    await user.type(screen.getByLabelText("Email"), "casey@example.com");
    await user.type(screen.getByLabelText("Password"), "StrongPass1!");
    await user.type(screen.getByLabelText("Confirm password"), "StrongPass1!");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(fetch).toHaveBeenCalledWith("/api/auth/register", expect.objectContaining({ method: "POST", body: JSON.stringify({ name: "Casey Customer", email: "casey@example.com", password: "StrongPass1!", confirmPassword: "StrongPass1!" }) }));
    expect(navigation.push).toHaveBeenCalledWith("/account");
  });
});

// This group verifies admin password, QR enrollment, and authenticator challenge transitions.
describe("Admin login and two-factor UI", () => {
  it("renders the QR setup step and confirms the six-digit TOTP code", async () => {
    const user = userEvent.setup();
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ data: { requires2faSetup: true, qrDataUrl: "data:image/png;base64,qr", manualKey: "MANUAL-SECRET" } }) as Response)
      .mockResolvedValueOnce(jsonResponse({ data: { role: "ADMIN" } }) as Response);
    render(<AdminLoginPage />);
    await user.type(screen.getByLabelText("Admin email"), "admin@example.com");
    await user.type(screen.getByLabelText("Password"), "StrongPass1!");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByRole("img", { name: "Authenticator enrollment QR code" })).toBeVisible();
    expect(screen.getByText("MANUAL-SECRET")).toBeVisible();
    await user.type(screen.getByLabelText("6-digit authenticator code"), "123456");
    await user.click(screen.getByRole("button", { name: "Enable 2FA and sign in" }));
    expect(fetch).toHaveBeenLastCalledWith("/api/auth/admin/2fa/confirm", expect.objectContaining({ method: "POST", body: JSON.stringify({ totpCode: "123456" }) }));
    expect(navigation.push).toHaveBeenCalledWith("/admin");
  });

  // This case checks the enabled-admin TOTP challenge uses the original credentials and entered code.
  it("requests and submits a six-digit authenticator challenge", async () => {
    const user = userEvent.setup();
    vi.mocked(fetch)
      .mockResolvedValueOnce(jsonResponse({ data: { requires2fa: true } }) as Response)
      .mockResolvedValueOnce(jsonResponse({ data: { role: "ADMIN" } }) as Response);
    render(<AdminLoginPage />);
    await user.type(screen.getByLabelText("Admin email"), "admin@example.com");
    await user.type(screen.getByLabelText("Password"), "StrongPass1!");
    await user.click(screen.getByRole("button", { name: "Continue" }));
    await user.type(await screen.findByLabelText("6-digit authenticator code"), "654321");
    await user.click(screen.getByRole("button", { name: "Verify and sign in" }));
    expect(fetch).toHaveBeenLastCalledWith("/api/auth/admin/login", expect.objectContaining({ method: "POST", body: JSON.stringify({ email: "admin@example.com", password: "StrongPass1!", totpCode: "654321" }) }));
    expect(navigation.push).toHaveBeenCalledWith("/admin");
  });
});
