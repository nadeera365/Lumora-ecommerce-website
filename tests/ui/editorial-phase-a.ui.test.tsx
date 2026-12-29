// This suite tests Phase A editorial redesign: 3-zone Header, layered Hero, statement, icon strip, and SafeImage.
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Header } from "@/components/layout/Header";
import { HomeEditorialClient } from "@/components/shop/HomeEditorialClient";
import { IMAGE_FALLBACK, SafeImage } from "@/components/shop/SafeImage";
import { EDITORIAL_STATEMENT, HERO_SLIDES, ICON_CATEGORY_STRIP } from "@/lib/home-content";

// This hoisted router mock captures search navigation triggered by the Header search bar.
const navigation = vi.hoisted(() => ({ push: vi.fn(), pathname: "/" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: navigation.push, replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => navigation.pathname,
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

// This setup resets navigation spy state before each test case.
beforeEach(() => {
  vi.clearAllMocks();
  navigation.pathname = "/";
});

describe("Phase A 3-Zone Editorial Header", () => {
  // This case verifies desktop search submission navigates safely to /shop?search=...
  it("submits search terms to /shop?search=... and opens/closes the mobile drawer", async () => {
    const user = userEvent.setup();
    render(<Header cartCount={3} />);

    // Center brand wordmark and live cart badge render cleanly.
    expect(screen.getByRole("link", { name: "Lumora home" })).toHaveAttribute("href", "/");
    expect(screen.getByTestId("header-cart-badge")).toHaveTextContent("3");

    // Typing a query and submitting navigates to the encoded /shop?search= route.
    const searchInput = screen.getByRole("searchbox", { name: "Search clothing" });
    await user.type(searchInput, "linen shirt{Enter}");
    expect(navigation.push).toHaveBeenCalledWith("/shop?search=linen%20shirt");

    // Opening and closing the mobile drawer toggles the mobile navigation panel.
    const openMenuButton = screen.getByRole("button", { name: "Open menu" });
    await user.click(openMenuButton);
    expect(screen.getByRole("navigation", { name: "Mobile navigation" })).toBeVisible();
    expect(screen.getByRole("searchbox", { name: "Mobile search clothing" })).toBeVisible();

    await user.click(screen.getByRole("button", { name: "Close menu" }));
    await waitFor(() => {
      expect(screen.queryByRole("navigation", { name: "Mobile navigation" })).not.toBeInTheDocument();
    });
  });
});

describe("Phase A Layered Magazine Hero, Statement & Icon Strip", () => {
  // This case verifies SSR-immediate hero headline, CTA, slide dot switching, statement, and icon strip links.
  it("renders hero headline, CTA, switches slides via dots, and renders statement & icon strip links", async () => {
    const user = userEvent.setup();
    render(<HomeEditorialClient />);

    // First slide headline and SHOP NOW CTA render immediately.
    expect(screen.getByTestId("hero-headline")).toHaveTextContent(HERO_SLIDES[0].headline);
    expect(screen.getByRole("link", { name: HERO_SLIDES[0].ctaLabel })).toHaveAttribute("href", HERO_SLIDES[0].ctaHref);

    // Clicking the second pagination dot switches to slide 2.
    const secondDot = screen.getByRole("button", { name: new RegExp(`Show slide 2: ${HERO_SLIDES[1].headline}`, "i") });
    await user.click(secondDot);
    expect(screen.getByTestId("hero-headline")).toHaveTextContent(HERO_SLIDES[1].headline);
    expect(secondDot).toHaveAttribute("aria-pressed", "true");

    // Editorial statement split renders headline and SEE MORE link.
    const statementSection = screen.getByRole("region", { name: "Editorial statement" });
    expect(within(statementSection).getByRole("heading", { name: EDITORIAL_STATEMENT.headline })).toBeVisible();
    expect(within(statementSection).getByRole("link", { name: EDITORIAL_STATEMENT.ctaLabel })).toHaveAttribute("href", "/shop");

    // Icon category strip renders every configured category link.
    for (const item of ICON_CATEGORY_STRIP) {
      expect(screen.getByRole("link", { name: item.label })).toHaveAttribute("href", item.href);
    }
  });
});

describe("Phase A SafeImage fallback and reveal", () => {
  // This case confirms unsafe URLs and image load failures fall back cleanly to placeholder.svg.
  it("falls back to placeholder.svg for unsafe sources and broken images", () => {
    const { rerender } = render(<SafeImage src="javascript:alert(1)" alt="Unsafe item" width={200} height={260} />);
    expect(screen.getByAltText("Unsafe item").getAttribute("src")).toContain(IMAGE_FALLBACK);

    rerender(<SafeImage src="/images/products/missing-file.jpg" alt="Broken item" width={200} height={260} />);
    const brokenImage = screen.getByAltText("Broken item");
    fireEvent.error(brokenImage);
    expect(brokenImage.getAttribute("src")).toContain(IMAGE_FALLBACK);
  });
});
