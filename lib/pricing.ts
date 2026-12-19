import { loadSiteMode, siteVip } from "@/lib/site-mode";
import { tdb } from "@/lib/tenant-db";
import { OWNER_TENANT_ID } from "@/lib/tenant";
import { allProducts } from "@/lib/products";
import { normalizeRole } from "@/lib/auth";
import { applyPercentOff, findCoupon } from "@/lib/coupons";
import { loadCoupons } from "@/lib/coupons-server";
import { isVipUser, loadVipRole, round2, vipKey } from "@/lib/vip-role";

/**
 * Trusted, server-side price + status resolution.
 * Mirrors what the storefront displays so customers pay exactly what they see,
 * but never trusts any price/amount sent by the browser.
 *
 * Order: catalog (or lib/products.ts fallback) -> product_prices override
 * -> reseller VIP override (resellers only) -> reseller price, else retail
 * -> coupon code (only when the buyer typed one; not for resellers).
 */

const STATUS_ROW = "__status__";

export type TrustedQuote =
  | {
      ok: true;
      price: number;
      status: "ONLINE" | "MAINTENANCE";
      fulfillmentType: "API" | "LOCAL" | null;
      coupon?: { code: string; percent: number; originalPrice: number };
    }
  | { ok: false; error: string; httpStatus: number };

function parseRupees(value: unknown): number | null {
  const n = parseFloat(String(value ?? "").replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? n : null;
}

type Tier = { duration: string; priceINR: unknown; resellerPrice?: unknown };

async function loadProduct(tenantId: string, productName: string): Promise<{
  tiers: Tier[];
  status: "ONLINE" | "MAINTENANCE";
  fulfillmentType: "API" | "LOCAL" | null;
} | null> {
  const { data, error } = await tdb(tenantId)
    .from("products_catalog")
    .select("name, data")
    .eq("name", productName)
    .maybeSingle();

  if (!error && data) {
    const d: any = data.data && typeof data.data === "object" ? data.data : {};
    return {
      tiers: Array.isArray(d.prices) ? d.prices : [],
      status: String(d.status || "").toUpperCase() === "MAINTENANCE" ? "MAINTENANCE" : "ONLINE",
      fulfillmentType:
        d.fulfillmentType === "API" || d.fulfillmentType === "LOCAL" ? d.fulfillmentType : null,
    };
  }

  // Legacy built-in product list belongs to the owner store only.
  if (tenantId !== OWNER_TENANT_ID) return null;
  const legacy = allProducts.find((p) => p.name === productName);
  if (!legacy) return null;
  return {
    tiers: legacy.prices,
    status: legacy.status,
    fulfillmentType: legacy.fulfillmentType ?? null,
  };
}

export async function getTrustedQuote(params: {
  tenantId: string;
  username: string;
  role: string;
  productName: string;
  duration: string;
  coupon?: string;
}): Promise<TrustedQuote> {
  const productName = String(params.productName || "").trim();
  const duration = String(params.duration || "").trim();
  const role = normalizeRole(params.role);

  if (!productName || !duration || duration === STATUS_ROW) {
    return { ok: false, error: "Invalid product.", httpStatus: 400 };
  }

  const product = await loadProduct(params.tenantId, productName);
  if (!product) return { ok: false, error: "Product not found.", httpStatus: 404 };

  const tier = product.tiers.find((t) => String(t?.duration ?? "").trim() === duration);
  if (!tier) return { ok: false, error: "Duration not available.", httpStatus: 404 };

  let retail = parseRupees(tier.priceINR);
  let reseller = tier.resellerPrice != null ? parseRupees(tier.resellerPrice) : null;
  let status = product.status;

  const { data: rows, error: rowsError } = await tdb(params.tenantId)
    .from("product_prices")
    .select("duration, price_inr, reseller_price")
    .eq("product_name", productName);

  if (rowsError) {
    console.error("PRICE OVERRIDE LOOKUP ERROR:", rowsError.message);
    return { ok: false, error: "Could not verify price.", httpStatus: 503 };
  }

  for (const row of (rows || []) as any[]) {
    if (row.duration === STATUS_ROW) {
      status = Number(row.price_inr) === 1 ? "MAINTENANCE" : "ONLINE";
      continue;
    }
    if (String(row.duration ?? "").trim() === duration) {
      const p = Number(row.price_inr);
      if (Number.isFinite(p)) retail = round2(p);
      if (row.reseller_price != null && Number.isFinite(Number(row.reseller_price))) {
        reseller = round2(Number(row.reseller_price));
      }
    }
  }

  let price = retail;

  if (role === "reseller") {
    price = reseller ?? retail;

    // VIP role price (common for every VIP reseller); a reseller's individual price below still wins.
    const vipRole = await loadVipRole(params.tenantId);
    if (isVipUser(vipRole, params.username) || siteVip(await loadSiteMode(params.tenantId), params.username, "reseller")) {
      const vp = vipRole.prices[vipKey(productName, duration)];
      if (vp && vp > 0) price = vp;
    }

    const { data: vip, error: vipError } = await tdb(params.tenantId)
      .from("reseller_price_overrides")
      .select("reseller_price")
      .eq("username", params.username)
      .eq("product_name", productName)
      .eq("duration", duration)
      .maybeSingle();

    if (vipError) {
      console.error("VIP PRICE LOOKUP ERROR:", vipError.message);
      return { ok: false, error: "Could not verify price.", httpStatus: 503 };
    }

    if (vip && Number.isFinite(Number(vip.reseller_price))) {
      price = Number(vip.reseller_price);
    }
  }

  if (price === null || !Number.isFinite(price) || price <= 0) {
    return { ok: false, error: "This item is not available for purchase.", httpStatus: 409 };
  }

  // Coupon code: applied ONLY when the buyer typed one. A wrong/expired code stops the purchase
  // (it never silently charges a different price than the page showed).
  let couponApplied: { code: string; percent: number; originalPrice: number } | undefined;
  const couponInput = String(params.coupon ?? "").trim();

  if (couponInput) {
    if (role === "reseller") {
      return { ok: false, error: "Coupon codes are not available for reseller accounts.", httpStatus: 400 };
    }

    const loaded = await loadCoupons(params.tenantId);
    if (!loaded.ok) return { ok: false, error: "Could not verify price.", httpStatus: 503 };

    const found = findCoupon(loaded.coupons, couponInput, productName, new Date());
    if (!found) {
      return { ok: false, error: "This coupon code is not valid for this product.", httpStatus: 400 };
    }

    const original = price;
    price = applyPercentOff(price, found.percent);
    couponApplied = { code: found.code, percent: found.percent, originalPrice: original };
  }

  return {
    ok: true,
    price: Math.round(price * 100) / 100,
    status,
    fulfillmentType: product.fulfillmentType,
    ...(couponApplied ? { coupon: couponApplied } : {}),
  };
}
