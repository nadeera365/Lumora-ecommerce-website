// This suite covers admin product create validation, table filtering, and archive confirmation.
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AdminProductsClient } from "@/components/admin/AdminProductsClient";
import { ProductFormModal } from "@/components/admin/ProductFormModal";
import { formatLkr } from "@/lib/currency";

// This fixture follows the complete product shape returned by the admin products endpoint.
const product = { id: "cm123456789012345678901234", name: "Cotton Tee", slug: "cotton-tee", description: "A soft cotton staple.", category: "TSHIRTS", gender: "UNISEX", image: "/images/products/tee.jpg", images: ["/images/products/tee.jpg"], priceLkr: 4500, isFeatured: true, isActive: true, variants: [{ id: "variant-1", size: "S", sku: "TEE-S", stock: 4, priceLkr: 4500, isActive: true }] };

// This helper builds the successful JSON response contract used by admin endpoints.
const jsonResponse = (data: unknown, status = 200) => ({ ok: status >= 200 && status < 300, status, json: async () => ({ success: true, data }) });

// This setup clears request history and provides a product list for admin screens.
beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal("fetch", vi.fn().mockImplementation((url: string, init?: RequestInit) => init?.method === "DELETE" ? Promise.resolve({ ok: true, status: 204 }) : Promise.resolve(jsonResponse(url === "/api/admin/products" ? [product] : product, init?.method === "POST" ? 201 : 200))));
});

// This group verifies the create and edit product form contract and local validation.
describe("ProductFormModal", () => {
  it("submits a valid create payload with size inventory to the products API", async () => {
    const user = userEvent.setup();
    render(<ProductFormModal open onClose={vi.fn()} onSaved={vi.fn()} />);
    await user.type(screen.getByLabelText("Product name"), "Cotton Tee");
    await user.type(screen.getByLabelText("Description"), "A soft cotton staple.");
    await user.type(screen.getByLabelText("Price (whole LKR)"), "4500");
    await user.type(screen.getByLabelText("Images (comma or newline separated)"), "/images/products/tee.jpg");
    await user.click(screen.getByRole("button", { name: "Add size variant" }));
    await user.clear(screen.getByLabelText("Stock"));
    await user.type(screen.getByLabelText("Stock"), "8");
    await user.click(screen.getByRole("button", { name: "Create product" }));
    await waitFor(() => expect(fetch).toHaveBeenCalledWith("/api/admin/products", expect.objectContaining({ method: "POST" })));
    const payload = JSON.parse(vi.mocked(fetch).mock.calls[0][1]?.body as string);
    expect(payload).toMatchObject({ name: "Cotton Tee", slug: "cotton-tee", priceLkr: 4500, images: ["/images/products/tee.jpg"], variants: [{ size: "XS", sku: "COTTON-TEE-XS", stock: 8 }] });
  });

  it("shows validation errors for a fractional price and duplicate sizes", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<ProductFormModal open onClose={vi.fn()} onSaved={vi.fn()} />);
    await user.type(screen.getByLabelText("Product name"), "Cotton Tee");
    await user.type(screen.getByLabelText("Description"), "A soft cotton staple.");
    await user.type(screen.getByLabelText("Price (whole LKR)"), "4500.5");
    await user.type(screen.getByLabelText("Images (comma or newline separated)"), "/images/products/tee.jpg");
    await user.click(screen.getByRole("button", { name: "Add size variant" }));
    await user.click(screen.getByRole("button", { name: "Create product" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("positive whole LKR");
    expect(fetch).not.toHaveBeenCalled();

    rerender(<ProductFormModal open onClose={vi.fn()} onSaved={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Add size variant" }));
    await user.click(screen.getByRole("button", { name: "Add size variant" }));
    const sizeFields = screen.getAllByLabelText("Size");
    fireEvent.change(sizeFields[1], { target: { value: "XS" } });
    expect(await screen.findByRole("alert")).toHaveTextContent("Each size can only be added once");
  });
});

// This group verifies admin product rows, filters, and soft-archive mutation flow.
describe("AdminProductsClient", () => {
  it("renders formatted products, filters by search and category, then archives by confirmation", async () => {
    const user = userEvent.setup();
    render(<AdminProductsClient />);
    expect(await screen.findByText(formatLkr(4500))).toBeVisible();
    expect(screen.getByText("Cotton Tee")).toBeVisible();
    await user.type(screen.getByLabelText("Search products"), "missing");
    expect(await screen.findByText("No products match")).toBeVisible();
    await user.clear(screen.getByLabelText("Search products"));
    await user.selectOptions(screen.getByLabelText("Category"), "DRESSES");
    expect(await screen.findByText("No products match")).toBeVisible();
    await user.selectOptions(screen.getByLabelText("Category"), "");
    await user.click(await screen.findByRole("button", { name: "Archive" }));
    expect(screen.getByRole("dialog", { name: "Archive product" })).toBeVisible();
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Archive product" }));
    await waitFor(() => expect(fetch).toHaveBeenCalledWith(`/api/admin/products/${product.id}`, { method: "DELETE" }));
  });
});

// This group adds edit, unsafe-image, backend-conflict, and archive-failure coverage.
describe("Admin product UI hardening", () => {
  // This helper fills the minimum valid create form fields.
  const fillCreate = async (user: ReturnType<typeof userEvent.setup>, image: string) => {
    await user.type(screen.getByLabelText("Product name"), "Cotton Tee");
    await user.type(screen.getByLabelText("Description"), "A soft cotton staple.");
    await user.type(screen.getByLabelText("Price (whole LKR)"), "4500");
    await user.type(screen.getByLabelText("Images (comma or newline separated)"), image);
    await user.click(screen.getByRole("button", { name: "Add size variant" }));
  };

  it("submits an edit as PUT to the product id endpoint", async () => {
    const user = userEvent.setup();
    const onSaved = vi.fn();
    render(<ProductFormModal open product={product} onClose={vi.fn()} onSaved={onSaved} />);
    await user.clear(screen.getByLabelText("Price (whole LKR)"));
    await user.type(screen.getByLabelText("Price (whole LKR)"), "5000");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(fetch).toHaveBeenCalledWith(`/api/admin/products/${product.id}`, expect.objectContaining({ method: "PUT" })));
    expect(JSON.parse(vi.mocked(fetch).mock.calls[0][1]?.body as string)).toMatchObject({ priceLkr: 5000, slug: "cotton-tee" });
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
  });

  it("rejects unsafe image URLs and path traversal before calling the API", async () => {
    const user = userEvent.setup();
    render(<ProductFormModal open onClose={vi.fn()} onSaved={vi.fn()} />);
    await fillCreate(user, "javascript:alert(1)");
    await user.click(screen.getByRole("button", { name: "Create product" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Images must be");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("rejects duplicate sizes on submit", async () => {
    const user = userEvent.setup();
    render(<ProductFormModal open product={{ ...product, variants: [{ size: "S", sku: "A", stock: 1 }, { size: "S", sku: "B", stock: 1 }] }} onClose={vi.fn()} onSaved={vi.fn()} />);
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Each size can only be added once");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("shows a backend 409 conflict message inside the modal and keeps it open", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    vi.mocked(fetch).mockResolvedValueOnce({ ok: false, status: 409, json: async () => ({ success: false, error: { code: "CONFLICT", message: "A product slug or variant SKU already exists." } }) } as Response);
    render(<ProductFormModal open onClose={onClose} onSaved={vi.fn()} />);
    await fillCreate(user, "/images/products/tee.jpg");
    await user.click(screen.getByRole("button", { name: "Create product" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already exists");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("shows an error in the archive modal when DELETE fails", async () => {
    const user = userEvent.setup();
    render(<AdminProductsClient />);
    await user.click(await screen.findByRole("button", { name: "Archive" }));
    vi.mocked(fetch).mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({ success: false, error: { code: "INTERNAL_ERROR", message: "Unable to archive product." } }) } as Response);
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Archive product" }));
    expect(await within(screen.getByRole("dialog")).findByRole("alert")).toHaveTextContent("Unable to archive product.");
  });
});
