"use client";

// This file manages product loading, filtering, edit, and archive actions for admins.
import { useCallback, useEffect, useMemo, useState } from "react";
import { SafeImage } from "@/components/shop/SafeImage";
import { Badge, Button, EmptyState, Input, Modal, Select, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui";
import { formatLkr } from "@/lib/currency";
import { ProductFormModal, type AdminProduct } from "./ProductFormModal";

const categoryOptions = ["TSHIRTS", "SHIRTS", "DRESSES", "PANTS", "HOODIES", "OUTERWEAR"].map((value) => ({ label: value, value }));

// This client component loads all product states and refreshes after every mutation.
export function AdminProductsClient() {
  const [products, setProducts] = useState<AdminProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<AdminProduct | null>(null);
  const [archiving, setArchiving] = useState<AdminProduct | null>(null);
  const [archiveBusy, setArchiveBusy] = useState(false);
  const [archiveError, setArchiveError] = useState("");

  // This callback loads active and archived products from the protected admin endpoint.
  const loadProducts = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const response = await fetch("/api/admin/products");
      const body = await response.json();
      if (!response.ok || !body.success) throw new Error(body.error?.message ?? "Unable to load products.");
      setProducts(body.data as AdminProduct[]);
    } catch (loadError) { setError(loadError instanceof Error ? loadError.message : "Unable to load products."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void loadProducts(); }, [loadProducts]);

  // This memo filters loaded products by title, slug, and selected clothing category.
  const filteredProducts = useMemo(() => products.filter((product) => {
    const term = search.trim().toLowerCase();
    return (!term || product.name.toLowerCase().includes(term) || product.slug.toLowerCase().includes(term)) && (!category || product.category === category);
  }), [products, search, category]);

  // This handler archives a product through the soft-delete API and reloads the table.
  const archiveProduct = async () => {
    if (!archiving) return;
    setArchiveBusy(true); setArchiveError("");
    try {
      const response = await fetch(`/api/admin/products/${archiving.id}`, { method: "DELETE" });
      if (!response.ok) { const body = await response.json().catch(() => null); throw new Error(body?.error?.message ?? "Unable to archive product."); }
      setArchiving(null);
      await loadProducts();
    } catch (caught) { setArchiveError(caught instanceof Error ? caught.message : "Unable to archive product."); }
    finally { setArchiveBusy(false); }
  };

  // This helper opens the product form with the selected create or edit state.
  const openForm = (product: AdminProduct | null) => { setEditing(product); setFormOpen(true); };

  return <section className="grid gap-6">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-[0.16em] text-accent">Catalog management</p><h2 className="mt-2 font-serif text-3xl font-semibold text-muted">Products</h2></div><Button onClick={() => openForm(null)}>Add Product</Button></header>
    <div className="grid gap-4 rounded-2xl border border-border bg-surface p-4 sm:grid-cols-2"><Input label="Search products" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search title or slug" /><Select label="Category" value={category} onChange={(event) => setCategory(event.target.value)} placeholder="All categories" options={categoryOptions} /></div>
    {error ? <p role="alert" className="rounded-xl border border-danger bg-danger-bg p-3 text-sm text-danger">{error}</p> : null}
    {loading ? <p role="status" className="py-12 text-center text-muted">Loading products…</p> : filteredProducts.length === 0 ? <EmptyState title={products.length ? "No products match" : "No products yet"} description={products.length ? "Try another search or category filter." : "Add a product to begin building the catalog."} /> : <div className="overflow-hidden rounded-2xl border border-border bg-surface"><Table><TableHeader><TableRow><TableHead>Product</TableHead><TableHead>Category</TableHead><TableHead>Price</TableHead><TableHead>Stock</TableHead><TableHead>Status</TableHead><TableHead>Actions</TableHead></TableRow></TableHeader><TableBody>{filteredProducts.map((product) => {
      const activeVariants = product.variants.filter((variant) => variant.isActive !== false);
      const totalStock = activeVariants.reduce((total, variant) => total + variant.stock, 0);
      const lowStock = activeVariants.some((variant) => variant.stock > 0 && variant.stock <= 5);
      return <TableRow key={product.id}><TableCell><div className="flex min-w-56 items-center gap-3"><div className="relative size-14 overflow-hidden rounded-xl border border-border bg-background">{(product.images?.[0] ?? product.image) ? <SafeImage src={product.images?.[0] ?? product.image} alt="" fill sizes="56px" className="object-cover" /> : null}</div><div><p className="font-semibold text-muted">{product.name}</p><p className="text-xs text-muted">/{product.slug}</p></div></div></TableCell><TableCell><div className="grid justify-items-start gap-1"><Badge variant="accent">{product.category}</Badge><Badge>{product.gender}</Badge></div></TableCell><TableCell>{formatLkr(product.priceLkr)}</TableCell><TableCell><div className="flex items-center gap-2">{totalStock}{lowStock ? <Badge variant="warning">Low stock</Badge> : null}</div></TableCell><TableCell><Badge variant={product.isActive ? "success" : "default"}>{product.isActive ? "Active" : "Archived"}</Badge></TableCell><TableCell><div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => openForm(product)}>Edit</Button>{product.isActive ? <Button size="sm" variant="danger" onClick={() => { setArchiveError(""); setArchiving(product); }}>Archive</Button> : null}</div></TableCell></TableRow>;
    })}</TableBody></Table></div>}
    <ProductFormModal open={formOpen} product={editing} onClose={() => { setFormOpen(false); setEditing(null); }} onSaved={() => { void loadProducts(); }} />
    <Modal open={Boolean(archiving)} onClose={() => setArchiving(null)} title="Archive product" description="Archived products are hidden from the storefront and can no longer be purchased." footer={<><Button variant="outline" onClick={() => setArchiving(null)}>Cancel</Button><Button variant="danger" isLoading={archiveBusy} onClick={archiveProduct}>Archive product</Button></>}><p className="text-sm text-muted">Archive <strong>{archiving?.name}</strong>?</p>{archiveError ? <p role="alert" className="mt-3 rounded-xl border border-danger bg-danger-bg p-3 text-sm text-danger">{archiveError}</p> : null}</Modal>
  </section>;
}
