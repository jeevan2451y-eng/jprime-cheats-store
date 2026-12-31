import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth";
import { myApplication } from "@/lib/tenant-admin";
import { launchOptions } from "@/lib/subscription";

export const dynamic = "force-dynamic";

/** The seller's own co-admin website (if any): where it is and where to manage it. */
export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  if (["admin", "coadmin"].includes(String(auth.user.role).toLowerCase())) return NextResponse.json({ success: true, store: null, admin: true }, { headers: { "Cache-Control": "private, no-store" } });
  const app = await myApplication(auth.user as any, auth.tenant);
  const root = (await launchOptions()).root;
  const url = app && root && app.slug ? `https://${app.slug}.${root}` : null;
  return NextResponse.json({ success: true, store: app ? { brandName: app.brandName, status: app.status, suspended: app.storeStatus === "suspended", url, adminUrl: url ? url + "/admin" : null } : null }, { headers: { "Cache-Control": "private, no-store" } });
}
