import { NextRequest, NextResponse } from "next/server";
import { hashPassword, rateLimit, requireAdmin } from "@/lib/auth";
import { OWNER_TENANT_ID } from "@/lib/tenant";
import { tdb } from "@/lib/tenant-db";
import { loadVipRole, saveVipRole } from "@/lib/vip-role";
import { loadPortalCfg, portalHost, savePortalCfg } from "@/lib/vip-portal";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
const fail = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status, headers: NO_STORE });

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  if (auth.tenant.id !== OWNER_TENANT_ID) return fail("Owner only.", 403);
  return NextResponse.json({ success: true, host: portalHost(), enforce: (await loadPortalCfg(auth.tenant.id)).enforce }, { headers: NO_STORE });
}

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  if (auth.tenant.id !== OWNER_TENANT_ID) return fail("Owner only.", 403);
  if (!rateLimit(`vip-portal:${auth.user.username}`, 20, 60_000)) return fail("Too many requests.", 429);
  const b = await request.json().catch(() => ({}));
  const t = auth.tenant.id;

  if (b?.action === "enforce") {
    await savePortalCfg(t, { enforce: b?.on === true });
    return NextResponse.json({ success: true, host: portalHost(), enforce: b?.on === true }, { headers: NO_STORE });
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
