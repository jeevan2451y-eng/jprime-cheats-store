import { NextRequest, NextResponse } from "next/server";
import { readSetting, writeSetting } from "@/lib/tenant-db";
import { requireUser } from "@/lib/auth";
import { acquire, creditWallet, logWalletTransaction, release } from "@/lib/wallet";
import { sarifGloryList } from "@/lib/sarif";
import { bindLaunches, gloryList, type LaunchRec } from "@/lib/glory-launch";
import { OWNER_TENANT_ID } from "@/lib/tenant";
import { NO_STORE, fail } from "@/app/api/guild/_shared";

export const dynamic = "force-dynamic";

/** The customer's launches with their live state. A launch the seller marks failed + refunded is refunded to the customer's wallet once. */
export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  const tenantId = auth.tenant.id, { username } = auth.user;
  if (tenantId !== OWNER_TENANT_ID) return NextResponse.json({ success: true, rows: [] }, { headers: NO_STORE });
  const lockKey = `glory-mine:${tenantId}:${username}`;
  if (!acquire(lockKey)) return fail("Busy, try again.", 409);
  try {
    const cur = await readSetting(tenantId, `glory:${username}`);
    const recs: LaunchRec[] = (Array.isArray(cur.data?.value) ? cur.data.value : []).filter((g: any) => g && typeof g.guild === "string");
    const s3recs = recs.filter((r) => r.p !== "S4"), s4recs = recs.filter((r) => r.p === "S4");
    const seller3 = s3recs.length ? await gloryList() : null;
    const seller4 = s4recs.length ? await sarifGloryList() : null;
    const seller = [...(seller3 ?? []), ...(seller4 ?? [])];
    let changed = false;
    if (seller3 && bindLaunches(s3recs, seller3)) changed = true;
    if (seller4 && bindLaunches(s4recs, seller4)) changed = true;
    const refunds: LaunchRec[] = [];
    const rows = recs.map((r) => {
      const s = (r.p === "S4" ? seller4 : seller3)?.find((x) => r.id && x.id === r.id);
      const state = s?.state ?? "pending";
      if (s && state === "failed" && s.refunded && !r.refunded) { r.refunded = true; refunds.push(r); changed = true; }
      return { id: r.id, guild: r.guild, region: r.region, at: r.at, state, detail: s?.detail ?? "", refunded: !!r.refunded };
    });
    if (changed) await writeSetting(tenantId, `glory:${username}`, recs);
    for (const r of refunds) {
      const back = await creditWallet(tenantId, username, r.price);
      if (back.ok) await logWalletTransaction({ tenantId, username, type: "refund", amount: r.price, balance_after: back.balance, description: `Refund: Guild Glory launch failed (${r.guild})` });
      else console.error("GLORY AUTO-REFUND FAILED - MANUAL REVIEW:", { username, amount: r.price });
    }
    return NextResponse.json({ success: true, rows: rows.slice(0, 10) }, { headers: NO_STORE });
  } finally {
    release(lockKey);
  }
}
