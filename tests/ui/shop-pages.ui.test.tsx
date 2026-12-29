// This suite covers storefront product cards, size selection, and catalog filter requests.
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProductCard } from "@/components/shop/ProductCard";
import { SizeSelector } from "@/components/shop/SizeSelector";
import { ShopCatalogClient } from "@/components/shop/ShopCatalogClient";
import { formatLkr } from "@/lib/currency";

// This shared mock provides controllable URL search state and captures route updates.
const navigation = vi.hoisted(() => ({ query: "", push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: navigation.push }), useSearchParams: () => new URLSearchParams(navigation.query) }));
vi.mock("next/link", () => ({ default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) => <a href={href} {...props}>{children}</a> }));

// This fixture models a clothing product with active and unavailable size inventory.
const product = { id: "product-1", slug: "cotton-tee", name: "Cotton Tee", description: "Soft cotton.", category: "TSHIRTS", gender: "UNISEX", image: "/images/products/cotton-tee.jpg", priceLkr: 4500, variants: [{ id: "variant-s", size: "S", stock: 4, priceLkr: 4500 }, { id: "variant-m", size: "M", stock: 0, priceLkr: 4500 }] };

// This setup clears URL and fetch state between independent UI interactions.
beforeEach(() => {
  vi.clearAllMocks();
  navigation.query = "";
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: true, data: { items: [], page: 1, limit: 12, total: 0 } }) }));
});

// This group verifies public catalog product card output.
describe("ProductCard", () => {
  it("renders the title, whole-LKR price, category, gender, and product link", () => {
    render(<ProductCard product={product} />);
    expect(screen.getByText("Cotton Tee")).toBeVisible();
    expect(screen.getByText(formatLkr(4500))).toBeVisible();
    expect(screen.getByText("TSHIRTS")).toBeVisible();
    expect(screen.getByText("UNISEX")).toBeVisible();
    expect(screen.getByRole("link", { name: "Cotton Tee" })).toHaveAttribute("href", "/product/cotton-tee");
  });
});

// This group verifies stock-aware size selection and low inventory feedback.
describe("SizeSelector", () => {
  it("disables zero-stock sizes, selects available sizes, and shows low stock", () => {
    const onSelect = vi.fn();
    render(<SizeSelector variants={product.variants} selectedSize="" onSelect={onSelect} />);
    expect(screen.getByRole("button", { name: "M out of stock" })).toBeDisabled();
    expect(screen.getByText("Low stock")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "S" }));
    expect(onSelect).toHaveBeenCalledWith("S");
  });
});

// This group verifies the URL-synced catalog request and empty results presentation.
describe("ShopCatalogClient", () => {
  it("fetches after a URL filter change and renders EmptyState for no matches", async () => {
    const { rerender } = render(<ShopCatalogClient />);
    await waitFor(() => expect(fetch).toHaveBeenCalledWith("/api/products"));
    fireEvent.change(screen.getByLabelText("Gender"), { target: { value: "MEN" } });
    expect(navigation.push).toHaveBeenCalledWith("/shop?gender=MEN");
    navigation.query = "gender=MEN";
    rerender(<ShopCatalogClient />);
    await waitFor(() => expect(fetch).toHaveBeenLastCalledWith("/api/products?gender=MEN"));
    expect(await screen.findByText("No clothing found")).toBeVisible();
  });
});
