// This suite tests Phase B editorial sections: Bento 2+3, 3+2 Style Lines, QuickViewModal, and ShopCatalogClient skeletons.
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { QuantityStepper } from "@/components/common";
import { Header } from "@/components/layout/Header";
import { HomeEditorialClient } from "@/components/shop/HomeEditorialClient";
import { ProductCard, type ShopProduct } from "@/components/shop/ProductCard";
import { ShopCatalogClient } from "@/components/shop/ShopCatalogClient";
import { formatLkr } from "@/lib/currency";
import { BENTO_TILES, EDITORIAL_SHOWCASE, SHOWCASE_CARDS, STYLE_LINE_CARDS, STYLE_LINES_SECTION } from "@/lib/home-content";

// This hoisted mock controls Next.js navigation and URL query state in jsdom.
const navigation = vi.hoisted(() => ({ query: "", push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: navigation.push, replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/shop",
  useSearchParams: () => new URLSearchParams(navigation.query),
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => (
    <a href={href} {...props}>{children}</a>
  ),
}));

// This fixture defines an active product with secondary image and size inventory.
const sampleProduct: ShopProduct = {
  id: "prod_b1",
  slug: "tailored-linen-shirt",
  name: "Tailored Linen Shirt",
  description: "Crisp breathable linen shirt cut for an effortless silhouette.",
  category: "SHIRTS",
  gender: "MEN",
  image: "/images/products/men-golf-polo-t-shirt-gray.jpg",
  images: ["/images/products/men-golf-polo-t-shirt-gray.jpg", "/images/products/men-chino-pants-beige.jpg"],
  priceLkr: 5800,
  variants: [
    { id: "var_b1_m", size: "M", stock: 4, priceLkr: 5800 },
    { id: "var_b1_l", size: "L", stock: 0, priceLkr: 5800 },
  ],
};

// This setup resets navigation and mocks before each independent test case.
beforeEach(() => {
  vi.clearAllMocks();
  navigation.query = "";
});

describe("Phase B Home Editorial Sections (Bento 2+3, Style Lines 3+2, Showcase)", () => {
  // This case verifies all 5 bento tiles, 5 style-line cards, showcase split, and featured items render with links.
  it("renders Bento tiles, 3+2 Style Lines, Editorial Showcase, and Featured Pieces with links", () => {
    render(<HomeEditorialClient featuredProducts={[sampleProduct]} />);

    for (const tile of BENTO_TILES) {
      const heading = screen.getByRole("heading", { name: tile.title });
      expect(heading).toBeVisible();
      expect(heading.closest("a")).toHaveAttribute("href", tile.href);
    }

    expect(screen.getByRole("heading", { name: STYLE_LINES_SECTION.headline })).toBeVisible();
    for (const card of STYLE_LINE_CARDS) {
      const heading = screen.getByRole("heading", { name: card.name });
      expect(heading).toBeVisible();
      expect(heading.closest("a")).toHaveAttribute("href", card.href);
    }

    expect(screen.getByRole("heading", { name: EDITORIAL_SHOWCASE.headline })).toBeVisible();
    for (const showcase of SHOWCASE_CARDS) {
      const heading = screen.getByRole("heading", { name: showcase.title });
      expect(heading).toBeVisible();
      expect(heading.closest("a")).toHaveAttribute("href", showcase.href);
    }

    expect(screen.getByRole("heading", { name: "Featured Pieces" })).toBeVisible();
    expect(screen.getByRole("link", { name: sampleProduct.name })).toHaveAttribute("href", `/product/${sampleProduct.slug}`);
  });
});

describe("Phase B ProductCard & QuickViewModal", () => {
  // This case verifies QuickViewModal opens from ProductCard and closes cleanly on Escape.
  it("opens QuickViewModal from ProductCard and closes on Escape", async () => {
    const user = userEvent.setup();
    render(<ProductCard product={sampleProduct} />);

    // Confirm the fill image's direct parent container has a positioned relative class.
    const productImage = screen.getByAltText(sampleProduct.name);
    expect(productImage.parentElement).toHaveClass("relative");

    // Trigger Quick View without interfering with the primary product detail link.
    await user.click(screen.getByRole("button", { name: "Quick View" }));
    const dialog = await screen.findByRole("dialog", { name: sampleProduct.name });
    expect(dialog).toBeVisible();
    expect(screen.getAllByText(formatLkr(sampleProduct.priceLkr)).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByRole("link", { name: "View full details" })).toHaveAttribute("href", `/product/${sampleProduct.slug}`);

    // Pressing Escape closes the modal cleanly.
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: sampleProduct.name })).not.toBeInTheDocument();
    });
  });
});

describe("Phase B ShopCatalogClient loading skeletons and category pills", () => {
  // This case verifies CatalogGridSkeleton renders during loading and transitions to product results.
  it("displays loading skeletons before resolving catalog results and updates category pills", async () => {
    const user = userEvent.setup();
    let resolveFetch: ((value: unknown) => void) | undefined;
    const fetchPromise = new Promise((resolve) => {
      resolveFetch = resolve;
    });

    vi.stubGlobal("fetch", vi.fn().mockReturnValue(fetchPromise));

    render(<ShopCatalogClient />);

    // Loading state renders the shimmering CatalogGridSkeleton.
    expect(screen.getByRole("status", { name: "Loading clothing catalog" })).toBeVisible();

    // Resolve API response and confirm product card appears.
    resolveFetch?.({
      ok: true,
      json: async () => ({
        success: true,
        data: { items: [sampleProduct], page: 1, limit: 12, total: 1 },
      }),
    });

    expect(await screen.findByRole("link", { name: sampleProduct.name })).toBeVisible();

    // Clicking a quick category pill pushes the filtered /shop?category=... URL.
    await user.click(screen.getByRole("button", { name: "SHIRTS" }));
    expect(navigation.push).toHaveBeenCalledWith("/shop?category=SHIRTS");
  });
});

describe("Shared Header search bar & QuantityStepper bounds", () => {
  // This case verifies the wider header search bar clears cleanly and submits to /shop?search=...
  it("supports clearing and submitting queries in the wider Header search bar", async () => {
    const user = userEvent.setup();
    render(<Header />);

    const searchInput = screen.getByPlaceholderText("Search shirts, hoodies, dresses...");
    await user.type(searchInput, "hoodie");
    await user.click(screen.getByRole("button", { name: "Clear search" }));
    expect(searchInput).toHaveValue("");

    await user.type(searchInput, "cotton dress{Enter}");
    expect(navigation.push).toHaveBeenCalledWith("/shop?search=cotton%20dress");
  });

  // This case confirms QuantityStepper strictly enforces [1, maxStock] boundaries.
  it("enforces min and maxStock bounds in QuantityStepper", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const { rerender } = render(<QuantityStepper value={1} maxStock={3} onChange={onChange} />);

    expect(screen.getByRole("button", { name: "Decrease quantity" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Increase quantity" }));
    expect(onChange).toHaveBeenCalledWith(2);

    rerender(<QuantityStepper value={3} maxStock={3} onChange={onChange} />);
    expect(screen.getByRole("button", { name: "Increase quantity" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Decrease quantity" }));
    expect(onChange).toHaveBeenLastCalledWith(2);
  });
});
