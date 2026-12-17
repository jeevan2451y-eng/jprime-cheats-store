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
    if (action === "recover_scan") {
      // Best guess from past purchases: who paid less than the normal price = was a reseller / VIP / had a private price.
      const since = new Date(Date.now() - 150 * 864e5).toISOString();
      const rows: { u: string; key: string; name: string; dur: string; price: number; at: string }[] = [];
      for (let page = 0; page < 40; page++) {
        const { data, error } = await tdb(tenantId).from("purchase_history").select("username, product_name, duration, price_paid, created_at").gte("created_at", since).order("created_at", { ascending: true }).range(page * 1000, page * 1000 + 999);
        if (error) return fail("Could not read the purchase history.", 500);
        const part = (data ?? []) as any[];
        for (const r of part) {
          const price = parseFloat(String(r.price_paid ?? "").replace(/[^\d.]/g, ""));
          if (!r.username || !Number.isFinite(price) || price <= 0) continue;
          rows.push({ u: String(r.username), key: `${r.product_name}|${String(r.duration).trim()}`, name: String(r.product_name), dur: String(r.duration).trim(), price, at: String(r.created_at ?? "") });
        }
        if (part.length < 1000) break;
      }
      const retail = new Map<string, number>();
      for (const r of rows) retail.set(r.key, Math.max(retail.get(r.key) ?? 0, r.price));
      const low = rows.filter((r) => r.price < (retail.get(r.key) ?? 0) * 0.92);
      const modeOf = (vals: number[]) => { const c = new Map<number, number>(); for (const v of vals) c.set(v, (c.get(v) ?? 0) + 1); return Array.from(c.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0; };
      const byKey = new Map<string, number[]>();
      for (const r of low) byKey.set(r.key, [...(byKey.get(r.key) ?? []), r.price]);
      const resMode = new Map<string, number>(Array.from(byKey.entries()).map(([k, v]) => [k, modeOf(v)]));
      const vipR = await loadVipRole(tenantId);
      const cur = await tdb(tenantId).from("users").select("username, role").in("username", Array.from(new Set(low.map((r) => r.u))).slice(0, 2000));
      const roleOf = new Map<string, string>(((cur.data ?? []) as any[]).map((x) => [String(x.username), String(x.role)]));
      const out = new Map<string, { username: string; role: string; vip: boolean; evidence: string; privates: { product: string; duration: string; price: number }[] }>();
      for (const r of low) {
        const role = roleOf.get(r.u);
        if (role !== "user" && role !== "reseller") continue; // never touch admins / unknown
        const e = out.get(r.u) ?? { username: r.u, role, vip: false, evidence: `paid ₹${r.price} for ${r.name} ${r.dur} (normal ₹${retail.get(r.key)})`, privates: [] };
        const mode = resMode.get(r.key) ?? 0;
        if (mode && r.price < mode * 0.98) e.vip = true;
        out.set(r.u, e);
      }
      // private price guess = the last price a VIP-looking user paid, when it differs from the common VIP price
      const lastByUserKey = new Map<string, typeof rows[number]>();
      for (const r of rows) lastByUserKey.set(`${r.u}\u0000${r.key}`, r);
      for (const e of out.values()) {
        if (!e.vip) continue;
        for (const r of lastByUserKey.values()) {
          if (r.u !== e.username) continue;
          const mode = resMode.get(r.key) ?? 0;
          const vp = vipR.prices[`${r.name.trim()}::${r.dur}`];
          if (mode && r.price < mode * 0.98 && !(vp && Math.abs(vp - r.price) < 0.01)) e.privates.push({ product: r.name, duration: r.dur, price: r.price });
        }
      }
      const list = Array.from(out.values()).slice(0, 500);
      return NextResponse.json({ success: true, list, scanned: rows.length }, { headers: NO_STORE });
    }
    if (action === "recover_apply") {
      const items: { username: string; vip: boolean; privates: { product: string; duration: string; price: number }[] }[] = Array.isArray(b?.items) ? b.items.slice(0, 500) : [];
      const names = items.map((i) => String(i?.username ?? "")).filter(Boolean);
      if (!names.length) return fail("Tick at least one user.");
      const db = tdb(tenantId);
      for (let i = 0; i < names.length; i += 200) {
        const up = await db.from("users").update({ role: "reseller" }).in("username", names.slice(i, i + 200)).eq("role", "user");
        if (up.error) return fail("Could not restore the resellers.", 500);
      }
      const vips = items.filter((i) => i.vip).map((i) => String(i.username));
      const v0 = await loadVipRole(tenantId);
      v0.users = Array.from(new Set([...v0.users, ...vips]));
      await saveVipRole(tenantId, v0);
      const now = new Date().toISOString();
      const priv: any[] = [];
      for (const it of items) if (it.vip) for (const p of Array.isArray(it.privates) ? it.privates.slice(0, 200) : []) {
        const n = Number(p?.price);
        if (p?.product && p?.duration && Number.isFinite(n) && n > 0) priv.push({ username: String(it.username), product_name: String(p.product), duration: String(p.duration), reseller_price: round2(n), updated_at: now });
      }
      for (let i = 0; i < priv.length; i += 500) {
        const { error } = await db.from("reseller_price_overrides").upsert(priv.slice(i, i + 500), { onConflict: "tenant_id,username,product_name,duration" });
        if (error) return fail("Could not restore the private prices.", 500);
      }
      return NextResponse.json({ success: true, resellers: names.length, vip: vips.length, privates: priv.length }, { headers: NO_STORE });
    }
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
