import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Minus, Plus, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { Tables } from "@/integrations/supabase/types";
import { useOwner } from "@/hooks/use-owner";
import { resolveCatalogImage } from "@/lib/catalog";
import { formatINR } from "@/lib/products";
import { stockStatus } from "@/lib/stock";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/owner")({
  head: () => ({ meta: [{ title: "Owner Panel — Bharat Furniture" }, { name: "robots", content: "noindex" }] }),
  component: OwnerPage,
});

type Row = Tables<"products">;
const KEY = ["owner", "products"];

async function loadProducts() {
  const [p, c] = await Promise.all([
    supabase.from("products").select("*").order("sort_order").order("created_at"),
    supabase.from("categories").select("slug,name").order("sort_order"),
  ]);
  if (p.error || c.error) throw new Error("Products could not be loaded.");
  const paths = [...new Set(p.data.flatMap((r) => [r.image, ...r.images]).filter((v) => v.includes("/") && !v.startsWith("https://")))];
  const urls: Record<string, string> = {};
  if (paths.length) {
    const { data } = await supabase.storage.from("product-images").createSignedUrls(paths, 3600);
    for (const d of data ?? []) if (d.path && d.signedUrl) urls[d.path] = d.signedUrl;
  }
  const show = (v: string) => urls[v] ?? (v.includes("/") && !v.startsWith("https://") ? "" : safeImg(v));
  return { products: p.data, categories: c.data, show };
}
const safeImg = (v: string) => { try { return resolveCatalogImage(v); } catch { return ""; } };

function OwnerPage() {
  const state = useOwner();
  const navigate = useNavigate();
  useEffect(() => { if (state === "signed-out") navigate({ to: "/owner-login" }); }, [state, navigate]);
  if (state === "loading" || state === "signed-out") return <p className="container-page py-24 text-center text-muted-foreground">Checking access…</p>;
  if (state === "denied") return <div className="container-page py-24 text-center"><h1 className="text-3xl text-primary">Not authorised</h1><p className="mt-3 text-muted-foreground">This account is not the store owner.</p><Button className="mt-6" onClick={() => void supabase.auth.signOut()}>Sign out</Button></div>;
  return <Dashboard />;
}

function Dashboard() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useQuery({ queryKey: KEY, queryFn: loadProducts });
  const refresh = () => { void qc.invalidateQueries({ queryKey: KEY }); void qc.invalidateQueries({ queryKey: ["storefront", "catalog"] }); };
  const [editing, setEditing] = useState<Row | "new" | null>(null);
  const [deleting, setDeleting] = useState<Row | null>(null);
  const del = useMutation({
    mutationFn: async (r: Row) => { const { error } = await supabase.from("products").delete().eq("id", r.id); if (error) throw error; },
    onSuccess: () => { toast.success("Product deleted"); setDeleting(null); refresh(); },
    onError: () => toast.error("Delete failed"),
  });

  return (
    <div className="container-page py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl text-primary">Owner Panel</h1>
        <Button variant="outline" onClick={() => void supabase.auth.signOut()}>Sign out</Button>
      </div>
      {isLoading && <p className="mt-8 text-muted-foreground">Loading…</p>}
      {error && <p className="mt-8 text-destructive">Products could not be loaded.</p>}
      {data && (
        <Tabs defaultValue="products" className="mt-6">
          <TabsList><TabsTrigger value="products">Products</TabsTrigger><TabsTrigger value="stock">Stock</TabsTrigger></TabsList>
          <TabsContent value="products">
            <Button className="my-4" onClick={() => setEditing("new")}><Plus className="mr-1 h-4 w-4" />Add product</Button>
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="bg-secondary text-left"><tr><th className="p-3">Product</th><th className="p-3">SKU</th><th className="p-3">Price</th><th className="p-3">Status</th><th className="p-3 text-right">Actions</th></tr></thead>
                <tbody>{data.products.map((r) => (
                  <tr key={r.id} className="border-t border-border">
                    <td className="p-3"><div className="flex items-center gap-3">{data.show(r.image) ? <img src={data.show(r.image)} alt="" className="h-10 w-10 shrink-0 rounded object-cover" /> : <div className="h-10 w-10 shrink-0 rounded bg-muted" />}<span className="font-semibold">{r.name}</span></div></td>
                    <td className="p-3">{r.sku || "—"}</td>
                    <td className="p-3">{formatINR(r.price)} <span className="text-muted-foreground line-through">{formatINR(r.mrp)}</span></td>
                    <td className="p-3">{r.is_active ? "Active" : "Hidden"}</td>
                    <td className="p-3 text-right"><Button size="sm" variant="ghost" aria-label={`Edit ${r.name}`} onClick={() => setEditing(r)}><Pencil className="h-4 w-4" /></Button><Button size="sm" variant="ghost" aria-label={`Delete ${r.name}`} onClick={() => setDeleting(r)}><Trash2 className="h-4 w-4 text-destructive" /></Button></td>
                  </tr>))}</tbody>
              </table>
            </div>
          </TabsContent>
          <TabsContent value="stock"><StockTable rows={data.products} onSaved={refresh} /></TabsContent>
        </Tabs>
      )}
      {data && editing && <ProductForm row={editing === "new" ? null : editing} categories={data.categories} show={data.show} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); refresh(); }} />}
      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Delete {deleting?.name}?</AlertDialogTitle><AlertDialogDescription>This removes the product from your shop permanently.</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => deleting && del.mutate(deleting)}>Delete</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function StockTable({ rows, onSaved }: { rows: Row[]; onSaved: () => void }) {
  const save = useMutation({
    mutationFn: async ({ id, stock }: { id: string; stock: number }) => { const { error } = await supabase.from("products").update({ stock: Math.max(0, stock) }).eq("id", id); if (error) throw error; },
    onSuccess: onSaved, onError: () => toast.error("Stock update failed"),
  });
  const badge = { in: "bg-secondary text-primary", low: "bg-amber-100 text-amber-900", out: "bg-red-100 text-red-800" };
  const label = { in: "In Stock", low: "Low Stock", out: "Out of Stock" };
  return (
    <div className="mt-4 overflow-x-auto rounded-lg border border-border">
      <table className="w-full min-w-[520px] text-sm">
        <thead className="bg-secondary text-left"><tr><th className="p-3">Product</th><th className="p-3">Stock</th><th className="p-3">Status</th></tr></thead>
        <tbody>{rows.map((r) => { const s = stockStatus(r.stock, r.low_stock_threshold); return (
          <tr key={r.id} className="border-t border-border">
            <td className="p-3 font-semibold">{r.name}</td>
            <td className="p-3"><div className="flex items-center gap-1">
              <Button size="icon" variant="outline" aria-label={`Decrease ${r.name}`} disabled={r.stock === 0 || save.isPending} onClick={() => save.mutate({ id: r.id, stock: r.stock - 1 })}><Minus className="h-4 w-4" /></Button>
              <Input key={r.stock} aria-label={`Stock for ${r.name}`} type="number" min={0} defaultValue={r.stock} className="w-20 text-center" onBlur={(e) => { const v = Number(e.target.value); if (Number.isInteger(v) && v !== r.stock) save.mutate({ id: r.id, stock: v }); }} />
              <Button size="icon" variant="outline" aria-label={`Increase ${r.name}`} disabled={save.isPending} onClick={() => save.mutate({ id: r.id, stock: r.stock + 1 })}><Plus className="h-4 w-4" /></Button>
            </div></td>
            <td className="p-3"><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${badge[s]}`}>{label[s]}</span></td>
          </tr>); })}</tbody>
      </table>
    </div>
  );
}

const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "").slice(0, 80);

function ProductForm({ row, categories, show, onClose, onSaved }: { row: Row | null; categories: { slug: string; name: string }[]; show: (v: string) => string; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({
    name: row?.name ?? "", category: row?.category ?? categories[0]?.slug ?? "", description: row?.description ?? "",
    mrp: String(row?.mrp ?? ""), price: String(row?.price ?? ""), sku: row?.sku ?? "", dimensions: row?.dimensions ?? "", material: row?.material ?? "",
    stock: String(row?.stock ?? 10), is_active: row?.is_active ?? true,
  });
  const [images, setImages] = useState<string[]>(row ? [row.image, ...row.images.filter((i) => i !== row.image)] : []);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    const added: string[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) { toast.error(`${file.name}: images up to 5 MB only`); continue; }
      const path = `products/${crypto.randomUUID()}.${file.name.split(".").pop()?.toLowerCase() || "jpg"}`;
      const { error } = await supabase.storage.from("product-images").upload(path, file, { contentType: file.type });
      if (error) toast.error(`${file.name} failed to upload`); else added.push(path);
    }
    setImages((i) => [...i, ...added]);
    setBusy(false);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = Number(f.price), mrp = Number(f.mrp), stock = Number(f.stock);
    if (!f.name.trim()) { toast.error("Name is required"); return; }
    if (!Number.isInteger(price) || !Number.isInteger(mrp) || price <= 0 || mrp < price) { toast.error("Enter whole-rupee prices; regular price must be at least the sale price"); return; }
    if (!Number.isInteger(stock) || stock < 0) { toast.error("Stock must be 0 or more"); return; }
    if (!images.length) { toast.error("Add at least one image"); return; }
    setBusy(true);
    const payload = { name: f.name.trim(), category: f.category, description: f.description, price, mrp, sku: f.sku.trim(), dimensions: f.dimensions, material: f.material, stock, is_active: f.is_active, image: images[0]!, images };
    const res = row ? await supabase.from("products").update(payload).eq("id", row.id)
      : await supabase.from("products").insert({ ...payload, slug: `${slugify(f.name)}-${crypto.randomUUID().slice(0, 4)}`, sort_order: 100 });
    setBusy(false);
    if (res.error) { toast.error("Save failed"); return; }
    toast.success("Product saved"); onSaved();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{row ? "Edit product" : "Add product"}</DialogTitle></DialogHeader>
        <form onSubmit={submit} className="space-y-3">
          <div><Label htmlFor="pn">Name</Label><Input id="pn" value={f.name} onChange={set("name")} maxLength={120} /></div>
          <div><Label htmlFor="pc">Category</Label><select id="pc" value={f.category} onChange={set("category")} className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm">{categories.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select></div>
          <div><Label htmlFor="pd">Description</Label><Textarea id="pd" value={f.description} onChange={set("description")} maxLength={2000} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><Label htmlFor="pm">Regular price (₹)</Label><Input id="pm" type="number" value={f.mrp} onChange={set("mrp")} /></div>
            <div><Label htmlFor="pp">Sale price (₹)</Label><Input id="pp" type="number" value={f.price} onChange={set("price")} /></div>
            <div><Label htmlFor="ps">SKU</Label><Input id="ps" value={f.sku} onChange={set("sku")} maxLength={60} /></div>
            <div><Label htmlFor="pq">Stock</Label><Input id="pq" type="number" min={0} value={f.stock} onChange={set("stock")} /></div>
            <div><Label htmlFor="pdim">Dimensions</Label><Input id="pdim" value={f.dimensions} onChange={set("dimensions")} /></div>
            <div><Label htmlFor="pmat">Material</Label><Input id="pmat" value={f.material} onChange={set("material")} /></div>
          </div>
          <div>
            <Label htmlFor="pi">Images (first is the main photo)</Label>
            <Input id="pi" type="file" accept="image/*" multiple onChange={(e) => void upload(e.target.files)} />
            <div className="mt-2 flex flex-wrap gap-2">{images.map((img, i) => (
              <div key={img} className="relative">
                {show(img) ? <img src={show(img)} alt="" className="h-16 w-16 rounded object-cover" /> : <div className="flex h-16 w-16 items-center justify-center rounded bg-muted text-xs">New</div>}
                <button type="button" aria-label={`Remove image ${i + 1}`} onClick={() => setImages(images.filter((x) => x !== img))} className="absolute -right-1 -top-1 rounded-full bg-destructive px-1.5 text-xs text-destructive-foreground">×</button>
              </div>))}</div>
          </div>
          <div className="flex items-center gap-2"><Switch id="pa" checked={f.is_active} onCheckedChange={(v) => setF({ ...f, is_active: v })} /><Label htmlFor="pa">Visible to customers</Label></div>
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Please wait…" : "Save product"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
