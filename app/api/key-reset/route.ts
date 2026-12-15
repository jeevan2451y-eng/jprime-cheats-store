import { NextRequest, NextResponse } from "next/server";
import { clientIp, rateLimit } from "@/lib/auth";
import { currentTenant, OWNER_TENANT_ID } from "@/lib/tenant";
import { sarifConfigured, sarifReset } from "@/lib/sarif";
import { loadResetItems, publicMsg } from "@/lib/key-reset";
import { readSetting, writeSetting } from "@/lib/tenant-db";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
const out = (body: any, status = 200) => NextResponse.json(body, { status, headers: NO_STORE });

/** Public: list of products enabled for key reset (neutral names only). */
export async function GET() {
  const t = await currentTenant();
  if (!t || t.id !== OWNER_TENANT_ID || !sarifConfigured()) return out({ success: true, items: [] });
  const items = await loadResetItems(t.id);
  return out({ success: true, items: items.map((i) => ({ id: i.id, label: i.label })) });
}

/** Public: { api_id, key } - only products ticked by the admin can be reset. */
export async function POST(request: NextRequest) {
  const t = await currentTenant();
  if (!t || t.id !== OWNER_TENANT_ID || !sarifConfigured()) return out({ success: false, error: "Key reset is not available." }, 404);
  const ip = clientIp(request);
  if (!rateLimit(`pubreset:${ip}`, 6, 60_000)) return out({ success: false, error: "Too many tries. Wait a minute." }, 429);
  const b = await request.json().catch(() => ({}));
  const api_id = String(b?.api_id ?? "").trim().slice(0, 80);
  const key = String(b?.key ?? "").trim().slice(0, 300);
  if (!api_id) return out({ success: false, error: "Choose the product." }, 400);
  if (!key) return out({ success: false, error: "Enter your key." }, 400);
  const items = await loadResetItems(t.id);
  if (!items.some((i) => i.id === api_id)) return out({ success: false, error: "Reset is not available for this product." }, 400);
  const day = new Date().toISOString().slice(0, 10);
  const ck = `pubreset:${ip}:${day}`;
  const cur = await readSetting(t.id, ck);
  const used = Number(cur.data?.value?.n ?? 0);
  if (used >= 3) return out({ success: false, error: "Daily reset limit reached. Try tomorrow." }, 429);
  await writeSetting(t.id, ck, { n: used + 1 });
  const r = await sarifReset({ api_id, key, action: "reset" });
  if (!r.ok) return out({ success: false, error: publicMsg(r.error) }, 502);
  return out({ success: true, message: publicMsg(r.message) });
}
