import { NextRequest, NextResponse } from "next/server";
import { tdb } from "@/lib/tenant-db";
import { requireTenantAdmin } from "@/lib/auth";
import { loadVipRole, saveVipRole, round2 } from "@/lib/vip-role";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
const fail = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status, headers: NO_STORE });

async function resellerNames(tenantId: string): Promise<string[]> {
  const names: string[] = [];
  for (let page = 0; page < 10; page += 1) {
    const { data, error } = await tdb(tenantId).from("users").select("username").eq("role", "reseller").order("username", { ascending: true }).range(page * 1000, page * 1000 + 999);
    if (error) throw new Error("load");
    names.push(...(data || []).map((u: any) => String(u.username)));
    if ((data || []).length < 1000) break;
  }
  return names;
}

/** Usernames that have at least one private price (for the overview counts). */
async function privateUsernames(tenantId: string): Promise<string[]> {
  const set = new Set<string>();
  for (let page = 0; page < 40; page += 1) {
    const { data, error } = await tdb(tenantId).from("reseller_price_overrides").select("username").order("username", { ascending: true }).range(page * 1000, page * 1000 + 999);
    if (error) break;
    for (const r of (data || []) as any[]) set.add(String(r.username));
    if ((data || []).length < 1000) break;
  }
  return Array.from(set);
}

export async function GET(request: NextRequest) {
  const auth = await requireTenantAdmin(request);
  if (!auth.ok) return auth.response;
  const v = await loadVipRole(auth.tenant.id);
  return NextResponse.json({ success: true, users: v.users, prices: v.prices, privateUsers: await privateUsernames(auth.tenant.id) }, { headers: NO_STORE });
}

/** { action: "add"|"remove", usernames: string[] | "ALL" }  or  { action: "prices", prices: { "product::duration": number|null } } */
export async function POST(request: NextRequest) {
  const auth = await requireTenantAdmin(request);
  if (!auth.ok) return auth.response;
  const tenantId = auth.tenant.id;
  const b = await request.json().catch(() => ({}));
  const action = String(b?.action ?? "");
  const v = await loadVipRole(tenantId);

  try {
    if (action === "promote") {
      // any normal user (website or bot) -> reseller + VIP
      const names: string[] = Array.isArray(b?.usernames) ? Array.from(new Set(b.usernames.map((n: any) => String(n ?? "").trim()).filter(Boolean))) as string[] : [];
      if (!names.length) return fail("Type at least one username.");
      if (names.length > 100) return fail("Too many at once.");
      const db = tdb(tenantId);
      const found = await db.from("users").select("username,role").in("username", names);
      if (found.error) return fail("Could not look up the users.", 500);
      const rows = (found.data ?? []) as { username: string; role: string }[];
      const have = new Set(rows.map((r) => r.username));
      const missing = names.filter((n) => !have.has(n));
      if (missing.length) return fail(`User not found: ${missing.slice(0, 5).join(", ")}`);
      const blocked = rows.filter((r) => r.role !== "user" && r.role !== "reseller");
      if (blocked.length) return fail(`Cannot change: ${blocked.slice(0, 5).map((r) => r.username).join(", ")}`);
      const up = await db.from("users").update({ role: "reseller" }).in("username", names).eq("role", "user");
      if (up.error) return fail("Could not change the role.", 500);
      v.users = Array.from(new Set([...v.users, ...names]));
    } else if (action === "add" || action === "remove") {
      const all = await resellerNames(tenantId);
      const wanted: string[] = b?.usernames === "ALL" ? all : Array.isArray(b?.usernames) ? b.usernames.map((n: any) => String(n ?? "").trim()).filter(Boolean) : [];
      if (!wanted.length) return fail("Choose at least one reseller.");
      if (action === "add") {
        const ok = new Set(all);
        const bad = wanted.filter((n) => !ok.has(n));
        if (bad.length) return fail(`Not a reseller: ${bad.slice(0, 5).join(", ")}`);
        v.users = Array.from(new Set([...v.users, ...wanted]));
      } else {
        const gone = new Set(wanted);
        v.users = v.users.filter((u) => !gone.has(u));
      }
    } else if (action === "clear_private" || action === "to_user") {
      // clear_private: delete individual (private) prices  ·  to_user: reseller -> normal user (also drops VIP + private prices)
      const db = tdb(tenantId);
      const everyone = b?.usernames === "ALL";
      const names: string[] = Array.isArray(b?.usernames) ? b.usernames.map((n: any) => String(n ?? "").trim()).filter(Boolean) : [];
      if (!everyone && !names.length) return fail("Choose at least one seller.");
      if (everyone && action === "to_user") return fail("Pick sellers one by one for this action.");
      if (action === "to_user") {
        const ok = new Set(await resellerNames(tenantId));
        const bad = names.filter((n) => !ok.has(n));
        if (bad.length) return fail(`Not a reseller: ${bad.slice(0, 5).join(", ")}`);
        const up = await db.from("users").update({ role: "user" }).in("username", names).eq("role", "reseller");
        if (up.error) return fail("Could not change the role.", 500);
        const gone = new Set(names);
        v.users = v.users.filter((u) => !gone.has(u));
      }
      // optional: only these products (clear_private). Without it, every private price of the sellers goes.
      const prods: string[] = action === "clear_private" && Array.isArray(b?.products) ? b.products.map((n: any) => String(n ?? "").trim()).filter(Boolean).slice(0, 200) : [];
      let q: any = db.from("reseller_price_overrides").delete();
      q = everyone ? q.not("username", "is", null) : q.in("username", names);
      if (prods.length) q = q.in("product_name", prods);
      const del = await q;
      if (del.error) return fail("Could not delete the private prices.", 500);
    } else if (action === "assign_private") {
      // give the ticked sellers a private price for ONE product: { usernames, product, prices: { duration: number } }
      const names: string[] = Array.isArray(b?.usernames) ? Array.from(new Set(b.usernames.map((n: any) => String(n ?? "").trim()).filter(Boolean))) as string[] : [];
      const product = String(b?.product ?? "").trim();
      const input = b?.prices && typeof b.prices === "object" ? b.prices : {};
      if (!names.length) return fail("Tick at least one seller.");
      if (names.length > 300) return fail("Choose at most 300 sellers at a time.");
      if (!product) return fail("Choose a product.");
      const ok = new Set(await resellerNames(tenantId));
      const bad = names.filter((n) => !ok.has(n));
      if (bad.length) return fail(`Not a reseller: ${bad.slice(0, 5).join(", ")}`);
      const now = new Date().toISOString();
      const rows: any[] = [];
      for (const [duration, raw] of Object.entries(input)) {
        if (raw === null || raw === "" || raw === undefined) continue;
        const n = Number(raw);
        if (!duration || duration.length > 100 || !Number.isFinite(n) || n <= 0 || n > 10_000_000) return fail("Enter a valid private price.");
        for (const username of names) rows.push({ username, product_name: product, duration, reseller_price: round2(n), updated_at: now });
      }
      if (!rows.length) return fail("Type at least one private price.");
      for (let i = 0; i < rows.length; i += 500) {
        const { error } = await tdb(tenantId).from("reseller_price_overrides").upsert(rows.slice(i, i + 500), { onConflict: "tenant_id,username,product_name,duration" });
        if (error) return fail("Could not save the private prices.", 500);
      }
    } else if (action === "prices") {
      const input = b?.prices && typeof b.prices === "object" ? b.prices : null;
      if (!input) return fail("Nothing to save.");
      for (const [k, raw] of Object.entries(input)) {
        if (k.length > 300 || !k.includes("::")) return fail("Invalid price row.");
        if (raw === null || raw === "") { delete v.prices[k]; continue; }
        const n = Number(raw);
        if (!Number.isFinite(n) || n <= 0 || n > 10_000_000) return fail("Enter a valid price for every VIP price you set.");
        v.prices[k] = round2(n);
      }
    } else return fail("Unknown action.");
  } catch { return fail("Could not load resellers.", 500); }

  const saved = await saveVipRole(tenantId, v);
  if (saved.error) return fail("Could not save.", 500);
  return NextResponse.json({ success: true, users: v.users, prices: v.prices, privateUsers: await privateUsernames(tenantId) }, { headers: NO_STORE });
}
