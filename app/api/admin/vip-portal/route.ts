import { NextRequest, NextResponse } from "next/server";
import { hashPassword, rateLimit, requireAdmin } from "@/lib/auth";
import { OWNER_TENANT_ID } from "@/lib/tenant";
import { tdb } from "@/lib/tenant-db";
import { loadVipRole, saveVipRole, vipKey, round2 } from "@/lib/vip-role";
import { listItems } from "@/lib/reseller-api";
import { loadPortalCfg, portalHost, portalMembers, savePortalCfg } from "@/lib/vip-portal";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
const fail = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status, headers: NO_STORE });

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  if (auth.tenant.id !== OWNER_TENANT_ID) return fail("Owner only.", 403);
  const cfg = await loadPortalCfg(auth.tenant.id);
  const out: any = { success: true, host: portalHost(), ...cfg };
  if (request.nextUrl.searchParams.get("items") === "1") {
    Object.assign(out, await portalMembers(auth.tenant.id));
  }
  return NextResponse.json(out, { headers: NO_STORE });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  if (auth.tenant.id !== OWNER_TENANT_ID) return fail("Owner only.", 403);
  if (!rateLimit(`vip-portal:${auth.user.username}`, 20, 60_000)) return fail("Too many requests.", 429);
  const b = await request.json().catch(() => ({}));
  const t = auth.tenant.id;

  if (b?.action === "enforce") {
    const c = await loadPortalCfg(t);
    await savePortalCfg(t, { ...c, enforce: b?.on === true });
    return NextResponse.json({ success: true, host: portalHost(), enforce: b?.on === true }, { headers: NO_STORE });
  }

  if (b?.action === "settings") {
    const c = await loadPortalCfg(t);
    const url = String(b?.logo ?? "").trim();
    if (url && !/^https:\/\/[^\s]+$/.test(url)) return fail("Logo must be a https:// image link.");
    const n = { ...c, usdReseller: b?.usdReseller === true, title: String(b?.title ?? "").trim().slice(0, 60) || "VIP Seller Panel", logo: url.slice(0, 400), allResellers: b?.allResellers === true, allowSubs: b?.allowSubs !== false, pause: b?.pause === true, notice: String(b?.notice ?? "").slice(0, 300) };
    await savePortalCfg(t, n);
    return NextResponse.json({ success: true, ...n }, { headers: NO_STORE });
  }

  if (b?.action === "access") {
    const u = String(b?.username ?? "").trim();
    if (!u || u.length > 60) return fail("Enter a username.");
    const c = await loadPortalCfg(t);
    const rm = (l: string[]) => l.filter((x) => x !== u);
    const mode = String(b?.mode);
    const blocked = mode === "block" ? [...rm(c.blocked), u] : rm(c.blocked);
    const allowed = mode === "allow" ? [...rm(c.allowed), u] : mode === "block" || mode === "clear" ? rm(c.allowed) : c.allowed;
    if (mode === "allow") { const e = await tdb(t).from("users").select("role").eq("username", u).limit(1); if (!e.data?.length) return fail("This username does not exist."); }
    await savePortalCfg(t, { ...c, blocked, allowed });
    return NextResponse.json({ success: true }, { headers: NO_STORE });
  }

  if (b?.action === "usd_cfg") {
    const rate = Number(b?.rate);
    if (!Number.isFinite(rate) || rate < 1 || rate > 1000) return fail("Rate must be between 1 and 1000 (rupees for 1 dollar).");
    const c = await loadPortalCfg(t);
    const face = Number(b?.faceRate); if (b?.faceRate !== "" && b?.faceRate != null && (!Number.isFinite(face) || face < 1 || face > 100000)) return fail("Deposit price must be between 1 and 100000.");
    await savePortalCfg(t, { ...c, usdOn: b?.on !== false, rate: round2(rate), faceRate: Number.isFinite(face) && face > 0 ? round2(face) : 0 });
    return NextResponse.json({ success: true, usdOn: b?.on !== false, rate: round2(rate) }, { headers: NO_STORE });
  }

  // Set VIP prices in dollars: saved as the common VIP price in rupees (dollar x rate), so billing stays correct everywhere.
  if (b?.action === "usd_set") {
    const c = await loadPortalCfg(t);
    const prices = b?.prices && typeof b.prices === "object" ? (b.prices as Record<string, unknown>) : {};
    const v = await loadVipRole(t);
    const next = { ...v.prices };
    let n = 0;
    for (const [k, raw] of Object.entries(prices)) {
      if (!k.includes("::") || n >= 500) continue;
      if (raw === null || raw === "") { delete next[k]; n++; continue; }
      const usd = Number(raw);
      if (!Number.isFinite(usd) || usd <= 0 || usd > 100000) continue;
      next[k] = round2(usd * c.rate); n++;
    }
    await saveVipRole(t, { ...v, prices: next });
    return NextResponse.json({ success: true, saved: n }, { headers: NO_STORE });
  }

  if (b?.action === "create") {
    const username = String(b?.username ?? "").trim();
    const password = String(b?.password ?? "");
    if (!/^[A-Za-z0-9_.-]{3,30}$/.test(username)) return fail("Username: 3-30 letters, numbers, . _ -");
    if (password.length < 8 || password.length > 100) return fail("Password must be at least 8 characters.");
    const db = tdb(t);
    const ex = await db.from("users").select("username").eq("username", username).limit(1);
    if (ex.error) return fail("Could not check the username.", 500);
    if (ex.data && ex.data.length) return fail("This username already exists.", 409);
    const ins = await db.from("users").insert([{ username, password: hashPassword(password), email: String(b?.email ?? "").trim() || null, mobile_number: null, role: "reseller" }]);
    if (ins.error) return fail("Could not create the account: " + String(ins.error.message || "").slice(0, 120), 400);
    const v = await loadVipRole(t);
    if (!v.users.includes(username)) await saveVipRole(t, { ...v, users: [...v.users, username] });
    return NextResponse.json({ success: true, username, host: portalHost() }, { headers: NO_STORE });
  }
  return fail("Unknown action.");
}
