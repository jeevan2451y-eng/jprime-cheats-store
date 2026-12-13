import { NextRequest, NextResponse } from "next/server";
import { rateLimit, requireTenantAdmin } from "@/lib/auth";
import { creditsKey } from "@/lib/guild-glory";
import { creditWallet, debitWallet, getBalance, logWalletTransaction } from "@/lib/wallet";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
const fail = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status, headers: NO_STORE });

/** Store admin: see and fix ONE customer's Guild Glory credits (e.g. remove a credit that was also refunded to the wallet). Own store only. */
export async function POST(request: NextRequest) {
  const auth = await requireTenantAdmin(request);
  if (!auth.ok) return auth.response;
  if (!rateLimit(`guild-credits:${auth.user.username}`, 40, 60_000)) return fail("Too many requests.", 429);
  const tenantId = auth.tenant.id;
  const b = await request.json().catch(() => ({}));
  const username = String(b?.username ?? "").trim().slice(0, 80);
  if (!username) return fail("Enter the username.");
  const credits = await getBalance(tenantId, creditsKey(username));
  const action = String(b?.action ?? "view");
  if (action === "view") return NextResponse.json({ success: true, username, credits: credits ?? 0 }, { headers: NO_STORE });

  const amount = Math.floor(Number(b?.amount));
  if (!Number.isFinite(amount) || amount < 1 || amount > 100) return fail("Amount must be 1 to 100.");
  let balance: number;
  if (action === "remove") {
    const r = await debitWallet(tenantId, creditsKey(username), amount);
    if (!r.ok) return fail(r.reason === "insufficient" ? `The user only has ${credits ?? 0} credit(s).` : "Could not remove credits.", r.reason === "insufficient" ? 400 : 500);
    balance = r.balance;
  } else if (action === "add") {
    const r = await creditWallet(tenantId, creditsKey(username), amount);
    if (!r.ok) return fail("Could not add credits.", 500);
    balance = r.balance;
  } else return fail("Unknown action.");
  await logWalletTransaction({ tenantId, username: creditsKey(username), type: action === "add" ? "credit" : "debit", amount, balance_after: balance, description: `Guild credits ${action} by ${auth.user.username}` });
  return NextResponse.json({ success: true, username, credits: balance }, { headers: NO_STORE });
}
