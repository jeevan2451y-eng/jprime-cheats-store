import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { isVipSeller, loadPortalCfg } from "@/lib/vip-portal";

export const dynamic = "force-dynamic";

/** Dollar display settings for the private VIP website (balance and prices are still kept in rupees). */
export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  const c = await loadPortalCfg(auth.tenant.id);
  const r = String(auth.user.role).toLowerCase();
  const vip = r !== "reseller" || (await isVipSeller(auth.tenant.id, auth.user.username));
  c.usdOn = vip ? c.usdOn : c.usdReseller;
  return NextResponse.json({ success: true, usdOn: c.usdOn, rate: c.rate, faceRate: c.faceRate > 0 ? c.faceRate : c.rate, notice: c.notice, pause: c.pause, allowSubs: c.allowSubs }, { headers: { "Cache-Control": "private, no-store" } });
}
