import { NextRequest, NextResponse } from "next/server";
import { tdb } from "@/lib/tenant-db";
import { requireTenantAdmin } from "@/lib/auth";
import { OWNER_TENANT_ID } from "@/lib/tenant";
import { allProducts } from "@/lib/products";
import { sortRows } from "@/lib/product-order";
import { countLocalStock, fetchAllUnusedStock } from "@/lib/stock";
import { stockCountKey } from "@/lib/delivery";
import { cleanProductText } from "@/lib/text-clean";
import { adminResetPassword, createAccount, deleteUser, issueResetCode, resetRequestInfo } from "@/lib/user-admin";
import { creditWallet, debitWallet, getBalance, logWalletTransaction } from "@/lib/wallet";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const STATUS_ROW = "__status__";
// Platform owner may promote to admin; a co-admin can only manage customers/resellers,
// so a store can never mint admins or co-admins (privilege escalation).
const OWNER_ROLES = ["user", "reseller", "admin"];
const TENANT_ROLES = ["user", "reseller"];

/** The database answers at most 1000 rows per request: read in pages so big stores are never cut off. */
async function pageAll(make: (from: number, to: number) => PromiseLike<{ data: any; error: any }>, max: number): Promise<{ data: any[]; error: any }> {
  const out: any[] = [];
  for (let from = 0; from < max; from += 1000) {
    const r = await make(from, Math.min(from + 999, max - 1));
    if (r.error) return { data: [], error: r.error };
    const rows = (r.data as any[]) || [];
    out.push(...rows);
    if (rows.length < 1000) break;
  }
  return { data: out, error: null };
}

function fail(error: string, status = 400) {
  return NextResponse.json({ success: false, error }, { status, headers: NO_STORE });
}

/**
 * GET  /api/admin/data  -> everything the admin dashboard needs (admin session required).
 * POST /api/admin/data  -> { action, ... } admin mutations. Every call re-checks the admin session.
 * Password hashes are NEVER returned.
 */
export async function GET(request: NextRequest) {
  const auth = await requireTenantAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const db = tdb(auth.tenant.id);
    // ?only=prices : the Products page only needs the price rows. Skips stock, users and 5000 purchases (much faster).
    if (new URL(request.url).searchParams.get("only") === "prices") {
      const pr = await db.from("product_prices").select("*");
      if (pr.error) return fail("Could not load prices.", 500);
      return NextResponse.json({ success: true, priceRows: pr.data || [] }, { headers: NO_STORE });
    }
    // Stock is read page by page: a plain select() stops at the database's 1000-row response cap,
    // which silently hid keys from the Stock Keys list and the Stock Matrix.
    const [stock, users, wallets, purchases, prices, catalog] = await Promise.all([
      fetchAllUnusedStock(auth.tenant.id),
      pageAll((a, b) => db.from("users").select("*").order("id", { ascending: true }).range(a, b), 50000),
      pageAll((a, b) => db.from("wallets").select("username, balance").order("username", { ascending: true }).range(a, b), 50000),
      pageAll((a, b) => db.from("purchase_history").select("*").order("id", { ascending: false }).range(a, b), 2500),
      db.from("product_prices").select("*"),
      db.from("products_catalog").select("product_id, name, data").order("id", { ascending: true }),
    ]);

    // Guild Glory credits/tokens are kept as hidden wallet rows (gg:/ggt:); they are not customer wallets.
    if (Array.isArray(wallets.data)) wallets.data = wallets.data.filter((w: any) => !/^ggt?:/.test(String(w?.username ?? "")));

    const firstError =
      (stock.ok ? null : { message: stock.error }) ||
      users.error ||
      wallets.error ||
      purchases.error ||
      prices.error ||
      catalog.error;
    if (firstError) {
      console.error("ADMIN DATA ERROR:", firstError.message);
      return fail("Could not load admin data.", 500);
    }

    const stockKeys = stock.ok ? stock.data : [];
    const pc = await db.from("purchase_history").select("id", { count: "exact", head: true });
    const purchaseTotal = !pc.error && typeof pc.count === "number" ? pc.count : (purchases.data || []).length;

    const safeUsers = (users.data || []).map((u: any) => {
      const { password, ...rest } = u;
      return rest;
    });

    const catalogProducts = sortRows((catalog.data || []) as any[])
      .map((row: any) => {
        const product = row?.data && typeof row.data === "object" ? row.data : null;
        if (!product) return null;
        return { ...product, id: String(product.id || row.product_id || ""), name: String(product.name || row.name || "") };
      })
      .filter((product: any) => Boolean(product?.id && product?.name && Array.isArray(product?.prices)));

    // Quick-control tabs use the live catalog. The built-in list remains only as a fallback
    // for an empty catalog; importing it is handled separately by /api/admin/legacy-products.
    const dashboardProducts = catalogProducts.length
      ? catalogProducts
      : auth.tenant.id === OWNER_TENANT_ID
        ? allProducts
        : [];

    // Diagnostics only (read-only): unused keys whose product + duration match NO catalogue entry,
    // even after ignoring letter case and extra spaces. These are the keys a customer can never receive.
    const knownPairs = new Set<string>();
    for (const product of dashboardProducts as any[]) {
      for (const tier of Array.isArray(product?.prices) ? product.prices : []) {
        knownPairs.add(stockCountKey(product?.name, tier?.duration));
      }
    }
    const unmatched = new Map<string, { product_name: string; duration: string; count: number }>();
    for (const row of stockKeys as any[]) {
      if (knownPairs.has(stockCountKey(row.product_name, row.duration))) continue;
      const k = `${row.product_name}::${row.duration}`;
      const entry = unmatched.get(k);
      if (entry) entry.count += 1;
      else unmatched.set(k, { product_name: String(row.product_name ?? ""), duration: String(row.duration ?? ""), count: 1 });
    }

    return NextResponse.json(
      {
        success: true,
        keys: stockKeys,
        unmatchedStock: Array.from(unmatched.values()).slice(0, 100),
        users: safeUsers,
        wallets: wallets.data || [],
        purchases: purchases.data || [],
        purchaseTotal,
        priceRows: prices.data || [],
        products: dashboardProducts,
        me: { username: auth.user.username },
      },
      { headers: NO_STORE }
    );
  } catch (e) {
    console.error("ADMIN DATA EXCEPTION:", e instanceof Error ? e.message : "unknown");
    return fail("Could not load admin data.", 500);
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireTenantAdmin(request);
  if (!auth.ok) return auth.response;

  try {
    const tenantId = auth.tenant.id;
    const db = tdb(tenantId);
    const body = await request.json().catch(() => ({}));
    const action = String(body?.action || "");
    // Product names/durations are matching KEYS. New stores get them cleaned (fancy fonts, hidden characters);
    // the owner store's existing data is left exactly as it is.
    const key = (v: unknown) => (tenantId === OWNER_TENANT_ID ? String(v ?? "").trim() : cleanProductText(v));

    /* ---------- stock ---------- */
    if (action === "stock_count") {
      const result = await countLocalStock(auth.tenant.id, String(body.product_name || ""), String(body.duration || ""), { fresh: true });
      if (!result.ok) return fail("Could not count stock.", 500);
      return NextResponse.json({ success: true, count: result.data }, { headers: NO_STORE });
    }

    if (action === "add_stock") {
      const productName = key(body.product_name);
      const duration = key(body.duration);
      const keys: string[] = (Array.isArray(body.keys) ? body.keys : [])
        .map((k: unknown) => String(k ?? "").trim())
        .filter(Boolean)
        .slice(0, 2000);

      if (!productName || !duration || keys.length === 0) return fail("Missing product, duration or keys.");

      const { error } = await db.from("stock_keys").insert(
        keys.map((key_code) => ({ product_name: productName, duration, key_code, is_used: false }))
      );
      if (error) {
        console.error("ADD STOCK ERROR:", error.message);
        return fail("Could not add stock.", 500);
      }
      return NextResponse.json({ success: true }, { headers: NO_STORE });
    }

    if (action === "delete_stock") {
      const id = Number(body.id);
      if (!Number.isFinite(id)) return fail("Invalid id.");
      const { error } = await db.from("stock_keys").delete().eq("id", id);
      if (error) return fail("Could not delete key.", 500);
      return NextResponse.json({ success: true }, { headers: NO_STORE });
    }

    if (action === "delete_stock_bulk") {
      const ids: number[] = Array.isArray(body.ids) ? Array.from(new Set((body.ids as unknown[]).map(Number).filter((n) => Number.isFinite(n)))).slice(0, 500) : [];
      if (!ids.length) return fail("Nothing ticked.");
      // only UNUSED keys can be deleted here: sold keys stay in the records
      const { data, error } = await db.from("stock_keys").delete().in("id", ids).eq("is_used", false).select("id");
      if (error) return fail("Could not delete keys.", 500);
      return NextResponse.json({ success: true, deleted: (data as any[] | null)?.length ?? 0 }, { headers: NO_STORE });
    }

    /* ---------- prices / status ---------- */
    if (action === "save_prices") {
      const rows: any[] = Array.isArray(body.rows) ? body.rows : [];
      const clean: any[] = [];

      for (const r of rows.slice(0, 200)) {
        const product_name = key(r?.product_name);
        const duration = key(r?.duration);
        const price = Number(r?.price_inr);
        const reseller =
          r?.reseller_price === null || r?.reseller_price === undefined || r?.reseller_price === ""
            ? null
            : Number(r.reseller_price);

        if (!product_name || !duration || duration === STATUS_ROW) return fail("Invalid price row.");
        if (!Number.isFinite(price) || price <= 0) return fail(`Invalid price for "${duration}".`);
        if (reseller !== null && (!Number.isFinite(reseller) || reseller <= 0)) {
          return fail(`Invalid reseller price for "${duration}".`);
        }
        clean.push({ product_name, duration, price_inr: price, reseller_price: reseller });
      }

      if (clean.length === 0) return fail("Nothing to save.");

      const { error } = await db
        .from("product_prices")
        .upsert(clean, { onConflict: "tenant_id,product_name,duration" });
      if (error) {
        console.error("SAVE PRICES ERROR:", error.message);
        return fail("Could not save prices.", 500);
      }
      return NextResponse.json({ success: true }, { headers: NO_STORE });
    }

    if (action === "set_status") {
      const productName = key(body.product_name);
      const status = String(body.status || "");
      if (!productName || (status !== "ONLINE" && status !== "MAINTENANCE")) return fail("Invalid status.");

      const { error } = await db.from("product_prices").upsert(
        {
          product_name: productName,
          duration: STATUS_ROW,
          price_inr: status === "MAINTENANCE" ? 1 : 0,
          reseller_price: null,
        },
        { onConflict: "tenant_id,product_name,duration" }
      );
      if (error) return fail("Could not save status.", 500);
      return NextResponse.json({ success: true }, { headers: NO_STORE });
    }

    /* ---------- users / wallets ---------- */
    if (action === "delete_user") {
      const userId = String(body.userId ?? "").trim();
      if (!userId) return fail("Missing user ID. Refresh the admin page and try again.");
      const r = await deleteUser(tenantId, userId, { id: auth.user.id, username: auth.user.username });
      if (!r.ok) return fail(r.error, r.status);
      return NextResponse.json({ success: true }, { headers: NO_STORE });
    }

    if (action === "reset_password") {
      const userId = String(body.userId ?? "").trim();
      if (!userId) return fail("Missing user ID. Refresh the admin page and try again.");
      const r = await adminResetPassword(tenantId, userId, { id: auth.user.id, username: auth.user.username });
      if (!r.ok) return fail(r.error, r.status);
      return NextResponse.json({ success: true, username: r.username, password: r.password }, { headers: NO_STORE });
    }

    if (action === "create_user") {
      const r = await createAccount(tenantId, { username: body.username, password: body.password, role: body.role, balance: body.balance, email: body.email, mobile: body.mobile }, { id: auth.user.id, username: auth.user.username });
      if (!r.ok) return fail(r.error, r.status);
      return NextResponse.json({ success: true, username: r.username, role: r.role, balance: r.balance, warning: r.warning || undefined }, { headers: NO_STORE });
    }

    if (action === "reset_code") {
      const userId = String(body.userId ?? "").trim();
      if (!userId) return fail("Missing user ID. Refresh the admin page and try again.");
      const r = await issueResetCode(tenantId, userId, { id: auth.user.id, username: auth.user.username });
      if (!r.ok) return fail(r.error, r.status);
      return NextResponse.json({ success: true, username: r.username, code: r.code, hours: r.hours }, { headers: NO_STORE });
    }

    if (action === "password_requests") {
      const info = await resetRequestInfo(tenantId);
      return NextResponse.json({ success: true, users: info.users, verified: info.verified }, { headers: NO_STORE });
    }

    if (action === "update_user") {
      const userId = String(body.userId ?? "").trim();
      if (!userId) return fail("Missing user ID. Refresh the admin page and try again.");

      const { data: target, error: targetError } = await db
        .from("users")
        .select("id, username, role")
        .eq("id", userId)
        .maybeSingle();
      if (targetError || !target) return fail("User not found.", 404);
      const username = String(target.username ?? "");
      if (!username) return fail("This account has no username and cannot have a wallet.");

      if (body.role !== undefined && String(body.role) !== target.role) {
        const role = String(body.role);
        const allowedRoles = tenantId === OWNER_TENANT_ID ? OWNER_ROLES : TENANT_ROLES;
        if (!allowedRoles.includes(role)) return fail("Invalid role.");
        // A store admin cannot change the role of admin/co-admin accounts.
        if (tenantId !== OWNER_TENANT_ID && !TENANT_ROLES.includes(String(target.role ?? "user"))) {
          return fail("You cannot change this account's role.", 403);
        }
        if (String(target.id) === String(auth.user.id)) return fail("You cannot change your own role.");

        const { error } = await db.from("users").update({ role }).eq("id", userId);
        if (error) return fail("Could not update role.", 500);
      }

      const action2 = String(body.balanceAction || "none");
      const amount = Math.round(Number(body.amount) * 100) / 100;

      if ((action2 === "add" || action2 === "remove") && Number.isFinite(amount) && amount > 0) {
        if (amount > 1_000_000) return fail("Amount too large.");

        let newBalance: number | null = null;
        let applied = amount;

        if (action2 === "add") {
          const r = await creditWallet(tenantId, username, amount);
          if (!r.ok) return fail("Could not update wallet.", 500);
          newBalance = r.balance;
        } else {
          const current = await getBalance(tenantId, username);
          if (current === null) return fail("Could not update wallet.", 500);
          applied = Math.min(amount, current); // never below zero (same as before)
          if (applied > 0) {
            const r = await debitWallet(tenantId, username, applied);
            if (!r.ok) return fail("Could not update wallet.", 500);
            newBalance = r.balance;
          }
        }

        if (newBalance !== null) {
          await logWalletTransaction({
            tenantId,
            username,
            type: action2 === "add" ? "credit" : "debit",
            amount: applied,
            balance_after: newBalance,
            description: `Admin ${action2 === "add" ? "added" : "removed"} funds`,
          });
        }
      }

      return NextResponse.json({ success: true }, { headers: NO_STORE });
    }

    return fail("Unknown action.");
  } catch (e) {
    console.error("ADMIN ACTION ERROR:", e instanceof Error ? e.message : "unknown");
    return fail("Admin action failed.", 500);
  }
}
