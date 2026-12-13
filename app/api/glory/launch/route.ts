import { randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { tdb, readSetting, writeSetting } from "@/lib/tenant-db";
import { requireUser, rateLimit } from "@/lib/auth";
import { getTrustedQuote } from "@/lib/pricing";
import { sendTelegramPurchase } from "@/lib/telegram";
import { isResellerRole } from "@/lib/roles";
import { acquire, creditWallet, debitWallet, logWalletTransaction, release } from "@/lib/wallet";
import { sarifGloryCheck, sarifGloryLaunch } from "@/lib/sarif";
import { gloryCheck, gloryLaunch, isGuildNo, type LaunchRec } from "@/lib/glory-launch";
import { OWNER_TENANT_ID, canTransact, SUSPENDED_MESSAGE } from "@/lib/tenant";
import { NO_STORE, fail } from "@/app/api/guild/_shared";

export const dynamic = "force-dynamic";

/** Buy ONE Guild Glory launch (region = the plan) for a Guild ID, paid from the wallet. Refunded at once if the seller refuses. Main (owner) store only. */
export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  const { username, role } = auth.user;
  const tenantId = auth.tenant.id;
  if (tenantId !== OWNER_TENANT_ID) return fail("This service is not available.", 404);
  if (!canTransact(auth.tenant)) return fail(SUSPENDED_MESSAGE, 403);
  if (!rateLimit(`glory-launch:${tenantId}:${username}`, 6, 60_000)) return fail("Too many requests. Please wait a moment.", 429);
  const lockKey = `glory-launch:${tenantId}:${username}`;
  if (!acquire(lockKey)) return fail("Another launch is already in progress.", 409);
  try {
    const b = await request.json().catch(() => ({}));
    const productName = String(b?.product_name ?? "").trim();
    const duration = String(b?.duration ?? "").trim();
    const guild = String(b?.guild_id ?? "").trim();
    if (!isGuildNo(guild)) return fail("Enter the correct Guild / Clan ID (numbers only).", 400);

    const cat = await tdb(tenantId).from("products_catalog").select("data").eq("name", productName).maybeSingle();
    const d: any = (cat.data as any)?.data;
    if (cat.error || d?.kind !== "glory") return fail("This service is not available.", 404);
    const tier = (Array.isArray(d.prices) ? d.prices : []).find((t: any) => String(t?.duration ?? "").trim() === duration);
    const viaSarif = String(tier?.supplier ?? "").toUpperCase() === "SELLER4";
    const pid = Number(String((viaSarif ? tier?.seller4ProductId : tier?.seller3ProductId) ?? "").trim());
    if (!tier || !Number.isInteger(pid) || pid <= 0) return fail("This region is not available right now.", 400);

    const quote = await getTrustedQuote({ tenantId, username, role, productName, duration });
    if (!quote.ok) return fail(quote.error, quote.httpStatus);
    if (quote.status === "MAINTENANCE") return fail("This service is under maintenance. Please check back soon.", 409);

    const chk = viaSarif ? await sarifGloryCheck(guild) : await gloryCheck(guild);
    if (chk.ok && !chk.valid) return fail(chk.message || "This Guild ID was not found. Check it and try again.", 400);

    const debit = await debitWallet(tenantId, username, quote.price);
    if (!debit.ok) return fail(debit.reason === "insufficient" ? "Insufficient wallet balance." : "Could not process wallet payment.", debit.reason === "insufficient" ? 400 : 500);
    await logWalletTransaction({ tenantId, username, type: "purchase", amount: quote.price, balance_after: debit.balance, description: `Guild Glory launch ${duration} (${guild})` });

    const idem = `jp-${Date.now().toString(36)}-${randomBytes(8).toString("hex")}`;
    let res: Awaited<ReturnType<typeof gloryLaunch>>;
    try { res = viaSarif ? await sarifGloryLaunch(pid, guild) : await gloryLaunch(pid, guild, idem); } catch { res = { ok: false, error: "The seller request failed." }; }
    if (!res.ok) {
      const back = await creditWallet(tenantId, username, quote.price);
      if (back.ok) {
        await logWalletTransaction({ tenantId, username, type: "refund", amount: quote.price, balance_after: back.balance, description: "Refund (Guild Glory launch failed)" });
        return fail(`Could not start the bots right now. You were not charged. (${res.error})`, 502, { newBalance: back.balance });
      }
      console.error("GLORY REFUND FAILED - MANUAL REVIEW:", { username, amount: quote.price });
      return fail("The launch failed and the refund needs support review. Contact support.", 500);
    }

    const at = new Date().toISOString();
    const rec: LaunchRec = { id: res.id, idem, guild, region: duration, price: quote.price, at, ...(viaSarif ? { p: "S4" as const } : {}) };
    try {
      const cur = await readSetting(tenantId, `glory:${username}`);
      const list = Array.isArray(cur.data?.value) ? cur.data.value : [];
      await writeSetting(tenantId, `glory:${username}`, [rec, ...list].slice(0, 30));
    } catch {}
    const h = await tdb(tenantId).from("purchase_history").insert([{ username, product_name: productName, duration, key_code: `Guild ${guild}`, price_paid: String(quote.price), purchased_at: at, created_at: at }]);
    if (h.error) console.error("GLORY HISTORY INSERT FAILED:", h.error.message);
    try { await sendTelegramPurchase({ username, product: productName, duration, amount: quote.price, method: "Wallet", reseller: isResellerRole(role), key: `Guild ${guild}`, tenantId }); } catch {}
    return NextResponse.json({ success: true, id: res.id, newBalance: debit.balance, message: "Bots are joining your guild and will start playing." }, { headers: NO_STORE });
  } catch (e) {
    console.error("GLORY LAUNCH ERROR:", e instanceof Error ? e.message : "unknown");
    return fail("Order failed.", 500);
  } finally {
    release(lockKey);
  }
}
