import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export const getCatalog = createServerFn({ method: "GET" }).handler(async () => {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("The catalog connection is unavailable.");
  const client = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
      headers.set("apikey", key);
      return fetch(input, { ...init, headers });
    } },
  });
  const [products, categories] = await Promise.all([
    client.from("products").select("slug,name,category,price,mrp,image,images,description,dimensions,material,tags,stock").order("sort_order").order("slug").range(0, 999),
    client.from("categories").select("slug,name,image,blurb").order("sort_order").order("slug").range(0, 999),
  ]);
  if (products.error || categories.error) {
    console.error("Catalog read failed", products.error?.code, categories.error?.code);
    throw new Error("Products could not be loaded. Please try again.");
  }
  // Owner-uploaded photos live in a private bucket; sign them for display.
  const paths = [...new Set(products.data.flatMap((p) => [p.image, ...p.images]).filter((v) => v.includes("/") && !v.startsWith("https://")))];
  const signed = new Map<string, string>();
  if (paths.length) {
    // Bucket is owner-only; sign only photos of products the public may already see.
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.storage.from("product-images").createSignedUrls(paths, 60 * 60 * 24 * 7);
    for (const d of data ?? []) if (d.path && d.signedUrl) signed.set(d.path, d.signedUrl);
  }
  const sign = (v: string) => signed.get(v) ?? v;
  return { products: products.data.map((p) => ({ ...p, image: sign(p.image), images: p.images.map(sign) })), categories: categories.data };
});