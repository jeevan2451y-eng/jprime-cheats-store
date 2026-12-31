import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { OWNER_TENANT_ID } from "@/lib/tenant";
import { tdb } from "@/lib/tenant-db";
import { loadVipRole } from "@/lib/vip-role";

export const dynamic = "force-dynamic";
let cache: { at: number; rows: { u: string; n: number }[] } | null = null;

/** Top 10 VIP sellers, last 30 days (no counts shown, names hidden, yours is marked). */
export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  if (auth.tenant.id !== OWNER_TENANT_ID) return NextResponse.json({ success: true, top: [] });
  if (!cache || Date.now() - cache.at > 300_000) {
    const vip = new Set((await loadVipRole(OWNER_TENANT_ID)).users);
    const since = Date.now() - 30 * 86400_000;
    const { data } = await tdb(OWNER_TENANT_ID).from("purchase_history").select("username, created_at, purchased_at").order("created_at", { ascending: false }).limit(6000);
    const m = new Map<string, number>();
    for (const r of (data as any[]) ?? []) {
      const ts = Date.parse(String(r.purchased_at || r.created_at || "")) || 0;
      if (ts < since || !vip.has(r.username)) continue;
      m.set(r.username, (m.get(r.username) || 0) + 1);
    }
    cache = { at: Date.now(), rows: Array.from(m, ([u, n]) => ({ u, n })).sort((a, b) => b.n - a.n).slice(0, 10) };
  }
  const me = auth.user.username;
  const max = cache.rows[0]?.n || 1;
  const top = cache.rows.map((r) => ({ name: r.u === me ? r.u : r.u.slice(0, 1).toUpperCase() + r.u.slice(1, 2) + "•••••", pct: Math.max(8, Math.round((r.n / max) * 100)), me: r.u === me }));
  return NextResponse.json({ success: true, top }, { headers: { "Cache-Control": "private, no-store" } });
}
