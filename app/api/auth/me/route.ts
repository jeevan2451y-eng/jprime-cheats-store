import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { isVipUser, loadVipRole } from "@/lib/vip-role";
import { loadSiteMode, siteVip } from "@/lib/site-mode";

export const dynamic = "force-dynamic";

// Who am I? Answer comes ONLY from the verified session cookie.
export async function GET() {
  const user = await getSessionUser();
  const vip = user && String(user.role).toLowerCase() === "reseller" ? isVipUser(await loadVipRole(user.tenantId), user.username) || siteVip(await loadSiteMode(user.tenantId), user.username, "reseller") : false;
  return NextResponse.json(
    user
      ? { success: true, user: { id: user.id, username: user.username, email: user.email, role: user.role, tenantId: user.tenantId, vip } }
      : { success: false, user: null },
    { headers: { "Cache-Control": "no-store" } }
  );
}
