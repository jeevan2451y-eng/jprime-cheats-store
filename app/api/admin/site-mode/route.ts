import { NextRequest, NextResponse } from "next/server";
import { tdb } from "@/lib/tenant-db";
import { requireTenantAdmin, rateLimit } from "@/lib/auth";
import { loadSiteMode, saveSiteMode } from "@/lib/site-mode";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
const fail = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status, headers: NO_STORE });

async function snapshot(tenantId: string): Promise<string[]> {
  const names: string[] = [];
  for (let page = 0; page < 50; page += 1) {
    const { data, error } = await tdb(tenantId).from("users").select("username").in("role", ["user", "reseller"]).order("username", { ascending: true }).range(page * 1000, page * 1000 + 999);
    if (error) throw new Error("load");
    names.push(...(data || []).map((u: any) => String(u.username)));
    if ((data || []).length < 1000) break;
  }
  return names;
}
const out = (m: { mode: string; newToo: boolean; users: string[] }) => ({ success: true, mode: m.mode, newToo: m.newToo, count: m.users.length });

export async function GET(request: NextRequest) {
  const auth = await requireTenantAdmin(request);
  if (!auth.ok) return auth.response;
  return NextResponse.json(out(await loadSiteMode(auth.tenant.id)), { headers: NO_STORE });
}

export async function POST(request: NextRequest) {
  const auth = await requireTenantAdmin(request);
  if (!auth.ok) return auth.response;
  if (!rateLimit(`site-mode:${auth.user.username}`, 15, 60_000)) return fail("Too many requests.", 429);
  const tenantId = auth.tenant.id;
  const b = await request.json().catch(() => ({}));
  const action = String(b?.action ?? "");
  try {
    if (action === "off") {
      await saveSiteMode(tenantId, { mode: "", newToo: false, users: [] });
      return NextResponse.json(out({ mode: "", newToo: false, users: [] }), { headers: NO_STORE });
    }
    if (action === "set") {
      const mode = b?.mode === "vip" ? "vip" : b?.mode === "reseller" ? "reseller" : "";
      if (!mode) return fail("Choose reseller or VIP seller.");
      const newToo = b?.newToo === true;
      const cur = await loadSiteMode(tenantId);
      // keep the old snapshot when only the mode type changes; take a fresh one otherwise
      const users = newToo ? [] : cur.mode && !cur.newToo ? cur.users : await snapshot(tenantId);
      await saveSiteMode(tenantId, { mode, newToo, users });
      return NextResponse.json(out({ mode, newToo, users }), { headers: NO_STORE });
    }
    return fail("Unknown action.");
  } catch { return fail("Could not save. Try again.", 500); }
}
