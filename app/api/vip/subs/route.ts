import { NextRequest, NextResponse } from "next/server";
import { hashPassword, rateLimit, requireUser } from "@/lib/auth";
import { OWNER_TENANT_ID } from "@/lib/tenant";
import { readSetting, tdb, writeSetting } from "@/lib/tenant-db";
import { loadPortalCfg, portalEligible } from "@/lib/vip-portal";
import { listItems } from "@/lib/reseller-api";
import { creditWallet, debitWallet, getBalance, logWalletTransaction } from "@/lib/wallet";
import { round2 } from "@/lib/vip-role";

export const dynamic = "force-dynamic";
const NS = { "Cache-Control": "no-store" };
const fail = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status, headers: NS });
const KEY = "vip_subs";
type Subs = Record<string, Record<string, { markup: number }>>;

async function load(t: string): Promise<Subs> { try { const v = (await readSetting(t, KEY)).data?.value; return v && typeof v === "object" ? v : {}; } catch { return {}; } }

/** Writes the sub-seller's own prices = the VIP seller's price + markup %. Billing then uses the normal private-price rule. */
async function applyMarkup(t: string, owner: string, sub: string, markup: number) {
  const items = await listItems(t, owner);
  const db = tdb(t);
  await db.from("reseller_price_overrides").delete().eq("username", sub);
  const rows = items.map((i) => ({ username: sub, product_name: i.product, duration: i.duration, reseller_price: round2(i.price * (1 + markup / 100)) }));
  for (let k = 0; k < rows.length; k += 200) { const r = await db.from("reseller_price_overrides").insert(rows.slice(k, k + 200)); if (r.error) return false; }
  return true;
}

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  const t = auth.tenant.id;
  if (t !== OWNER_TENANT_ID) return fail("Not available.", 403);
  const mine = (await load(t))[auth.user.username] || {};
  const out = await Promise.all(Object.entries(mine).map(async ([username, m]) => ({ username, markup: m.markup, balance: (await getBalance(t, username)) ?? 0 })));
  return NextResponse.json({ success: true, allowed: (await loadPortalCfg(t)).allowSubs, subs: out }, { headers: NS });
}

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;
  const t = auth.tenant.id; const me = auth.user.username;
  if (t !== OWNER_TENANT_ID || String(auth.user.role).toLowerCase() !== "reseller") return fail("Not available.", 403);
  if (!(await portalEligible(t, me, auth.user.role)) || !(await loadPortalCfg(t)).allowSubs) return fail("Sub-sellers are not enabled for your account.", 403);
  if (!rateLimit(`vip-subs:${me}`, 30, 60_000)) return fail("Too many requests.", 429);
  const b = await request.json().catch(() => ({}));
  const all = await load(t); const mine = all[me] || {};
  const save = () => writeSetting(t, KEY, { ...all, [me]: mine });
  const sub = String(b?.username ?? "").trim();
  const markupOf = (v: unknown) => { const m = Number(v); return Number.isFinite(m) && m >= 0 && m <= 500 ? round2(m) : null; };

  if (b?.action === "create") {
    if (Object.keys(mine).length >= 100) return fail("You can have up to 100 sub-sellers.");
    const m = markupOf(b?.markup); const password = String(b?.password ?? "");
    if (m == null) return fail("Markup must be 0 to 500 %.");
    if (!/^[A-Za-z0-9_.-]{3,30}$/.test(sub)) return fail("Username: 3-30 letters, numbers, . _ -");
    if (password.length < 8) return fail("Password must be at least 8 characters.");
    const ex = await tdb(t).from("users").select("username").eq("username", sub).limit(1);
    if (ex.error) return fail("Could not check the username.", 500);
    if (ex.data?.length) return fail("This username already exists.", 409);
    const ins = await tdb(t).from("users").insert([{ username: sub, password: hashPassword(password), email: null, mobile_number: null, role: "reseller" }]);
    if (ins.error) return fail("Could not create the account.", 500);
    mine[sub] = { markup: m }; await save();
    if (!(await applyMarkup(t, me, sub, m))) return fail("Account created but prices could not be set. Tap Update prices.", 500);
    return NextResponse.json({ success: true }, { headers: NS });
  }
  if (!mine[sub]) return fail("This is not your sub-seller.", 403);

  if (b?.action === "markup") {
    const m = markupOf(b?.markup); if (m == null) return fail("Markup must be 0 to 500 %.");
    mine[sub] = { markup: m }; await save();
    return (await applyMarkup(t, me, sub, m)) ? NextResponse.json({ success: true }, { headers: NS }) : fail("Could not update prices.", 500);
  }
  if (b?.action === "refresh") { return (await applyMarkup(t, me, sub, mine[sub].markup)) ? NextResponse.json({ success: true }, { headers: NS }) : fail("Could not update prices.", 500); }
  if (b?.action === "password") {
    const pw = String(b?.password ?? ""); if (pw.length < 8) return fail("Password must be at least 8 characters.");
    const r = await tdb(t).from("users").update({ password: hashPassword(pw) }).eq("username", sub);
    return r.error ? fail("Could not change the password.", 500) : NextResponse.json({ success: true }, { headers: NS });
  }
  if (b?.action === "transfer") {
    const amt = round2(Number(b?.amount));
    if (!Number.isFinite(amt) || amt <= 0 || amt > 1_000_000) return fail("Enter a valid amount.");
    const d = await debitWallet(t, me, amt);
    if (!d.ok) return fail(d.reason === "insufficient" ? "Not enough balance." : "Transfer failed.");
    const c = await creditWallet(t, sub, amt);
    if (!c.ok) { await creditWallet(t, me, amt); return fail("Transfer failed. Your money was returned.", 500); }
    await logWalletTransaction({ tenantId: t, username: me, type: "transfer_out", amount: amt, balance_after: d.balance, description: `Sent to sub-seller ${sub}` });
    await logWalletTransaction({ tenantId: t, username: sub, type: "deposit", amount: amt, balance_after: c.balance, description: `Received from ${me}` });
    return NextResponse.json({ success: true, balance: d.balance }, { headers: NS });
  }
  if (b?.action === "remove") {
    await tdb(t).from("reseller_price_overrides").delete().eq("username", sub);
    delete mine[sub]; await save();
    return NextResponse.json({ success: true }, { headers: NS });
  }
  return fail("Unknown action.");
}
