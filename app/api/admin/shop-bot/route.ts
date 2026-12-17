import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { rateLimit, requireTenantAdmin } from "@/lib/auth";
import { OWNER_TENANT_ID, tenantById } from "@/lib/tenant";
import { botRoleKey, loadOwners, makeOwnerCode, saveOwners, DEFAULT_TEXTS, DEFAULT_WELCOME, cleanLabels, cleanTexts, cleanColors, cleanOrder, cleanLayout, cleanStoreName, listBotProducts, loadBotConfig, loadProductPrefs, saveBotConfig, saveProductPrefs, tgApi } from "@/lib/shop-bot";
import { creditWallet, debitWallet, logWalletTransaction } from "@/lib/wallet";
import { tdb, listSettingsByPrefix, writeSetting, readSetting } from "@/lib/tenant-db";
import { getBalance } from "@/lib/wallet";
import { loadVipRole, saveVipRole } from "@/lib/vip-role";
import { getStoreOptions, saveStoreOptions } from "@/lib/store-options";
import { listShopBots } from "@/lib/tenant-admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const NO_STORE = { "Cache-Control": "no-store" };
const fail = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status, headers: NO_STORE });
const TOKEN_RE = /^\d{5,15}:[A-Za-z0-9_-]{30,60}$/;

async function view(c: Awaited<ReturnType<typeof loadBotConfig>>, isOwner: boolean, tenantId: string, withAll = false) {
  const o = await getStoreOptions(tenantId);
  return { success: true, isOwner, connected: !!c.token && c.enabled, botUsername: c.botUsername, welcome: c.welcome || DEFAULT_WELCOME, support: c.support, howto: c.howto, channel: c.channel, fileChannel: c.fileChannel, labels: c.labels, texts: { ...DEFAULT_TEXTS, ...c.texts }, defaults: { welcome: DEFAULT_WELCOME, ...DEFAULT_TEXTS }, buttonColor: c.buttonColor, storeName: c.storeName, vipPrice: c.vipPrice, vipMinOn: c.vipMinOn, vipMin: c.vipMin, autoRole: c.autoRole, colors: c.colors, order: c.order, layout: c.layout, brandName: (await tenantById(tenantId))?.brandName || "", owners: (await loadOwners(tenantId)).length, maintenance: c.maintenance, askPhone: c.askPhone, website: c.website, features: c.features, upgradePrice: o.upgradePrice, ...(withAll && isOwner ? { bots: await listShopBots().catch(() => []) } : {}) };
}

/** Store admin: connect / control THIS store's Telegram shop bot. The token never leaves the server. */
export async function GET(request: NextRequest) {
  const auth = await requireTenantAdmin(request);
  if (!auth.ok) return auth.response;
  return NextResponse.json(await view(await loadBotConfig(auth.tenant.id), auth.tenant.id === OWNER_TENANT_ID, auth.tenant.id, true), { headers: NO_STORE });
}

export async function POST(request: NextRequest) {
  const auth = await requireTenantAdmin(request);
  if (!auth.ok) return auth.response;
  if (!rateLimit(`shop-bot-admin:${auth.user.username}`, 20, 60_000)) return fail("Too many requests.", 429);
  const tenantId = auth.tenant.id, isOwner = tenantId === OWNER_TENANT_ID;
  const b = await request.json().catch(() => ({}));
  const action = String(b?.action ?? "");
  const cfg = await loadBotConfig(tenantId);

  if (action === "users") {
    const uq = String(b?.q ?? "").trim().toLowerCase().slice(0, 60);
    const every = (await listSettingsByPrefix(tenantId, "shopbot_chat:", 3000)).filter(([, v]) => v?.username);
    const linked = (uq ? every.filter(([, v]) => String(v.username).toLowerCase().includes(uq) || String(v.tg ?? "").toLowerCase().includes(uq)) : every).slice(0, uq ? 60 : 100);
    const vipSet = new Set((await loadVipRole(tenantId)).users);
    const roles = await tdb(tenantId).from("users").select("username, role").in("username", linked.map(([, v]) => String(v.username)));
    const roleOf = new Map<string, string>(((roles.data as any[]) ?? []).map((r) => [String(r.username), String(r.role)]));
    const phones = new Map<string, string>((await listSettingsByPrefix(tenantId, "shopbot_phone:", 1500)).map(([c, v]) => [c, String(v?.n ?? "")]));
    const tgOf = new Map<string, string>();
    await Promise.all(linked.filter(([, v]) => !v.tg).map(async ([chat, v]) => {
      const g = await tgApi(cfg.token, "getChat", { chat_id: Number(chat) });
      const u = String(g.result?.username ?? "");
      if (u) { tgOf.set(chat, u); await writeSetting(tenantId, `shopbot_chat:${chat}`, { ...v, tg: u }); }
    }));
    const users = await Promise.all(linked.map(async ([chat, v]) => ({ chat, phone: phones.get(chat) ?? "", username: String(v.username), tg: String(v.tg || tgOf.get(chat) || ""), role: roleOf.get(String(v.username)) ?? "user", vip: vipSet.has(String(v.username)), botRole: String((await readSetting(tenantId, botRoleKey(String(v.username)))).data?.value?.role ?? ""), balance: (await getBalance(tenantId, String(v.username))) ?? 0 })));
    return NextResponse.json({ success: true, users }, { headers: NO_STORE });
  }
  if (action === "ledger") {
    const username = String(b?.username ?? "").trim().slice(0, 80);
    const linked = await listSettingsByPrefix(tenantId, "shopbot_chat:", 500);
    if (!username || !linked.some(([, v]) => v?.username === username)) return fail("Not a bot user.");
    const r = await tdb(tenantId).from("wallet_transactions").select("type, amount, balance_after, description, created_at").eq("username", username).order("created_at", { ascending: false }).limit(40);
    return NextResponse.json({ success: true, rows: (r.data as any[]) ?? [] }, { headers: NO_STORE });
  }

  if (action === "wallet" || action === "role") {
    const username = String(b?.username ?? "").trim().slice(0, 80);
    const linked = await listSettingsByPrefix(tenantId, "shopbot_chat:", 500);
    if (!username || !linked.some(([, v]) => v?.username === username)) return fail("Not a bot user.");
    if (action === "role") {
      const want = String(b?.role ?? "");
      if (want !== "user" && want !== "reseller" && want !== "vip") return fail("Role must be user, reseller or vip.");
      const role = want === "user" ? "user" : "reseller";
      // only plain customers/resellers can be switched here, never an admin account
      const up = await tdb(tenantId).from("users").update({ role }).eq("username", username).in("role", ["user", "reseller"]).select("id");
      if (up.error || !Array.isArray(up.data) || up.data.length !== 1) return fail("Could not change the role.");
      const vr = await loadVipRole(tenantId);
      const has = vr.users.includes(username);
      if (want === "vip" && !has) { vr.users = [...vr.users, username]; await saveVipRole(tenantId, vr); }
      else if (want !== "vip" && has) { vr.users = vr.users.filter((x) => x !== username); await saveVipRole(tenantId, vr); }
      return NextResponse.json({ success: true }, { headers: NO_STORE });
    }
    const amount = Math.round(Number(b?.amount) * 100) / 100;
    if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) return fail("Enter an amount between 1 and 100000.");
    const note = String(b?.note ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 80);
    const add = b?.op !== "remove";
    const r = add ? await creditWallet(tenantId, username, amount) : await debitWallet(tenantId, username, amount);
    if (!r.ok) return fail(!add && (r as any).reason === "insufficient" ? "The user does not have that much balance." : "Could not update the wallet.");
    await logWalletTransaction({ tenantId, username, type: add ? "credit" : "debit", amount, balance_after: r.balance, description: `${add ? "Added" : "Removed"} by ${auth.user.username}${note ? `: ${note}` : ""} [bot]` });
    return NextResponse.json({ success: true, balance: r.balance }, { headers: NO_STORE });
  }

  if (action === "products") {
    const pp = await loadProductPrefs(tenantId);
    return NextResponse.json({ success: true, hideMaint: pp.hideMaint, useBot: pp.useBot, groups: await listBotProducts(tenantId) }, { headers: NO_STORE });
  }
  if (action === "maint_set") {
    // bot-only maintenance for ONE product (the website status is not touched)
    const name = String(b?.name ?? "");
    const names = new Set((await listBotProducts(tenantId)).flatMap((g) => g.products.map((p) => p.name)));
    if (!names.has(name)) return fail("Unknown product.");
    const pr = await loadProductPrefs(tenantId);
    // first time: start from what the bot shows now (website maintenance), then the bot is independent
    const seed = pr.maintOwn ? pr.maint : (await listBotProducts(tenantId)).flatMap((g) => g.products.filter((p) => p.botMaint).map((p) => p.name));
    const set = new Set(seed);
    if (b?.on === true) set.add(name); else set.delete(name);
    const w = await saveProductPrefs(tenantId, { ...pr, maint: Array.from(set), maintOwn: true });
    if (w.error) return fail("Could not save.", 500);
    return NextResponse.json({ success: true, maint: Array.from(set) }, { headers: NO_STORE });
  }
  if (action === "products_save") {
    const names = new Set((await listBotProducts(tenantId)).flatMap((g) => g.products.map((p) => p.name)));
    const hidden = (Array.isArray(b?.hidden) ? b.hidden : []).map((x: any) => String(x)).filter((n: string) => names.has(n));
    const emoji: Record<string, string> = {};
    if (b?.emoji && typeof b.emoji === "object") for (const [k, e] of Object.entries(b.emoji)) { const v = String(e ?? "").trim(); if (v && names.has(k)) { if (v.length > 40 || /[<>]/.test(v)) return fail("Emoji is too long."); emoji[k] = v; } }
    // bot-only prices: { "Product|Duration": rupees }. Empty = same as the website.
    const valid = new Set((await listBotProducts(tenantId)).flatMap((g) => g.products.flatMap((p) => p.tiers.map((t) => `${p.name}|${t.duration}`))));
    const maintNames = (Array.isArray(b?.maint) ? b.maint : []).map((x: any) => String(x)).filter((n: string) => names.has(n));
    const readMap = (src: any): Record<string, number> | string => {
      const out: Record<string, number> = {};
      if (src && typeof src === "object") for (const [k, x] of Object.entries(src)) {
        if (x === "" || x === null || x === undefined) continue;
        const n = Math.round(Number(x) * 100) / 100;
        if (!valid.has(k)) continue;
        if (!Number.isFinite(n) || n < 1 || n > 100000) return "Bot prices must be between 1 and 100000.";
        out[k] = n;
      }
      return out;
    };
    const prices = readMap(b?.prices), rprices = readMap(b?.rprices), vprices = readMap(b?.vprices), pprices = readMap(b?.pprices);
    if (typeof pprices === "string") return fail(pprices);
    if (typeof prices === "string") return fail(prices);
    if (typeof rprices === "string") return fail(rprices);
    if (typeof vprices === "string") return fail(vprices);
    const w = await saveProductPrefs(tenantId, { hidden, emoji, hideMaint: b?.hideMaint === true, prices, rprices, vprices, pprices, maint: (await loadProductPrefs(tenantId)).maint, maintOwn: (await loadProductPrefs(tenantId)).maintOwn, useBot: b?.useBot !== false });
    if (w.error) return fail("Could not save.", 500);
    return NextResponse.json({ success: true }, { headers: NO_STORE });
  }
  if (action === "all_reseller" || action === "all_vip" || action === "all_pvt") {
    // BOT ONLY: nobody's website account is changed. Turn it off and every user is exactly as before.
    const mode = action === "all_pvt" ? "pvt" : action === "all_vip" ? "vip" : "reseller";
    await saveBotConfig(tenantId, { ...cfg, autoRole: mode });
    return NextResponse.json({ success: true, autoRole: mode }, { headers: NO_STORE });
  }
  if (action === "bot_role") {
    // one customer's own bot role ("" = follow the bot default). Bot only.
    const username = String(b?.username ?? "").trim();
    const role = String(b?.role ?? "");
    if (!username || username.length > 80) return fail("Choose a user.");
    if (role !== "" && role !== "user" && role !== "reseller" && role !== "vip" && role !== "pvt") return fail("Bad role.");
    const w = await writeSetting(tenantId, botRoleKey(username), { role });
    if (w.error) return fail("Could not save.", 500);
    return NextResponse.json({ success: true }, { headers: NO_STORE });
  }
  if (action === "auto_off") {
    await saveBotConfig(tenantId, { ...cfg, autoRole: "" });
    return NextResponse.json({ success: true, autoRole: "" }, { headers: NO_STORE });
  }
  if (action === "owner_code") {
    if (!cfg.token || !cfg.enabled) return fail("Connect the bot first.");
    return NextResponse.json({ success: true, code: await makeOwnerCode(tenantId), minutes: 10 }, { headers: NO_STORE });
  }
  if (action === "owner_unlink") {
    await saveOwners(tenantId, []);
    return NextResponse.json(await view(cfg, isOwner, tenantId, true), { headers: NO_STORE });
  }

  if (action === "connect") {
    const token = String(b?.token ?? "").trim();
    if (!TOKEN_RE.test(token)) return fail("That does not look like a bot token. Copy it from @BotFather.");
    const me = await tgApi(token, "getMe", {});
    if (!me.ok || !me.result?.username) return fail("Telegram did not accept this token. Check it and try again.");
    const host = (request.headers.get("x-forwarded-host") || request.headers.get("host") || "").split(",")[0].trim();
    if (!/^[a-z0-9.-]+$/i.test(host)) return fail("Could not work out the website address.");
    const secret = randomBytes(24).toString("hex");
    const hook = await tgApi(token, "setWebhook", { url: `https://${host}/api/tg-shop/${tenantId}`, secret_token: secret, allowed_updates: ["message", "callback_query"], drop_pending_updates: true });
    if (!hook.ok) return fail(`Could not start the bot: ${hook.error}`);
    await tgApi(token, "setMyCommands", { commands: [{ command: "start", description: "Open the store menu" }] });
    // switching to a new bot: stop the old one first
    if (cfg.token && cfg.token !== token) await tgApi(cfg.token, "deleteWebhook", {});
    const next = { ...cfg, token, secret, enabled: true, botUsername: String(me.result.username) };
    const w = await saveBotConfig(tenantId, next);
    if (w.error) return fail("Could not save. Try again.", 500);
    return NextResponse.json(await view(next, isOwner, tenantId, true), { headers: NO_STORE });
  }

  if (action === "disconnect" || action === "delete") {
    if (cfg.token) await tgApi(cfg.token, "deleteWebhook", {});
    // delete = forget the token AND every bot setting
    const next = action === "delete"
      ? { enabled: false, token: "", secret: "", botUsername: "", welcome: "", support: "", howto: "", channel: "", fileChannel: "", labels: {}, texts: {}, buttonColor: "", vipPrice: 0, vipMinOn: false, vipMin: 0, autoRole: "" as const, storeName: "", colors: {}, order: [], layout: "", maintenance: false, askPhone: true, website: true, features: { shop: true, orders: true, topup: true, reset: false, reseller: false, vip: false } }
      : { ...cfg, token: "", secret: "", enabled: false, botUsername: "" };
    await saveBotConfig(tenantId, next);
    return NextResponse.json(await view(next, isOwner, tenantId, true), { headers: NO_STORE });
  }

  if (action === "save") {
    const f = b?.features && typeof b.features === "object" ? b.features : {};
    const next = {
      ...cfg,
      welcome: String(b?.welcome ?? "").replace(/\r/g, "").replace(/[\u0000-\u0009\u000b-\u001f]/g, " ").trim().slice(0, 600),
      support: String(b?.support ?? "").trim().slice(0, 150),
      howto: String(b?.howto ?? "").trim().slice(0, 300),
      channel: String(b?.channel ?? "").trim().slice(0, 200),
      fileChannel: String(b?.fileChannel ?? "").trim().slice(0, 200),
      labels: cleanLabels(b?.labels),
      texts: cleanTexts(b?.texts),
      maintenance: b?.maintenance === true,
      buttonColor: ["primary", "success", "danger"].includes(String(b?.buttonColor)) ? String(b.buttonColor) : "",
      vipMinOn: b?.vipMinOn === true,
      vipMin: (() => { const n = Math.round(Number(b?.vipMin)); return Number.isFinite(n) && n >= 1 && n <= 50000 ? n : 0; })(),
      vipPrice: (() => { const n = Math.round(Number(b?.vipPrice)); return Number.isFinite(n) && n >= 1 && n <= 100000 ? n : 0; })(),
      storeName: cleanStoreName(b?.storeName),
      colors: cleanColors(b?.colors),
      order: cleanOrder(b?.order),
      layout: cleanLayout(b?.layout),
      askPhone: b?.askPhone !== false,
      website: b?.website !== false,
      features: {
        shop: f.shop !== false,
        orders: f.orders !== false,
        topup: f.topup !== false,
        reseller: f.reseller === true,
        vip: f.vip === true,
        // key reset uses the platform owner's Sarif account: owner store only
        reset: isOwner ? f.reset === true : false,
      },
    };
    if (next.support && !/^(https?:\/\/\S+|@?[A-Za-z][A-Za-z0-9_]{3,31})$/.test(next.support)) return fail("Support must be a link or a @username.");
    const badLink = [next.channel, next.fileChannel].find((x) => x && !/^(https?:\/\/\S+|@?[A-Za-z][A-Za-z0-9_]{3,31})$/.test(x));
    if (badLink) return fail("Channel must be a link or a @username.");
    if (next.howto && !/^https?:\/\/\S+$/i.test(next.howto)) return fail("How-to link must start with https://");
    if (b?.upgradePrice !== undefined && b?.upgradePrice !== "") {
      const sp = await saveStoreOptions(tenantId, { upgradePrice: b.upgradePrice });
      if (!sp.ok) return fail(sp.error);
    }
    const w = await saveBotConfig(tenantId, next);
    if (w.error) return fail("Could not save. Try again.", 500);
    return NextResponse.json(await view(next, isOwner, tenantId, true), { headers: NO_STORE });
  }

  return fail("Unknown action.");
}
