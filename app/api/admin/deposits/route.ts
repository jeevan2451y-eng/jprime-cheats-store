import { NextRequest, NextResponse } from "next/server";
import { requireTenantAdmin } from "@/lib/auth";
import { tdb } from "@/lib/tenant-db";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };

/** Store admin: credited wallet top-ups (newest first) with each user's current wallet balance. Own store only. */
export async function GET(request: NextRequest) {
  const auth = await requireTenantAdmin(request);
  if (!auth.ok) return auth.response;
  const db = tdb(auth.tenant.id);
  const all: any[] = [];
  for (let from = 0; from < 20000; from += 1000) {
    const pg = await db.from("deposit_history").select("*").eq("status", "success").order("id", { ascending: false }).range(from, from + 999);
    if (pg.error) return NextResponse.json({ success: false, error: "Could not load deposits." }, { status: 500, headers: NO_STORE });
    const part = (pg.data as any[]) ?? [];
    all.push(...part);
    if (part.length < 1000) break;
  }
  const r = { data: all };
  const t = (d: any) => Date.parse(String(d?.updated_at || d?.created_at || "")) || 0;
  let rows = ((r.data as any[]) ?? []);
  // Totals in Indian time (IST): today, this month, last 7 days (today + 6 days before).
  const IST = 5.5 * 3600_000;
  const dayNo = (ms: number) => Math.floor((ms + IST) / 86_400_000);
  const nowMs = Date.now();
  const today = dayNo(nowMs);
  const monthKey = (ms: number) => { const d = new Date(ms + IST); return d.getUTCFullYear() * 12 + d.getUTCMonth(); };
  const amt = (d: any) => Number(String(d.amount).replace(/[^0-9.]/g, "")) || 0;
  const totals = { today: 0, week: 0, month: 0, weekCount: 0, monthCount: 0 };
  for (const d of rows) {
    const ms = t(d); if (!ms) continue;
    if (dayNo(ms) === today) totals.today += amt(d);
    if (dayNo(ms) >= today - 6 && dayNo(ms) <= today) { totals.week += amt(d); totals.weekCount += 1; }
    if (monthKey(ms) === monthKey(nowMs)) { totals.month += amt(d); totals.monthCount += 1; }
  }
  // Newest first by id (creation order); only if ids are not numbers, fall back to the saved time.
  if (!rows.every((d) => Number.isFinite(Number(d.id)))) rows = rows.sort((a, b) => t(b) - t(a));
  rows = rows.slice(0, 1500);
  const names = Array.from(new Set(rows.map((d) => String(d.username))));
  const bal: Record<string, number> = {};
  if (names.length) {
    const w = await db.from("wallets").select("username, balance").in("username", names.slice(0, 1500));
    for (const x of ((w.data as any[]) ?? [])) bal[String(x.username)] = Number(x.balance) || 0;
  }
  const deposits = rows.map((d) => ({
    id: String(d.id ?? d.gateway_order_id ?? ""), username: String(d.username), amount: Number(String(d.amount).replace(/[^0-9.]/g, "")) || 0,
    at: t(d) ? new Date(t(d)).toISOString() : null, balance: bal[String(d.username)] ?? null, gateway: d.gateway ? String(d.gateway) : null,
  }));
  return NextResponse.json({ success: true, deposits, totals }, { headers: NO_STORE });
}
