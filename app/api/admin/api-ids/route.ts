import { NextRequest, NextResponse } from "next/server";
import { requireTenantAdmin, rateLimit } from "@/lib/auth";
import { adminPidList, adminRenumber, adminSetNext, adminSetPid } from "@/lib/reseller-api";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
const fail = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status, headers: NO_STORE });

export async function GET(request: NextRequest) {
  const auth = await requireTenantAdmin(request);
  if (!auth.ok) return auth.response;
  return NextResponse.json({ success: true, ...(await adminPidList(auth.tenant.id)) }, { headers: NO_STORE });
}

export async function POST(request: NextRequest) {
  const auth = await requireTenantAdmin(request);
  if (!auth.ok) return auth.response;
  if (!rateLimit(`api-ids:${auth.user.username}`, 40, 60_000)) return fail("Too many requests.", 429);
  const b = await request.json().catch(() => ({}));
  const t = auth.tenant.id;
  const action = String(b?.action ?? "");
  try {
    if (action === "set") {
      const r = await adminSetPid(t, String(b?.key ?? ""), Number(b?.pid));
      if (!r.ok) return fail(r.error || "Could not save.");
    } else if (action === "next") {
      const r = await adminSetNext(t, Number(b?.next));
      if (!r.ok) return fail(r.error || "Could not save.");
    } else if (action === "renumber") {
      await adminRenumber(t);
    } else return fail("Unknown action.");
  } catch { return fail("Could not save. Try again.", 500); }
  return NextResponse.json({ success: true, ...(await adminPidList(t)) }, { headers: NO_STORE });
}
