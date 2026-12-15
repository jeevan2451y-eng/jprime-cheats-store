import { NextRequest, NextResponse } from "next/server";
import { rateLimit, requireAdmin } from "@/lib/auth";
import { OWNER_TENANT_ID } from "@/lib/tenant";
import { loadResetItems, saveResetItems } from "@/lib/key-reset";
import { sarifBalance, sarifConfigured, sarifReset, sarifResetApis } from "@/lib/sarif";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
const fail = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status, headers: NO_STORE });

/** OWNER ONLY: Sarif balance + key reset. Co-admins can never reach this. */
export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  if (auth.tenant.id !== OWNER_TENANT_ID) return fail("Owner only.", 403);
  if (!sarifConfigured()) return NextResponse.json({ success: true, connected: false }, { headers: NO_STORE });
  const [bal, apis] = await Promise.all([sarifBalance(), sarifResetApis()]);
  return NextResponse.json({
    success: true, connected: true,
    balance: bal.ok ? { username: bal.username, amount: bal.balance, currency: bal.currency } : null,
    balanceError: bal.ok ? null : bal.error,
    reset: apis.ok ? apis : null,
    resetError: apis.ok ? null : apis.error,
    publicItems: await loadResetItems(auth.tenant.id),
  }, { headers: NO_STORE });
}

/** { api_id, key, action?: "reset"|"details"|"pause"|"resume", password? } */
export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (!auth.ok) return auth.response;
  if (auth.tenant.id !== OWNER_TENANT_ID) return fail("Owner only.", 403);
  if (!rateLimit(`sarif-reset:${auth.user.username}`, 30, 60_000)) return fail("Too many requests.", 429);
  const b = await request.json().catch(() => ({}));
  const api_id = String(b?.api_id ?? "").trim().slice(0, 80);
  const key = String(b?.key ?? "").trim().slice(0, 300);
  if (b?.action === "public_save") {
    const items = Array.isArray(b?.items) ? b.items.map((x: any) => ({ id: String(x?.id ?? ""), label: String(x?.label ?? "") })) : [];
    await saveResetItems(auth.tenant.id, items);
    return NextResponse.json({ success: true }, { headers: NO_STORE });
  }
  const action = String(b?.action ?? "reset");
  const password = b?.password ? String(b.password).slice(0, 200) : undefined;
  if (!api_id) return fail("Choose the product.");
  if (!key) return fail("Enter the key.");
  if (!["reset", "details", "pause", "resume"].includes(action)) return fail("Unknown action.");
  const r = await sarifReset({ api_id, key, action, password });
  if (!r.ok) return fail(r.error, 502);
  return NextResponse.json({ success: true, message: r.message, data: r.data, used: r.used, limit: r.limit }, { headers: NO_STORE });
}
