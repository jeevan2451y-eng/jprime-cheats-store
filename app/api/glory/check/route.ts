import { NextRequest, NextResponse } from "next/server";
import { requireUser, rateLimit } from "@/lib/auth";
import { gloryCheck, isGuildNo } from "@/lib/glory-launch";
import { sarifGloryCheck } from "@/lib/sarif";
import { tdb } from "@/lib/tenant-db";
import { NO_STORE, fail } from "@/app/api/guild/_shared";

export const dynamic = "force-dynamic";

/** Free check of a Guild ID before buying. */
export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  if (!rateLimit(`glory-check:${auth.tenant.id}:${auth.user.username}`, 20, 60_000)) return fail("Too many requests. Please wait a moment.", 429);
  const gid = String(request.nextUrl.searchParams.get("guild_id") ?? "").trim();
  if (!isGuildNo(gid)) return fail("Enter the correct Guild / Clan ID (numbers only).", 400);
  let viaSarif = false;
  const pn = String(request.nextUrl.searchParams.get("product") ?? "").trim().slice(0, 200), du = String(request.nextUrl.searchParams.get("duration") ?? "").trim().slice(0, 100);
  if (pn && du) {
    const cat = await tdb(auth.tenant.id).from("products_catalog").select("data").eq("name", pn).maybeSingle();
    const t = (Array.isArray((cat.data as any)?.data?.prices) ? (cat.data as any).data.prices : []).find((x: any) => String(x?.duration ?? "").trim() === du);
    viaSarif = String(t?.supplier ?? "").toUpperCase() === "SELLER4";
  }
  const r = viaSarif ? await sarifGloryCheck(gid) : await gloryCheck(gid);
  if (!r.ok) return fail(r.error, 502);
  return NextResponse.json({ success: true, valid: r.valid, message: r.message }, { headers: NO_STORE });
}
