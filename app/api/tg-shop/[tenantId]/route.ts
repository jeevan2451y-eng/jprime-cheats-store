import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "crypto";
import { tenantById } from "@/lib/tenant";
import { handleBotUpdate, loadBotConfig } from "@/lib/shop-bot";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && x.length > 0 && timingSafeEqual(x, y);
};

/** Telegram calls this for ONE store's shop bot. The secret header proves it is Telegram; we always answer 200 so Telegram never retries (a retry could double-handle a tap). */
export async function POST(request: NextRequest, ctx: { params: Promise<{ tenantId: string }> }) {
  const { tenantId } = await ctx.params;
  const ok = NextResponse.json({ ok: true });
  if (!/^[0-9a-f-]{36}$/i.test(tenantId)) return NextResponse.json({ ok: false }, { status: 404 });
  try {
    const cfg = await loadBotConfig(tenantId);
    if (!cfg.enabled || !cfg.token || !cfg.secret) return NextResponse.json({ ok: false }, { status: 404 });
    if (!same(request.headers.get("x-telegram-bot-api-secret-token") ?? "", cfg.secret)) return NextResponse.json({ ok: false }, { status: 401 });
    const tenant = await tenantById(tenantId);
    if (!tenant || (tenant.status !== "active" && tenant.status !== "suspended") || tenant.banned) return ok;
    const update = await request.json().catch(() => null);
    if (update) await handleBotUpdate(tenant, cfg, update);
  } catch (e) {
    console.error("SHOP BOT ERROR:", e instanceof Error ? e.message.slice(0, 200) : "unknown");
  }
  return ok;
}
