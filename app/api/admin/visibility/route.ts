import { NextRequest, NextResponse } from "next/server";
import { requireTenantAdmin } from "@/lib/auth";
import { tdb } from "@/lib/tenant-db";
import { loadVisibility, saveVisibility, type Hide } from "@/lib/product-visibility";

export const dynamic = "force-dynamic";
const NS = { "Cache-Control": "no-store" };

export async function GET(request: NextRequest) {
  const auth = await requireTenantAdmin(request);
  if (!auth.ok) return auth.response;
  const t = auth.tenant.id;
  const { data } = await tdb(t).from("products_catalog").select("name, data").limit(2000);
  const names = ((data as any[]) ?? []).filter((r) => !["guild", "glory"].includes(String(r?.data?.kind))).map((r) => ({ name: String(r.name), category: String(r?.data?.category || "") })).sort((a, b) => a.name.localeCompare(b.name));
  return NextResponse.json({ success: true, products: names, vis: await loadVisibility(t) }, { headers: NS });
}

/** body: { names: string[], hide: Partial<Hide> } sets only the given switches for those products. */
export async function POST(request: NextRequest) {
  const auth = await requireTenantAdmin(request);
  if (!auth.ok) return auth.response;
  const t = auth.tenant.id;
  const b = await request.json().catch(() => ({}));
  const names: string[] = Array.isArray(b?.names) ? b.names.map((n: any) => String(n)).slice(0, 2000) : [];
  const set: Partial<Hide> = {};
  for (const k of ["users", "resellers", "vipweb", "bot"] as const) if (typeof b?.hide?.[k] === "boolean") set[k] = b.hide[k];
  if (!names.length || !Object.keys(set).length) return NextResponse.json({ success: false, error: "Nothing to change." }, { status: 400, headers: NS });
  const v = await loadVisibility(t);
  for (const n of names) v[n] = { ...(v[n] || {}), ...set };
  await saveVisibility(t, v);
  return NextResponse.json({ success: true, vis: await loadVisibility(t) }, { headers: NS });
}
