"use client";

import VideoUploader from "@/components/admin/VideoUploader";
import { categoriesFor, categoryLabel, normalizeCategory } from "@/lib/categories";
import { changedByCleaning, cleanProductId, cleanProductText } from "@/lib/text-clean";
import { Fragment, useEffect, useState } from "react";
import {
  Plus,
  Save,
  Trash2,
  X,
  RefreshCw,
  Upload,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import {
  deliveryModeForTier,
  hasSeller1Config,
  hasSeller2Config,
  normalizeStockText,
  normalizeSupplier,
  summarizeFulfillment,
} from "@/lib/delivery";
import {
  legacyToCatalogProduct,
  normalizeProduct,
  routingProblems,
  type CatalogProduct as Product,
  type CatalogTier as PriceTier,
} from "@/lib/catalog-edit";


const emptyProduct: Product = {
  id: "",
  name: "",
  category: "mobile",
  fulfillmentType: "API",
  updateChannel: "",
  features: [""],
  videoPlaceholder: "",
  videoUrl: "",
  status: "ONLINE",
  prices: [
    {
      duration: "1 day",
      priceINR: "",
      resellerPrice: "",
      supplier: "",
      seller1Pid: "",
      seller1Duration: "",
      seller2VariantId: "", seller3ProductId: "",
    },
  ],
};

async function adminCatalogRequest(
  path: string,
  options: RequestInit = {}
) {
  // Authentication is the HttpOnly session cookie; the server re-checks the
  // admin role on every call. No identity is sent from the browser.
  const response = await fetch(path, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    cache: "no-store",
  });

  const data = await response.json();

  if (!response.ok || data?.success === false) {
    throw new Error(data?.error || "Catalog request failed.");
  }

  return data;
}

export default function ProductManager({ isOwner = true }: { isOwner?: boolean } = {}) {
  // Built-in product list, from an admin-only endpoint (used by "Import Existing").
  const [allProducts, setAllProducts] = useState<any[]>([]);

  const [storeApi, setStoreApi] = useState<{ jprimeAllowed: boolean; stockName?: string; subStore?: boolean; guildCost?: number; sellers: { seller: string; name: string; keyReady: boolean }[]; catalog: { productId: string; name: string; tiers: { duration: string; cost: number; price: number }[] }[] }>({ jprimeAllowed: false, sellers: [], catalog: [] });
  useEffect(() => {
    if (isOwner) return;
    fetch("/api/admin/api-system?for=products", { cache: "no-store" }).then((r) => r.json()).then((j) => { if (j?.success) setStoreApi(j); }).catch(() => {});
  }, [isOwner]);

  useEffect(() => {
    if (!isOwner) return; // the built-in list belongs to the owner store only
    adminCatalogRequest("/api/admin/legacy-products")
      .then((r) => setAllProducts(Array.isArray(r.products) ? r.products : []))
      .catch(() => setAllProducts([]));
  }, [isOwner]);

  const [products, setProducts] = useState<Product[]>([]);
  const [selected, setSelected] = useState<Product | null>(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [importing, setImporting] = useState(false);

  const [showEditor, setShowEditor] = useState(false);
  const [expandedProduct, setExpandedProduct] = useState<string | null>(null);

  useEffect(() => {
    loadProducts();
  }, []);

  async function loadProducts() {
    setLoading(true);

    try {
      const [catalogResult, adminResult] = await Promise.all([
        adminCatalogRequest("/api/admin/catalog"),
        adminCatalogRequest("/api/admin/data?only=prices"),
      ]);
      const rows = catalogResult.products || [];
      const priceRows: any[] = Array.isArray(adminResult.priceRows) ? adminResult.priceRows : [];
      const pricesByKey = new Map<string, { priceINR: number; resellerPrice: number | null }>();
      const statusesByName = new Map<string, "ONLINE" | "MAINTENANCE">();

      for (const row of priceRows) {
        if (row.duration === "__status__") {
          statusesByName.set(row.product_name, Number(row.price_inr) === 1 ? "MAINTENANCE" : "ONLINE");
        } else {
          pricesByKey.set(`${row.product_name}::${row.duration}`, {
            priceINR: Number(row.price_inr),
            resellerPrice: row.reseller_price == null ? null : Number(row.reseller_price),
          });
        }
      }

      const mergedProducts = rows.map((row: any) => {
        const product = normalizeProduct({
          ...(row.data || {}),
          id: row.data?.id || row.product_id,
          name: row.data?.name || row.name,
        });
        return {
          ...product,
          status: statusesByName.get(product.name) ?? product.status,
          prices: product.prices.map((tier: any) => {
            const override = pricesByKey.get(`${product.name}::${tier.duration}`);
            if (!override || !Number.isFinite(override.priceINR)) return tier;
            return {
              ...tier,
              priceINR: String(override.priceINR),
              resellerPrice: override.resellerPrice == null ? "" : String(override.resellerPrice),
            };
          }),
        } as Product;
      });

      setProducts(mergedProducts);
    } catch (error: any) {
      console.error(error);
      alert("Failed to load products: " + (error?.message || "Unknown error"));
    } finally {
      setLoading(false);
    }
  }

  function newProduct() {
    setSelected({
      ...emptyProduct,
      id: `product-${Date.now()}`,
      prices: [
        {
          duration: "1 day",
          priceINR: "",
          resellerPrice: "",
          supplier: "",
          seller1Pid: "",
          seller1Duration: "",
          seller2VariantId: "", seller3ProductId: "",
        },
      ],
    });

    setShowEditor(true);
  }

  /** Guild Glory service: customers give Region + Guild ID instead of getting a key. Owner store, or a co-admin store with its own Guild key. */
  function newGuildProduct() {
    setSelected({
      ...emptyProduct,
      id: `guild-glory-${Date.now()}`,
      name: "Guild Glory Booster",
      category: "others",
      kind: "guild",
      features: ["Bot players join your guild automatically", "Guild glory points keep increasing", "Buy tokens, redeem, then enter your Guild ID"],
      // Each plan is a TOKEN pack: the plan name must start with the number of tokens (1 Token, 2 Tokens, 5 Tokens...).
      prices: ["1 Token", "2 Tokens", "5 Tokens", "10 Tokens"].map((duration) => (
        { duration, priceINR: "", resellerPrice: "", supplier: "LOCAL", seller1Pid: "", seller1Duration: "", seller2VariantId: "", seller3ProductId: "" }
      )),
    } as any);
    setShowEditor(true);
  }

  /** Guild Glory LAUNCH on the Admin Shops seller: each plan = one region, with that region's seller product id. Main store only. */
  function newGloryProduct() {
    setSelected({
      ...emptyProduct,
      id: `glory-launch-${Date.now()}`,
      name: "Guild Glory Pro",
      category: "others",
      kind: "glory",
      features: ["Bot players join your guild automatically", "Guild glory points keep increasing", "Enter your Guild ID and start"],
      // Plan name = the region shown to customers. Set each plan's price and its seller product id (supplier "tahir seller").
      prices: ["India", "Indonesia", "Brazil"].map((duration) => (
        { duration, priceINR: "", resellerPrice: "", supplier: "SELLER3", seller1Pid: "", seller1Duration: "", seller2VariantId: "", seller3ProductId: "" }
      )),
    } as any);
    setShowEditor(true);
  }

  /** Copy a product (tiers, suppliers/API ids, video, features) into a NEW unsaved product. Change the name/category, then Save. */
  function cloneProduct(product: Product) {
    const copy = JSON.parse(JSON.stringify(product)) as Product;
    const taken = new Set(products.map((x) => x.name.trim().toLowerCase()));
    let name = `${product.name} (copy)`;
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${product.name} (copy ${n})`;
    setSelected({ ...copy, id: `${String(product.id).replace(/-\d{10,}$/, "")}-${Date.now()}`, name });
    setShowEditor(true);
  }

  function editProduct(product: Product) {
    setSelected(
      JSON.parse(JSON.stringify(product))
    );

    setShowEditor(true);
  }

  async function saveProduct() {
    if (!selected) return;

    if (!selected.id.trim()) {
      alert("Product ID is required.");
      return;
    }

    if (!selected.name.trim()) {
      alert("Product name is required.");
      return;
    }

    if (!selected.prices.length) {
      alert("Add at least one duration.");
      return;
    }

    // Every duration needs an explicit supplier. Nothing is ever defaulted to LOCAL.
    const problems = routingProblems(selected);
    const blocking = problems.filter((p) => p.includes("no supplier chosen"));

    if (blocking.length) {
      alert("Choose a supplier for every duration before saving:\n\n" + blocking.join("\n"));
      return;
    }

    if (problems.length) {
      const goOn = window.confirm(
        "Please check these supplier settings:\n\n" + problems.join("\n") + "\n\nSave anyway?"
      );
      if (!goOn) return;
    }

    // Names/ids/durations are matching keys: fancy-font or hidden characters are converted to plain text
    // (new products, and every product in a co-admin store). Existing owner products are left as they are.
    const isNewProduct = !products.some((p) => p.id === selected.id);
    const plain = !isOwner || isNewProduct;
    if (plain && (changedByCleaning(selected.name) || changedByCleaning(selected.id) || selected.prices.some((t) => changedByCleaning(t.duration)))) {
      alert("Fancy-font or hidden characters were found in the product name, ID or duration. They were converted to normal text so prices and stock match correctly.");
    }

    const cleaned: Product = {
      ...selected,

      id: plain ? cleanProductId(selected.id) : selected.id.trim(),
      name: plain ? cleanProductText(selected.name) : selected.name.trim(),

      features: selected.features
        .map((x) => x.trim())
        .filter(Boolean),

      prices: selected.prices
        .filter((x) => x.duration.trim())
        .map((x) => ({
          ...x,
          duration: plain ? cleanProductText(x.duration) : x.duration.trim(),
          priceINR: String(x.priceINR || "").trim(),
          resellerPrice: String(x.resellerPrice || "").trim(),
          priceUSD: String(x.priceUSD || "").trim(),

          supplier: normalizeSupplier(x.supplier) ?? "",

          seller1Pid: String(x.seller1Pid || "").trim(),
          seller1Duration: String(
            x.seller1Duration || ""
          ).trim(),

          seller2VariantId: String(
            x.seller2VariantId || ""
          ).trim(),

          seller3ProductId: String(
            x.seller3ProductId || ""
          ).trim(),

          seller4ProductId: String(
            x.seller4ProductId || ""
          ).trim(),

          seller5ProductId: String(
            x.seller5ProductId || ""
          ).trim(),

          seller6ProductId: String(
            x.seller6ProductId || ""
          ).trim(),
        })),
    };

    // Product-level flag is only a summary of the durations (kept for older code).
    cleaned.fulfillmentType = summarizeFulfillment(
      cleaned.prices.map((t) => deliveryModeForTier(t, undefined))
    );

    setSaving(true);

    try {
      await adminCatalogRequest("/api/admin/catalog", {
        method: "POST",
        body: JSON.stringify({
          product: cleaned,
        }),
      });
    } catch (error: any) {
      console.error(error);
      alert("Save failed: " + (error?.message || "Unknown error"));
      setSaving(false);
      return;
    }
    
    setSaving(false);

    /*
     * Keep the existing product_prices table working.
     * This means your current storefront price override
     * system continues to work.
     */
    const priceRows = cleaned.prices
      .map((tier: any) => {
        const price = Number(String(tier.priceINR).replace(/[^0-9.]/g, ""));
        const reseller = tier.resellerPrice
          ? Number(String(tier.resellerPrice).replace(/[^0-9.]/g, ""))
          : null;

        return {
          product_name: cleaned.name,
          duration: tier.duration,
          price_inr: price,
          reseller_price: reseller !== null && Number.isNaN(reseller) ? null : reseller,
        };
      })
      .filter((r: any) => !Number.isNaN(r.price) && r.price > 0);

    if (priceRows.length > 0) {
      try {
        await adminCatalogRequest("/api/admin/data", {
          method: "POST",
          body: JSON.stringify({ action: "save_prices", rows: priceRows }),
        });
      } catch (error: any) {
        console.error(error);
        alert("Product saved, but price sync failed: " + (error?.message || "Unknown error"));
      }
    }

    try {
      await adminCatalogRequest("/api/admin/data", {
        method: "POST",
        body: JSON.stringify({ action: "set_status", product_name: cleaned.name, status: cleaned.status }),
      });
    } catch (error: any) {
      console.error(error);
      alert("Product saved, but status sync failed: " + (error?.message || "Unknown error"));
    }

    window.dispatchEvent(new Event("jprime-catalog-updated"));
    alert("Product saved successfully.");

    setShowEditor(false);
    setSelected(null);

    await loadProducts();
  }

 async function deleteProduct(product: Product) {
  const confirmed = window.confirm(
    `Delete "${product.name}" from Product Catalog?\n\nThis does NOT delete old stock keys or purchase history.`
  );

  if (!confirmed) return;

  try {
    await adminCatalogRequest("/api/admin/catalog", {
      method: "DELETE",
      body: JSON.stringify({
        product_id: product.id,
      }),
    });

    if (selected?.id === product.id) {
      setSelected(null);
      setShowEditor(false);
    }

    window.dispatchEvent(new Event("jprime-catalog-updated"));
    await loadProducts();
  } catch (error: any) {
    alert("Delete failed: " + (error?.message || "Unknown error"));
  }
}

  /** Move a product up or down INSIDE its own type (Mobile / iOS / PC / Other). The new order is saved at once. */
  async function moveProduct(id: string, dir: -1 | 1) {
    const i = products.findIndex((p) => p.id === id);
    if (i < 0) return;
    const cat = products[i].category;
    let j = i + dir;
    while (j >= 0 && j < products.length && products[j].category !== cat) j += dir;
    if (j < 0 || j >= products.length) return;
    const next = [...products];
    [next[i], next[j]] = [next[j], next[i]];
    setProducts(next);
    try {
      await adminCatalogRequest("/api/admin/catalog", { method: "PUT", body: JSON.stringify({ order: next.map((p) => p.id) }) });
      window.dispatchEvent(new Event("jprime-catalog-updated"));
    } catch (error: any) {
      alert("Could not save the order: " + (error?.message || "Unknown error"));
      await loadProducts();
    }
  }

  /** Hide / show a product on the store home page. */
  async function toggleHidden(id: string, hidden: boolean) {
    setProducts((list) => list.map((p) => (p.id === id ? { ...p, hidden } : p)));
    try {
      await adminCatalogRequest("/api/admin/catalog", { method: "PUT", body: JSON.stringify({ hide: { id, hidden } }) });
      window.dispatchEvent(new Event("jprime-catalog-updated"));
    } catch (error: any) {
      alert("Could not change: " + (error?.message || "Unknown error"));
      await loadProducts();
    }
  }

  async function importExistingProducts() {
    if (!allProducts?.length) {
      alert("No existing products found in lib/products.ts");
      return;
    }

    setImporting(true);

    try {
      // Read the LIVE catalogue first so nothing that already exists is ever overwritten.
      const live = await adminCatalogRequest("/api/admin/catalog");
      const liveRows: any[] = Array.isArray(live.products) ? live.products : [];

      const existingIds = new Set(
        liveRows.map((r) => String(r?.product_id ?? r?.data?.id ?? "").trim().toLowerCase())
      );
      const existingNames = new Set(
        liveRows.map((r) => normalizeStockText(r?.name ?? r?.data?.name))
      );

      const toImport = allProducts.filter(
        (p: any) =>
          !existingIds.has(String(p.id ?? "").trim().toLowerCase()) &&
          !existingNames.has(normalizeStockText(p.name))
      );
      const skipped = allProducts.length - toImport.length;

      if (toImport.length === 0) {
        setImporting(false);
        alert(
          `Nothing to import. All ${allProducts.length} built-in products already exist in your catalogue and were left untouched.`
        );
        return;
      }

      const confirmed = window.confirm(
        `Import ${toImport.length} built-in product(s) that are not in your catalogue yet?\n\n` +
          `${skipped} product(s) already in the catalogue will NOT be changed.\n` +
          `Supplier is detected from each product's real configuration.`
      );

      if (!confirmed) {
        setImporting(false);
        return;
      }

      const notes: string[] = [];

      for (const legacy of toImport) {
        const converted = legacyToCatalogProduct(legacy, notes);
        await adminCatalogRequest("/api/admin/catalog", {
          method: "POST",
          body: JSON.stringify({ product: converted }),
        });
      }

      setImporting(false);

      alert(
        `${toImport.length} product(s) imported. ${skipped} existing product(s) were left untouched.` +
          (notes.length ? `\n\nPlease review:\n\n${notes.slice(0, 15).join("\n")}` : "")
      );

      window.dispatchEvent(new Event("jprime-catalog-updated"));
      await loadProducts();
    } catch (error: any) {
      console.error(error);
      setImporting(false);
      alert("Import failed: " + (error?.message || "Unknown error"));
    }
  }

  function updateSelected(
    field: keyof Product,
    value: any
  ) {
    if (!selected) return;

    setSelected({
      ...selected,
      [field]: value,
    });
  }

  function updateFeature(
    index: number,
    value: string
  ) {
    if (!selected) return;

    const features = [...selected.features];

    features[index] = value;

    setSelected({
      ...selected,
      features,
    });
  }

  function addFeature() {
    if (!selected) return;

    setSelected({
      ...selected,
      features: [
        ...selected.features,
        "",
      ],
    });
  }

  function removeFeature(index: number) {
    if (!selected) return;

    const features = selected.features.filter(
      (_, i) => i !== index
    );

    setSelected({
      ...selected,
      features:
        features.length ? features : [""],
    });
  }

  function updateTier(
    index: number,
    field: keyof PriceTier,
    value: any
  ) {
    if (!selected) return;

    const prices = [...selected.prices];

    prices[index] = {
      ...prices[index],
      [field]: value,
    };

    setSelected({
      ...selected,
      prices,
    });
  }

  function patchTier(index: number, patch: Partial<PriceTier>, productPatch?: Record<string, any>) {
    setSelected((prev) => {
      if (!prev) return prev;
      const prices = [...prev.prices];
      prices[index] = { ...prices[index], ...patch };
      return { ...prev, ...(productPatch ?? {}), prices };
    });
  }

  const commonSupplier = (() => {
    const list = (selected?.prices ?? []).map((t) => normalizeSupplier(t.supplier) ?? (t.supplier === "JPRIME" ? "JPRIME" : ""));
    return list.length && list.every((x) => x === list[0]) ? String(list[0] || "") : "";
  })();

  function setSource(v: string) {
    setSelected((prev) => {
      if (!prev) return prev;
      const prices = prev.prices.map((t) => ({ ...t, supplier: v as any, ...(v === "JPRIME" ? {} : { jprimeProductId: "", jprimeDuration: "" }) }));
      return { ...prev, prices: prices.length ? prices : [{ duration: "", priceINR: "", resellerPrice: "", supplier: v as any, seller1Pid: "", seller1Duration: "", seller2VariantId: "", seller3ProductId: "" } as any] };
    });
  }

  /** Co-admin picks one JPRIME product: its durations arrive ready, the name is filled (still editable). */
  function pickJprimeProduct(productId: string) {
    const c = storeApi.catalog.find((x) => x.productId === productId);
    setSelected((prev) => {
      if (!prev) return prev;
      if (!c) return { ...prev, prices: prev.prices.map((t) => ({ ...t, jprimeProductId: "", jprimeDuration: "" })) };
      const old = storeApi.catalog.find((x) => x.productId === (prev.prices.find((t) => t.jprimeProductId)?.jprimeProductId || ""));
      const keepName = prev.name && (!old || prev.name !== old.name);
      const prices = c.tiers.map((t) => {
        const had = prev.prices.find((p) => p.jprimeProductId === c.productId && p.jprimeDuration === t.duration);
        return {
          duration: t.duration,
          priceINR: had?.priceINR || String(t.price || t.cost),
          resellerPrice: had?.resellerPrice || "",
          supplier: "JPRIME", jprimeProductId: c.productId, jprimeDuration: t.duration,
          seller1Pid: "", seller1Duration: "", seller2VariantId: "", seller3ProductId: "",
        } as any;
      });
      return { ...prev, id: c.productId, name: keepName ? prev.name : c.name, prices };
    });
  }

  function addDuration() {
    if (!selected) return;

    // Inherit the routing of the last duration (same product, same supplier is the usual case).
    // Seller IDs are NOT copied: each duration has its own, so they must be entered explicitly.
    const last = selected.prices[selected.prices.length - 1];
    const inheritedSupplier = normalizeSupplier(last?.supplier) ?? "";

    setSelected({
      ...selected,

      prices: [
        ...selected.prices,

        {
          duration: "",
          priceINR: "",
          resellerPrice: "",

          supplier: inheritedSupplier,

          // Seller 1 product id is the same for every duration of a product, so inherit it.
          seller1Pid:
            inheritedSupplier === "SELLER1" ? String(last?.seller1Pid || "") : "",
          seller1Duration: "",

          seller2VariantId: "", seller3ProductId: "",
        },
      ],
    });
  }

  function moveDuration(index: number, dir: -1 | 1) {
    if (!selected) return;
    const j = index + dir;
    if (j < 0 || j >= selected.prices.length) return;
    const prices = [...selected.prices];
    [prices[index], prices[j]] = [prices[j], prices[index]];
    setSelected({ ...selected, prices });
  }

  function removeDuration(index: number) {
    if (!selected) return;

    if (selected.prices.length <= 1) {
      alert("A product must have at least one duration.");
      return;
    }

    setSelected({
      ...selected,

      prices: selected.prices.filter(
        (_, i) => i !== index
      ),
    });
  }

  return (
    <div className="space-y-6">

      {/* HEADER */}

      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">

        <div>
          <h2 className="text-2xl font-bold">
            Product Manager
          </h2>

          <p className="text-sm text-zinc-400 mt-1">
            Manage products, prices, durations and supplier routing.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">

          {isOwner && (
          <button
            onClick={importExistingProducts}
            disabled={importing}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 transition"
          >
            <Upload className="w-4 h-4" />

            {importing
              ? "Importing..."
              : "Import Existing"}
          </button>
          )}

          <button
            onClick={loadProducts}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 transition"
          >
            <RefreshCw className="w-4 h-4" />

            Refresh
          </button>

          {(isOwner || storeApi.jprimeAllowed) && (
            <button
              onClick={newGuildProduct}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-400 text-black font-bold hover:bg-amber-300 transition"
            >
              <Plus className="w-4 h-4" />

              Add Guild Glory
            </button>
          )}

          {isOwner && (
            <button
              onClick={newGloryProduct}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-400 text-black font-bold hover:bg-amber-300 transition"
            >
              <Plus className="w-4 h-4" />

              Add Glory Launch
            </button>
          )}

          <button
            onClick={newProduct}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-500 text-black font-bold hover:bg-cyan-400 transition"
          >
            <Plus className="w-4 h-4" />

            Add Product
          </button>

        </div>
      </div>

      {/* PRODUCT LIST */}

      {loading ? (

        <div className="p-10 text-center text-zinc-400">
          Loading products...
        </div>

      ) : products.length === 0 ? (

        <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-10 text-center">

          <p className="text-zinc-400 mb-5">
            No products are in the new catalog yet.
          </p>

          {isOwner && (
          <button
            onClick={importExistingProducts}
            className="px-5 py-3 rounded-xl bg-cyan-500 text-black font-bold"
          >
            Import Existing Products
          </button>
          )}

        </div>

      ) : (

        <div className="grid gap-3">

          {categoriesFor(products.map((x) => x.category)).flatMap((cat) => products.filter((x) => x.category === cat)).map((product, viewIndex, viewList) => {

            const expanded =
              expandedProduct === product.id;
            const firstOfType = viewIndex === 0 || viewList[viewIndex - 1].category !== product.category;
            const sameType = viewList.filter((x) => x.category === product.category);
            const posInType = sameType.findIndex((x) => x.id === product.id);

            return (
              <Fragment key={product.id}>
              {firstOfType && (
                <div className="mt-3 flex items-center gap-2 border-b border-zinc-800 pb-1.5 text-sm font-bold uppercase tracking-wider text-violet-300">
                  {categoryLabel(product.category)}
                  <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[11px] font-semibold text-zinc-300">{sameType.length}</span>
                </div>
              )}
              <div
                className={`border border-zinc-800 bg-zinc-950 rounded-2xl overflow-hidden ${product.hidden ? "opacity-60" : ""}`}
              >

                <div className="p-4 flex items-center justify-between gap-4">

                  <button
                    onClick={() =>
                      setExpandedProduct(
                        expanded ? null : product.id
                      )
                    }
                    className="flex items-center gap-3 text-left flex-1 min-w-0"
                  >

                    {expanded ? (
                      <ChevronUp className="w-5 h-5 shrink-0" />
                    ) : (
                      <ChevronDown className="w-5 h-5 shrink-0" />
                    )}

                    <div className="min-w-0">

                      <div className="font-semibold truncate">
                        {product.name}
                      </div>

                      <div className="text-xs text-zinc-500 mt-1">
                        {product.id} •{" "}
                        {categoryLabel(product.category)} •{" "}
                        {product.prices.length} duration
                        {product.prices.length !== 1
                          ? "s"
                          : ""}
                      </div>

                    </div>

                  </button>

                  <div className="flex items-center gap-2 shrink-0">

                    <span
                      className={`text-xs px-2 py-1 rounded-full ${
                        product.status === "ONLINE"
                          ? "bg-green-500/10 text-green-400"
                          : "bg-yellow-500/10 text-yellow-400"
                      }`}
                    >
                      {product.status}
                    </span>
                    {product.hidden && <span className="text-xs px-2 py-1 rounded-full bg-amber-500/10 text-amber-300">HIDDEN</span>}

                    <button
                      onClick={() => moveProduct(product.id, -1)}
                      disabled={posInType === 0}
                      title="Move up"
                      className="p-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-30"
                    >
                      <ChevronUp className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => moveProduct(product.id, 1)}
                      disabled={posInType === sameType.length - 1}
                      title="Move down"
                      className="p-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-30"
                    >
                      <ChevronDown className="w-4 h-4" />
                    </button>

                    <button
                      onClick={() =>
                        editProduct(product)
                      }
                      className="px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-sm"
                    >
                      Edit
                    </button>

                    <button
                      onClick={() => toggleHidden(product.id, !product.hidden)}
                      title={product.hidden ? "Hidden from the home page. Click to show it." : "Visible on the home page. Click to hide it."}
                      className={`px-3 py-2 rounded-lg text-sm ${product.hidden ? "bg-amber-500/20 text-amber-300 hover:bg-amber-500/30" : "bg-zinc-800 hover:bg-zinc-700"}`}
                    >
                      {product.hidden ? "Show" : "Hide"}
                    </button>

                    <button
                      onClick={() => cloneProduct(product)}
                      title="Clone: copy this product, then change name / category"
                      className="px-3 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-sm"
                    >
                      Clone
                    </button>

                    <button
                      onClick={() =>
                        deleteProduct(product)
                      }
                      className="p-2 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>

                  </div>
                </div>

                {expanded && (
                  <div className="border-t border-zinc-800 p-4 space-y-3">

                    <div className="text-sm text-zinc-400">
                      <span className="text-white">
                        Features:
                      </span>{" "}
                      {product.features.join(", ") ||
                        "None"}
                    </div>

                    <div className="text-sm text-zinc-400">
                      <span className="text-white">
                        Video:
                      </span>{" "}
                      {product.videoUrl ||
                        "No video URL"}
                    </div>

                    {product.prices.map(
                      (tier, index) => (
                        <div
                          key={index}
                          className="rounded-xl bg-zinc-900 p-3"
                        >
                          <div className="font-medium">
                            {tier.duration}
                          </div>

                          <div className="text-xs text-zinc-500 mt-1">
                            ₹{tier.priceINR} • Reseller ₹
                            {tier.resellerPrice || "0"} •{" "}
                            {tier.supplier || "SUPPLIER NOT SET"}
                            {tier.supplier === "LOCAL" &&
                            (hasSeller1Config(tier) || hasSeller2Config(tier))
                              ? " ⚠ Seller IDs saved"
                              : ""}
                          </div>
                        </div>
                      )
                    )}

                  </div>
                )}

              </div>
              </Fragment>
            );
          })}

        </div>
      )}

      {/* EDITOR */}

      {showEditor && selected && (

        <div className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm overflow-y-auto p-4">

          <div className="max-w-5xl mx-auto my-8 bg-zinc-950 border border-zinc-800 rounded-3xl shadow-2xl">

            {/* EDITOR HEADER */}

            <div className="sticky top-0 z-10 bg-zinc-950 border-b border-zinc-800 px-6 py-5 flex items-center justify-between">

              <div>
                <h3 className="text-xl font-bold">
                  {selected.name
                    ? "Edit Product"
                    : "Add Product"}
                </h3>

                <p className="text-xs text-zinc-500 mt-1">
                  Customer-facing design remains unchanged.
                </p>
              </div>

              <button
                onClick={() => {
                  setShowEditor(false);
                  setSelected(null);
                }}
                className="p-2 rounded-xl hover:bg-zinc-800"
              >
                <X className="w-5 h-5" />
              </button>

            </div>

            <div className="p-6 space-y-8">

              {/* BASIC DETAILS */}

              <section>

                <h4 className="font-bold text-lg mb-4">
                  Basic Details
                </h4>

                <div className="grid md:grid-cols-2 gap-4">

                  <div>
                    <label className="text-xs text-zinc-400">
                      Product ID
                    </label>

                    <input
                      value={selected.id}
                      readOnly={!isOwner && selected.prices.some((t) => t.supplier === "JPRIME" && t.jprimeProductId)}
                      onChange={(e) =>
                        updateSelected(
                          "id",
                          e.target.value
                        )
                      }
                      className="w-full mt-1 p-3 rounded-xl bg-zinc-900 border border-zinc-800 outline-none focus:border-cyan-500 read-only:opacity-60"
                      placeholder="example-product"
                    />
                    {!isOwner && selected.prices.some((t) => t.supplier === "JPRIME" && t.jprimeProductId) && (
                      <p className="mt-1 text-[11px] text-zinc-500">Locked for {storeApi.stockName || "JPRIME"} API stock.</p>
                    )}
                  </div>

                  <div>
                    <label className="text-xs text-zinc-400">
                      Product Name
                    </label>

                    <input
                      value={selected.name}
                      onChange={(e) =>
                        updateSelected(
                          "name",
                          e.target.value
                        )
                      }
                      className="w-full mt-1 p-3 rounded-xl bg-zinc-900 border border-zinc-800 outline-none focus:border-cyan-500"
                      placeholder="Product name"
                    />
                  </div>

                  <div>
                    <label className="text-xs text-zinc-400">
                      Category
                    </label>

                    <select
                      value={selected.category}
                      onChange={(e) => {
                        if (e.target.value === "__new__") {
                          const name = window.prompt("New category name (example: Gaming Tools)");
                          const slug = normalizeCategory(name);
                          if (!slug) return;
                          updateSelected("category", slug);
                          return;
                        }
                        updateSelected("category", e.target.value);
                      }}
                      className="w-full mt-1 p-3 rounded-xl bg-zinc-900 border border-zinc-800"
                    >
                      {categoriesFor([...products.map((p) => p.category), selected.category]).map((c) => (
                        <option key={c} value={c}>{categoryLabel(c)}</option>
                      ))}
                      <option value="__new__">+ New category...</option>
                    </select>
                    <p className="mt-1 text-[11px] text-zinc-500">A new category shows as its own tab on your website once it has a product.</p>
                  </div>

                  {isOwner ? (
                  <div>
                    <label className="text-xs text-zinc-400">
                      Delivery (from durations)
                    </label>

                    <div className="w-full mt-1 p-3 rounded-xl bg-zinc-900 border border-zinc-800 text-sm text-zinc-300">
                      {selected.prices.length === 0
                        ? "No durations yet"
                        : (() => {
                            const modes = selected.prices.map((t) =>
                              deliveryModeForTier(t, undefined)
                            );
                            const api = modes.filter((m) => m === "API").length;
                            if (api === modes.length) return isOwner ? "API (bb team admin / whitex seller hub)" : "API";
                            if (api === 0) return "LOCAL STOCK";
                            return "MIXED (set per duration below)";
                          })()}
                    </div>
                  </div>
                  ) : (
                  <div>
                    <label className="text-xs text-zinc-400">Delivery (from durations)</label>
                    <select
                      value={commonSupplier}
                      onChange={(e) => setSource(e.target.value)}
                      className="w-full mt-1 p-3 rounded-xl bg-zinc-900 border border-zinc-800"
                    >
                      <option value="" disabled>{commonSupplier === "" ? "Choose where keys come from..." : ""}</option>
                      <option value="LOCAL">Local Stock (keys I add myself)</option>
                      {storeApi.sellers.filter((x) => x.keyReady).map((x) => (
                        <option key={x.seller} value={x.seller}>{x.name} (my own API)</option>
                      ))}
                      {storeApi.jprimeAllowed
                        ? <option value="JPRIME">{storeApi.stockName || "JPRIME"} API stock ({storeApi.subStore ? "use your co-admin products" : "use platform products"})</option>
                        : <option value="JPRIME" disabled>{storeApi.stockName || "JPRIME"} API stock (connect your wallet in Subscription first)</option>}
                    </select>
                  </div>
                  )}

                  <div>
                    <label className="text-xs text-zinc-400">
                      Status
                    </label>

                    <select
                      value={selected.status}
                      onChange={(e) =>
                        updateSelected(
                          "status",
                          e.target.value
                        )
                      }
                      className="w-full mt-1 p-3 rounded-xl bg-zinc-900 border border-zinc-800"
                    >
                      <option value="ONLINE">
                        ONLINE
                      </option>

                      <option value="MAINTENANCE">
                        MAINTENANCE
                      </option>
                    </select>
                  </div>

                  <div>
                    <label className="text-xs text-zinc-400">
                      Update Channel
                    </label>

                    <input
                      value={
                        selected.updateChannel
                      }
                      onChange={(e) =>
                        updateSelected(
                          "updateChannel",
                          e.target.value
                        )
                      }
                      className="w-full mt-1 p-3 rounded-xl bg-zinc-900 border border-zinc-800"
                      placeholder="Telegram / WhatsApp / Discord"
                    />
                  </div>

                </div>

              </section>

              {!isOwner && commonSupplier === "JPRIME" && (
                <section className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5 space-y-3">
                  <h4 className="font-bold text-lg">{storeApi.stockName || "JPRIME"} products</h4>
                  <p className="text-xs text-zinc-400">Choose a {storeApi.stockName || "JPRIME"} product. Its durations appear below with your cost. Then set your own selling prices. The product name is filled in for you: change it to any name you like.</p>
                  <select
                    value={selected.prices.find((t) => t.jprimeProductId)?.jprimeProductId || ""}
                    onChange={(e) => pickJprimeProduct(e.target.value)}
                    className="w-full p-3 rounded-xl bg-zinc-950 border border-zinc-800"
                  >
                    <option value="">Choose a {storeApi.stockName || "JPRIME"} product...</option>
                    {storeApi.catalog.map((c) => <option key={c.productId} value={c.productId}>{c.name}</option>)}
                  </select>
                </section>
              )}

              {/* VIDEO */}

              <section>

                <h4 className="font-bold text-lg mb-4">
                  Video or picture
                </h4>

                <VideoUploader value={selected.videoUrl || ""} onChange={(url) => updateSelected("videoUrl", url)} />
                {!isOwner && (
                  <p className="mt-1 text-[11px] text-zinc-500">Leave video and features blank to use the {storeApi.stockName || "JPRIME"} video and features.</p>
                )}

              </section>

              {/* FEATURES */}

              <section>

                <div className="flex items-center justify-between mb-4">

                  <h4 className="font-bold text-lg">
                    Features
                  </h4>

                  <button
                    onClick={addFeature}
                    className="text-sm px-3 py-2 rounded-lg bg-zinc-800"
                  >
                    + Add Feature
                  </button>

                </div>

                <div className="space-y-2">

                  {selected.features.map(
                    (feature, index) => (

                      <div
                        key={index}
                        className="flex gap-2"
                      >

                        <input
                          value={feature}
                          onChange={(e) =>
                            updateFeature(
                              index,
                              e.target.value
                            )
                          }
                          className="flex-1 p-3 rounded-xl bg-zinc-900 border border-zinc-800"
                          placeholder={`Feature ${
                            index + 1
                          }`}
                        />

                        <button
                          onClick={() =>
                            removeFeature(index)
                          }
                          className="p-3 rounded-xl bg-red-500/10 text-red-400"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>

                      </div>

                    )
                  )}

                </div>

              </section>

              {/* DURATIONS */}

              <section>

                <div className="flex items-center justify-between mb-4">

                  <div>
                    <h4 className="font-bold text-lg">
                      Durations & Supplier Routing
                    </h4>

                    <p className="text-xs text-zinc-500 mt-1">
                      Supplier selection is internal only.
                    </p>
                  </div>

                  <button
                    onClick={addDuration}
                    className="flex items-center gap-2 px-3 py-2 rounded-xl bg-cyan-500 text-black font-bold"
                  >
                    <Plus className="w-4 h-4" />
                    Add Duration
                  </button>

                </div>

                <div className="space-y-5">

                  {selected.prices.map(
                    (tier, index) => (

                      <div
                        key={index}
                        className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5"
                      >

                        <div className="flex items-center justify-between mb-4">

                          <h5 className="font-bold flex items-center gap-2">
                            Duration #{index + 1}
                            <span className="flex items-center gap-1">
                              <button type="button" disabled={index === 0} onClick={() => moveDuration(index, -1)} aria-label="Move duration up" className="rounded-md border border-zinc-700 p-1 text-zinc-300 disabled:opacity-30">
                                <ChevronUp className="w-4 h-4" />
                              </button>
                              <button type="button" disabled={index === selected.prices.length - 1} onClick={() => moveDuration(index, 1)} aria-label="Move duration down" className="rounded-md border border-zinc-700 p-1 text-zinc-300 disabled:opacity-30">
                                <ChevronDown className="w-4 h-4" />
                              </button>
                            </span>
                          </h5>

                          <button
                            onClick={() =>
                              removeDuration(index)
                            }
                            className="text-red-400 text-sm flex items-center gap-1"
                          >
                            <Trash2 className="w-4 h-4" />
                            Remove
                          </button>

                        </div>

                        <div className="grid md:grid-cols-3 gap-4">

                          <div>
                            <label className="text-xs text-zinc-400">
                              Customer Duration
                            </label>

                            <input
                              value={tier.duration}
                              readOnly={!isOwner && tier.supplier === "JPRIME"}
                              onChange={(e) =>
                                updateTier(
                                  index,
                                  "duration",
                                  e.target.value
                                )
                              }
                              className="w-full mt-1 p-3 rounded-xl bg-zinc-950 border border-zinc-800 read-only:opacity-60"
                              placeholder="1 day"
                            />
                          </div>

                          <div>
                            <label className="text-xs text-zinc-400">
                              Customer Price ₹
                            </label>

                            <input
                              type="text" inputMode="decimal"
                              value={tier.priceINR}
                              onChange={(e) =>
                                updateTier(
                                  index,
                                  "priceINR",
                                  e.target.value.replace(",", ".").replace(/[^0-9.]/g, "")
                                )
                              }
                              className="w-full mt-1 p-3 rounded-xl bg-zinc-950 border border-zinc-800"
                              placeholder="40"
                            />
                          </div>

                          <div>
                            <label className="text-xs text-zinc-400">
                              Reseller Price ₹
                            </label>

                            <input
                              type="text" inputMode="decimal"
                              value={
                                tier.resellerPrice || ""
                              }
                              onChange={(e) =>
                                updateTier(
                                  index,
                                  "resellerPrice",
                                  e.target.value.replace(",", ".").replace(/[^0-9.]/g, "")
                                )
                              }
                              className="w-full mt-1 p-3 rounded-xl bg-zinc-950 border border-zinc-800"
                              placeholder="28"
                            />
                          </div>

                        </div>

                        {/* SUPPLIER (owner only: co-admins choose one delivery source for the whole product) */}

                        {isOwner && (<div className="mt-5">

                          <label className="text-xs text-zinc-400">
                            Internal Supplier
                          </label>

                          <select
                            value={tier.supplier || ""}
                            onChange={(e) =>
                              updateTier(
                                index,
                                "supplier",
                                e.target.value
                              )
                            }
                            className={`w-full mt-1 p-3 rounded-xl bg-zinc-950 border ${
                              tier.supplier
                                ? "border-zinc-800"
                                : "border-amber-500/60"
                            }`}
                          >
                            <option value="" disabled>
                              Select supplier...
                            </option>

                            <option value="LOCAL">
                              Local Stock
                            </option>

                            {isOwner ? (
                              <>
                                <option value="SELLER1">
                                  bb team admin
                                </option>

                                <option value="SELLER2">
                                  whitex seller hub
                                </option>

                                <option value="SELLER3">
                                  tahir seller
                                </option>

                                <option value="SELLER4">
                                  sarif team
                                </option>

                                <option value="SELLER5">
                                  dripguru
                                </option>

                                <option value="SELLER6">
                                  Tahir fix
                                </option>
                              </>
                            ) : (
                              <>
                                {storeApi.jprimeAllowed ? (
                                  <option value="JPRIME">{storeApi.stockName || "JPRIME"} API stock</option>
                                ) : (
                                  <option value="" disabled>{storeApi.stockName || "JPRIME"} API stock ({storeApi.subStore ? "ask your co-admin to enable" : "ask the platform owner to enable"})</option>
                                )}
                                {storeApi.sellers.filter((x) => x.keyReady).map((x) => (
                                  <option key={x.seller} value={x.seller}>{x.name} (my own key)</option>
                                ))}
                              </>
                            )}
                          </select>

                        </div>)}

                        {/* JPRIME API STOCK: read-only line (the product is chosen once, above) */}
                        {tier.supplier === "JPRIME" && (() => {
                          const src = storeApi.catalog.find((c) => c.productId === tier.jprimeProductId);
                          const cost = src?.tiers.find((t) => t.duration === tier.jprimeDuration)?.cost;
                          return <p className="mt-4 text-xs text-amber-300">{storeApi.stockName || "JPRIME"} {tier.jprimeDuration || tier.duration}{cost ? ` · your cost ₹${cost} is taken from your wallet for each sale` : ""}. Set your own selling price above.</p>;
                        })()}

                        {/* SELLER 1 */}

                        {tier.supplier ===
                          "SELLER1" && (

                          <div className="mt-4 grid md:grid-cols-2 gap-4">

                            <div>
                              <label className="text-xs text-zinc-400">
                                bb team admin PID
                              </label>

                              <input
                                value={
                                  tier.seller1Pid ||
                                  ""
                                }
                                onChange={(e) =>
                                  updateTier(
                                    index,
                                    "seller1Pid",
                                    e.target.value
                                  )
                                }
                                className="w-full mt-1 p-3 rounded-xl bg-zinc-950 border border-zinc-800"
                                placeholder="62"
                              />
                            </div>

                            <div>
                              <label className="text-xs text-zinc-400">
                                bb team admin Duration
                              </label>

                              <input
                                value={
                                  tier.seller1Duration ||
                                  ""
                                }
                                onChange={(e) =>
                                  updateTier(
                                    index,
                                    "seller1Duration",
                                    e.target.value
                                  )
                                }
                                className="w-full mt-1 p-3 rounded-xl bg-zinc-950 border border-zinc-800"
                                placeholder="30 Days NONROOT"
                              />
                            </div>

                          </div>
                        )}

                        {/* SELLER 2 */}

                        {tier.supplier ===
                          "SELLER2" && (

                          <div className="mt-4">

                            <label className="text-xs text-zinc-400">
                              whitex seller hub Variant ID
                            </label>

                            <input
                              value={
                                tier.seller2VariantId ||
                                ""
                              }
                              onChange={(e) =>
                                updateTier(
                                  index,
                                  "seller2VariantId",
                                  e.target.value
                                )
                              }
                              className="w-full mt-1 p-3 rounded-xl bg-zinc-950 border border-zinc-800"
                              placeholder="167"
                            />

                          </div>
                        )}

                        {/* SELLER 3 (tahir seller): numeric product_id from its catalog */}

                        {tier.supplier ===
                          "SELLER3" && (

                          <div className="mt-4">

                            <label className="text-xs text-zinc-400">
                              tahir seller Product ID (number from its catalog)
                            </label>

                            <input
                              inputMode="numeric"
                              value={
                                tier.seller3ProductId ||
                                ""
                              }
                              onChange={(e) =>
                                updateTier(
                                  index,
                                  "seller3ProductId",
                                  e.target.value.replace(/[^0-9]/g, "")
                                )
                              }
                              className="w-full mt-1 p-3 rounded-xl bg-zinc-950 border border-zinc-800"
                              placeholder="62"
                            />

                          </div>
                        )}

                        {/* SELLER 6 (Tahir fix): numeric product_id from its catalog */}

                        {tier.supplier === "SELLER6" && (
                          <div className="mt-4">
                            <label className="text-xs text-zinc-400">
                              Tahir fix Product ID (number from its catalog, e.g. 2)
                            </label>
                            <input
                              value={tier.seller6ProductId || ""}
                              onChange={(e) => updateTier(index, "seller6ProductId", e.target.value.replace(/[^0-9]/g, ""))}
                              className="w-full mt-1 p-3 rounded-xl bg-zinc-950 border border-zinc-800"
                              placeholder="2"
                            />
                          </div>
                        )}

                        {/* SELLER 5 (dripguru): the SKU from its catalog */}

                        {tier.supplier === "SELLER5" && (
                          <div className="mt-4">
                            <label className="text-xs text-zinc-400">
                              dripguru SKU (apiCode from its product list, e.g. SANDBOX-DEMO-30D)
                            </label>
                            <input
                              value={tier.seller5ProductId || ""}
                              onChange={(e) => updateTier(index, "seller5ProductId", e.target.value.replace(/[^A-Za-z0-9._-]/g, ""))}
                              className="w-full mt-1 p-3 rounded-xl bg-zinc-950 border border-zinc-800"
                              placeholder="PRODUCT-30D"
                            />
                          </div>
                        )}

                        {/* SELLER 4 (sarif team, owner only): numeric product_id from its catalog */}

                        {tier.supplier === "SELLER4" && (
                          <div className="mt-4">
                            <label className="text-xs text-zinc-400">
                              sarif team Product ID (number from its catalog, e.g. 483829)
                            </label>
                            <input
                              inputMode="numeric"
                              value={tier.seller4ProductId || ""}
                              onChange={(e) => updateTier(index, "seller4ProductId", e.target.value.replace(/[^0-9]/g, ""))}
                              className="w-full mt-1 p-3 rounded-xl bg-zinc-950 border border-zinc-800"
                              placeholder="483829"
                            />
                          </div>
                        )}

                      </div>

                    )
                  )}

                </div>

              </section>

              {/* SAVE */}

              <div className="flex flex-col sm:flex-row gap-3 pt-4 border-t border-zinc-800">

                <button
                  onClick={saveProduct}
                  disabled={saving}
                  className="flex-1 flex items-center justify-center gap-2 p-4 rounded-xl bg-cyan-500 text-black font-black hover:bg-cyan-400 disabled:opacity-50"
                >
                  <Save className="w-5 h-5" />

                  {saving
                    ? "Saving..."
                    : "Save Product"}
                </button>

                <button
                  onClick={() => {
                    setShowEditor(false);
                    setSelected(null);
                  }}
                  className="px-6 py-4 rounded-xl bg-zinc-800 hover:bg-zinc-700"
                >
                  Cancel
                </button>

              </div>

            </div>

          </div>

        </div>
      )}

    </div>
  );
}