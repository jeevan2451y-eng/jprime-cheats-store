/**
 * Telegram SHOP BOT: every store (owner or co-admin) can connect its OWN bot (token from @BotFather).
 * Customers sign in with their store account, browse, buy with the store wallet, see orders, open the website to top up.
 * Everything runs through the same trusted price, wallet and delivery code as the website. Server only.
 * Stored in app_settings per store: shop_bot (config), shopbot_chat:<chat> (signed-in account), shopbot_state:<chat> (one-step memory).
 */
import { createHash, randomBytes } from "crypto";
import { tdb, readSetting, writeSetting } from "@/lib/tenant-db";
import { OWNER_TENANT_ID, canTransact, storeSiteUrl, SUSPENDED_MESSAGE, type Tenant } from "@/lib/tenant";
import { rateLimit, verifyPassword, normalizeRole } from "@/lib/auth";
import { categoriesFor, categoryLabel } from "@/lib/categories";
import { getTrustedQuote } from "@/lib/pricing";
import { releaseProduct } from "@/lib/release-product";
import { sendTelegramPurchase } from "@/lib/telegram";
import { isResellerRole } from "@/lib/roles";
import { acquire, creditWallet, debitWallet, getBalance, logWalletTransaction, release } from "@/lib/wallet";
import { sarifConfigured, sarifReset, sarifResetApis } from "@/lib/sarif";

export type BotFeatures = { shop: boolean; orders: boolean; topup: boolean; reset: boolean };
export type BotConfig = { enabled: boolean; token: string; secret: string; botUsername: string; welcome: string; support: string; features: BotFeatures };
export const DEFAULT_FEATURES: BotFeatures = { shop: true, orders: true, topup: true, reset: false };

const KEY = "shop_bot";
export async function loadBotConfig(tenantId: string): Promise<BotConfig> {
  const r = await readSetting(tenantId, KEY);
  const v: any = r.data?.value && typeof r.data.value === "object" ? r.data.value : {};
  return {
    enabled: v.enabled === true,
    token: typeof v.token === "string" ? v.token : "",
    secret: typeof v.secret === "string" ? v.secret : "",
    botUsername: typeof v.botUsername === "string" ? v.botUsername : "",
    welcome: typeof v.welcome === "string" ? v.welcome.slice(0, 400) : "",
    support: typeof v.support === "string" ? v.support.slice(0, 200) : "",
    features: { ...DEFAULT_FEATURES, ...(v.features && typeof v.features === "object" ? { shop: v.features.shop !== false, orders: v.features.orders !== false, topup: v.features.topup !== false, reset: v.features.reset === true } : {}) },
  };
}
export async function saveBotConfig(tenantId: string, c: BotConfig) {
  return writeSetting(tenantId, KEY, c);
}

/* ---------------- Telegram API ---------------- */
export async function tgApi(token: string, method: string, payload: Record<string, unknown>): Promise<{ ok: boolean; result?: any; error?: string }> {
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload), cache: "no-store", signal: AbortSignal.timeout(12_000) });
    const j: any = await res.json().catch(() => null);
    return j?.ok ? { ok: true, result: j.result } : { ok: false, error: String(j?.description || `Telegram HTTP ${res.status}`) };
  } catch {
    return { ok: false, error: "Could not reach Telegram." };
  }
}

/* ---------------- small helpers ---------------- */
const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const money = (n: number) => `₹${Number.isInteger(n) ? n : n.toFixed(2)}`;
const tag = (name: string, duration: string) => createHash("sha1").update(`${name}|${duration}`).digest("hex").slice(0, 4);
type Btn = { text: string; callback_data?: string; url?: string };
const cb = (text: string, data: string): Btn => ({ text, callback_data: data });

type Linked = { username: string; role: string } | null;
type Ctx = { tenant: Tenant; cfg: BotConfig; chatId: number; msgId: number | null; user: Linked; site: string };

async function say(ctx: Ctx, text: string, rows: Btn[][] = []) {
  const reply_markup = { inline_keyboard: rows };
  if (ctx.msgId) {
    const r = await tgApi(ctx.cfg.token, "editMessageText", { chat_id: ctx.chatId, message_id: ctx.msgId, text, parse_mode: "HTML", disable_web_page_preview: true, reply_markup });
    if (r.ok || /not modified/i.test(r.error ?? "")) return;
  }
  await tgApi(ctx.cfg.token, "sendMessage", { chat_id: ctx.chatId, text, parse_mode: "HTML", disable_web_page_preview: true, reply_markup });
}

/* ---------------- account link + one-step memory ---------------- */
async function getLinked(tenantId: string, chatId: number): Promise<Linked> {
  const r = await readSetting(tenantId, `shopbot_chat:${chatId}`);
  const v = r.data?.value;
  if (!v?.username) return null;
  const u = await tdb(tenantId).from("users").select("username, role").eq("username", String(v.username)).maybeSingle();
  if (u.error || !u.data) return null;
  return { username: String((u.data as any).username), role: normalizeRole((u.data as any).role) };
}
const setLinked = (tenantId: string, chatId: number, username: string | null) => writeSetting(tenantId, `shopbot_chat:${chatId}`, username ? { username } : {});
type State = { step?: string; [k: string]: unknown };
async function getState(tenantId: string, chatId: number): Promise<State> {
  const r = await readSetting(tenantId, `shopbot_state:${chatId}`);
  return r.data?.value && typeof r.data.value === "object" ? r.data.value : {};
}
const setState = (tenantId: string, chatId: number, s: State) => writeSetting(tenantId, `shopbot_state:${chatId}`, s);

/* ---------------- catalogue ---------------- */
type ShopTier = { duration: string; price: number; reseller: number | null };
type ShopProduct = { name: string; category: string; status: string; tiers: ShopTier[] };
const num = (v: unknown) => { const n = parseFloat(String(v ?? "").replace(/[^\d.]/g, "")); return Number.isFinite(n) ? n : 0; };

async function loadShop(tenantId: string): Promise<{ cats: string[]; byCat: Record<string, ShopProduct[]> }> {
  const [cat, ov] = await Promise.all([
    tdb(tenantId).from("products_catalog").select("name, data").order("id", { ascending: true }),
    tdb(tenantId).from("product_prices").select("product_name, duration, price_inr, reseller_price"),
  ]);
  const over = new Map<string, { p: number; r: number | null }>();
  const maint = new Set<string>();
  for (const r of ((ov.data as any[]) ?? [])) {
    if (r.duration === "__status__") { if (Number(r.price_inr) === 1) maint.add(String(r.product_name)); continue; }
    over.set(`${r.product_name}|${String(r.duration).trim()}`, { p: Number(r.price_inr), r: r.reseller_price != null && Number(r.reseller_price) > 0 ? Number(r.reseller_price) : null });
  }
  const list: ShopProduct[] = [];
  for (const row of ((cat.data as any[]) ?? [])) {
    const d = row?.data;
    if (!d || d.hidden === true || d.kind === "guild" || d.kind === "glory") continue;
    const tiers: ShopTier[] = (Array.isArray(d.prices) ? d.prices : []).filter((t: any) => String(t?.duration ?? "").trim() && String(t.duration) !== "__status__").map((t: any) => {
      const o = over.get(`${row.name}|${String(t.duration).trim()}`);
      return { duration: String(t.duration).trim(), price: o && Number.isFinite(o.p) && o.p > 0 ? o.p : num(t.priceINR), reseller: o?.r ?? (t.resellerPrice ? num(t.resellerPrice) : null) };
    }).filter((t: ShopTier) => t.price > 0);
    if (!tiers.length) continue;
    list.push({ name: String(row.name), category: String(d.category || "others"), status: maint.has(String(row.name)) || String(d.status || "").toUpperCase() === "MAINTENANCE" ? "MAINTENANCE" : "ONLINE", tiers });
  }
  const cats = categoriesFor(list.map((p) => p.category)).filter((c) => list.some((p) => p.category === c));
  const byCat: Record<string, ShopProduct[]> = {};
  for (const c of cats) byCat[c] = list.filter((p) => p.category === c);
  return { cats, byCat };
}

/* ---------------- screens ---------------- */
async function home(ctx: Ctx) {
  const { cfg, user, tenant } = ctx;
  const rows: Btn[][] = [];
  let head = `▍<b>${esc(tenant.brandName || "Store")}</b>\n`;
  if (user) {
    const bal = (await getBalance(tenant.id, user.username)) ?? 0;
    head += `\n👤 <b>${esc(user.username)}</b>${isResellerRole(user.role) ? "  ·  reseller" : ""}\n💰 Wallet  <b>${money(bal)}</b>\n`;
  } else head += `\nSign in with your store account to buy.\n`;
  if (cfg.welcome) head += `\n${esc(cfg.welcome)}\n`;
  const r1: Btn[] = [];
  if (cfg.features.shop) r1.push(cb("🛍 Store", "s"));
  if (cfg.features.orders && user) r1.push(cb("📦 My orders", "o"));
  if (r1.length) rows.push(r1);
  const r2: Btn[] = [];
  if (cfg.features.topup && ctx.site) r2.push({ text: "💳 Add money", url: ctx.site });
  if (cfg.features.reset && user && tenant.id === OWNER_TENANT_ID && sarifConfigured()) r2.push(cb("🔐 Reset key", "r"));
  if (r2.length) rows.push(r2);
  const r3: Btn[] = [];
  if (cfg.support) r3.push({ text: "🆘 Support", url: /^https?:\/\//i.test(cfg.support) ? cfg.support : `https://t.me/${cfg.support.replace(/^@/, "")}` });
  r3.push(user ? cb("🚪 Sign out", "out") : cb("🔑 Sign in", "in"));
  rows.push(r3);
  await say(ctx, head, rows);
}

async function categories(ctx: Ctx) {
  const shop = await loadShop(ctx.tenant.id);
  if (!shop.cats.length) return say(ctx, "Nothing is on sale right now.", [[cb("‹ Back", "h")]]);
  const rows: Btn[][] = shop.cats.map((c, i) => [cb(`${categoryLabel(c)}  ·  ${shop.byCat[c].length}`, `c:${i}:0`)]);
  rows.push([cb("‹ Back", "h")]);
  await say(ctx, "▍<b>Pick a section</b>", rows);
}

const PAGE = 8;
async function productList(ctx: Ctx, ci: number, page: number) {
  const shop = await loadShop(ctx.tenant.id);
  const cat = shop.cats[ci];
  if (!cat) return categories(ctx);
  const items = shop.byCat[cat];
  const slice = items.slice(page * PAGE, page * PAGE + PAGE);
  const rows: Btn[][] = slice.map((p, k) => [cb(`${p.status === "MAINTENANCE" ? "🛠 " : ""}${p.name}`.slice(0, 60), `p:${ci}:${page * PAGE + k}`)]);
  const nav: Btn[] = [];
  if (page > 0) nav.push(cb("‹ Prev", `c:${ci}:${page - 1}`));
  if ((page + 1) * PAGE < items.length) nav.push(cb("Next ›", `c:${ci}:${page + 1}`));
  if (nav.length) rows.push(nav);
  rows.push([cb("‹ Sections", "s")]);
  await say(ctx, `▍<b>${esc(categoryLabel(cat))}</b>\nChoose a product`, rows);
}

async function productPage(ctx: Ctx, ci: number, pi: number) {
  const shop = await loadShop(ctx.tenant.id);
  const cat = shop.cats[ci];
  const p = cat ? shop.byCat[cat][pi] : undefined;
  if (!p) return categories(ctx);
  const reseller = !!ctx.user && isResellerRole(ctx.user.role);
  if (p.status === "MAINTENANCE") return say(ctx, `▍<b>${esc(p.name)}</b>\n\n🛠 Under maintenance. Please check back soon.`, [[cb("‹ Back", `c:${ci}:${Math.floor(pi / PAGE)}`)]]);
  const rows: Btn[][] = p.tiers.slice(0, 12).map((t, ti) => [cb(`${t.duration}  ·  ${money(reseller && t.reseller ? t.reseller : t.price)}`, `b:${ci}:${pi}:${ti}:${tag(p.name, t.duration)}`)]);
  rows.push([cb("‹ Back", `c:${ci}:${Math.floor(pi / PAGE)}`)]);
  await say(ctx, `▍<b>${esc(p.name)}</b>\nPick a plan`, rows);
}

async function confirmBuy(ctx: Ctx, ci: number, pi: number, ti: number, h: string) {
  if (!ctx.user) return signInPrompt(ctx);
  const shop = await loadShop(ctx.tenant.id);
  const cat = shop.cats[ci];
  const p = cat ? shop.byCat[cat][pi] : undefined;
  const t = p?.tiers[ti];
  if (!p || !t || tag(p.name, t.duration) !== h) return say(ctx, "This list changed. Please open the store again.", [[cb("🛍 Store", "s")]]);
  const q = await getTrustedQuote({ tenantId: ctx.tenant.id, username: ctx.user.username, role: ctx.user.role, productName: p.name, duration: t.duration });
  if (!q.ok) return say(ctx, esc(q.error), [[cb("‹ Back", `p:${ci}:${pi}`)]]);
  if (q.status === "MAINTENANCE") return say(ctx, "🛠 This product is under maintenance.", [[cb("‹ Back", `p:${ci}:${pi}`)]]);
  const bal = (await getBalance(ctx.tenant.id, ctx.user.username)) ?? 0;
  const nonce = randomBytes(6).toString("hex");
  await setState(ctx.tenant.id, ctx.chatId, { step: "pay", nonce, name: p.name, duration: t.duration, price: q.price });
  const short = bal < q.price;
  const rows: Btn[][] = [];
  if (!short) rows.push([cb(`✅ Pay ${money(q.price)}`, `y:${nonce}`)]);
  else if (ctx.site) rows.push([{ text: "💳 Add money", url: ctx.site }]);
  rows.push([cb("‹ Back", `p:${ci}:${pi}`)]);
  await say(ctx, `▍<b>Confirm order</b>\n\n📦 ${esc(p.name)}\n⏱ ${esc(t.duration)}\n💵 Price  <b>${money(q.price)}</b>\n💰 Wallet <b>${money(bal)}</b>${short ? "\n\n⚠️ Not enough balance." : ""}`, rows);
}

/** Same steps as the website wallet purchase: trusted price, atomic debit, deliver, refund once on failure, history, store alert. */
async function payNow(ctx: Ctx, nonce: string) {
  if (!ctx.user) return signInPrompt(ctx);
  const tenantId = ctx.tenant.id, { username, role } = ctx.user;
  const st = await getState(tenantId, ctx.chatId);
  if (st.step !== "pay" || st.nonce !== nonce) return say(ctx, "This order was already handled or expired.", [[cb("🛍 Store", "s")]]);
  await setState(tenantId, ctx.chatId, {}); // one-time: a repeated tap or Telegram retry can never pay twice
  if (!canTransact(ctx.tenant)) return say(ctx, esc(SUSPENDED_MESSAGE), [[cb("‹ Menu", "h")]]);
  if (!rateLimit(`shopbot-buy:${tenantId}:${username}`, 10, 60_000)) return say(ctx, "Too many requests. Wait a minute.", [[cb("‹ Menu", "h")]]);
  const lockKey = `wallet-buy:${tenantId}:${username}`;
  if (!acquire(lockKey)) return say(ctx, "Another purchase is in progress.", [[cb("‹ Menu", "h")]]);
  try {
    const productName = String(st.name), duration = String(st.duration), shown = Number(st.price);
    const quote = await getTrustedQuote({ tenantId, username, role, productName, duration });
    if (!quote.ok) return say(ctx, esc(quote.error), [[cb("‹ Menu", "h")]]);
    if (quote.status === "MAINTENANCE") return say(ctx, "🛠 This product is under maintenance.", [[cb("‹ Menu", "h")]]);
    if (quote.price !== shown) return say(ctx, "The price just changed. Please open the product again.", [[cb("🛍 Store", "s")]]);
    const debit = await debitWallet(tenantId, username, quote.price);
    if (!debit.ok) return say(ctx, debit.reason === "insufficient" ? "Not enough wallet balance." : "Payment could not be processed.", [[cb("‹ Menu", "h")]]);
    await logWalletTransaction({ tenantId, username, type: "purchase", amount: quote.price, balance_after: debit.balance, description: `Purchase: ${productName} (${duration}) [bot]` });
    let key: string | null = null;
    try {
      const d: any = await releaseProduct({ tenantId, username, product_name: productName, duration });
      if (d?.success && typeof d.key === "string" && d.key.trim()) key = d.key.trim();
      else console.error("BOT DELIVERY FAILED:", String(d?.error ?? d?.message ?? "no key").slice(0, 200));
    } catch (e) { console.error("BOT DELIVERY EXCEPTION:", e instanceof Error ? e.message.slice(0, 200) : "exception"); }
    if (!key) {
      const back = await creditWallet(tenantId, username, quote.price);
      if (back.ok) {
        await logWalletTransaction({ tenantId, username, type: "refund", amount: quote.price, balance_after: back.balance, description: `Refund (delivery failed): ${productName} (${duration}) [bot]` });
        return say(ctx, "Out of stock right now. You were <b>not charged</b>. Please try again later.", [[cb("‹ Menu", "h")]]);
      }
      console.error("BOT REFUND FAILED - MANUAL REVIEW:", { username, amount: quote.price, productName, duration });
      return say(ctx, "Delivery failed and the refund needs support review. Please contact support.", [[cb("‹ Menu", "h")]]);
    }
    const at = new Date().toISOString();
    const h = await tdb(tenantId).from("purchase_history").insert([{ username, product_name: productName, duration, key_code: key, price_paid: String(quote.price), purchased_at: at, created_at: at }]);
    if (h.error) console.error("BOT HISTORY INSERT FAILED:", h.error.message);
    try { await sendTelegramPurchase({ username, product: productName, duration, amount: quote.price, method: "Wallet", reseller: isResellerRole(role), key, tenantId }); } catch {}
    await say(ctx, `▍<b>Order complete ✅</b>\n\n📦 ${esc(productName)}\n⏱ ${esc(duration)}\n\n🔑 <code>${esc(key)}</code>\n\n💰 Wallet left  <b>${money(debit.balance)}</b>`, [[cb("🛍 Store", "s"), cb("‹ Menu", "h")]]);
  } finally {
    release(lockKey);
  }
}

async function orders(ctx: Ctx) {
  if (!ctx.user) return signInPrompt(ctx);
  const r = await tdb(ctx.tenant.id).from("purchase_history").select("product_name, duration, key_code, price_paid, purchased_at").eq("username", ctx.user.username).order("purchased_at", { ascending: false }).limit(6);
  const rows = ((r.data as any[]) ?? []);
  if (!rows.length) return say(ctx, "▍<b>My orders</b>\n\nNo orders yet.", [[cb("‹ Menu", "h")]]);
  const body = rows.map((o) => `📦 <b>${esc(o.product_name)}</b> · ${esc(o.duration)}\n🔑 <code>${esc(o.key_code)}</code>\n🕒 ${esc(String(o.purchased_at ?? "").slice(0, 10))}`).join("\n\n");
  await say(ctx, `▍<b>My orders</b>  (last ${rows.length})\n\n${body}`.slice(0, 3900), [[cb("‹ Menu", "h")]]);
}

async function signInPrompt(ctx: Ctx) {
  await setState(ctx.tenant.id, ctx.chatId, { step: "login_user" });
  await say(ctx, "▍<b>Sign in</b>\n\nSend your store <b>username</b> (or mobile number).\n\nNo account? Create one on the website first.", [[...(ctx.site ? [{ text: "🌐 Website", url: ctx.site } as Btn] : []), cb("✖ Cancel", "h")]]);
}

async function resetList(ctx: Ctx) {
  if (!ctx.user || !ctx.cfg.features.reset || ctx.tenant.id !== OWNER_TENANT_ID || !sarifConfigured()) return home(ctx);
  const r = await sarifResetApis();
  if (!r.ok) return say(ctx, "Key reset is not available right now.", [[cb("‹ Menu", "h")]]);
  const apis = r.apis.filter((a) => !a.requires_password && a.actions.includes("reset"));
  if (!apis.length) return say(ctx, "Key reset is not available right now.", [[cb("‹ Menu", "h")]]);
  const rows: Btn[][] = [];
  for (let i = 0; i < apis.length; i += 2) rows.push(apis.slice(i, i + 2).map((a, k) => cb(a.name.slice(0, 28), `rk:${i + k}`)));
  rows.push([cb("‹ Menu", "h")]);
  await say(ctx, "▍<b>Reset key</b>\nChoose the product", rows);
}

/* ---------------- entry point ---------------- */
export async function handleBotUpdate(tenant: Tenant, cfg: BotConfig, update: any) {
  const m = update?.message, q = update?.callback_query;
  const chat = m?.chat ?? q?.message?.chat;
  if (!chat || chat.type !== "private") return;
  const chatId = Number(chat.id);
  if (!Number.isFinite(chatId)) return;
  const user = await getLinked(tenant.id, chatId);
  const site = await storeSiteUrl(tenant.id);
  const ctx: Ctx = { tenant, cfg, chatId, msgId: q?.message?.message_id ?? null, user, site };

  if (q) {
    await tgApi(cfg.token, "answerCallbackQuery", { callback_query_id: q.id });
    const d = String(q.data ?? "").slice(0, 64);
    const p = d.split(":");
    const n = (i: number) => Math.max(0, Math.min(10_000, parseInt(p[i] ?? "0", 10) || 0));
    switch (p[0]) {
      case "h": await setState(tenant.id, chatId, {}); return home(ctx);
      case "in": return signInPrompt(ctx);
      case "out": await setLinked(tenant.id, chatId, null); await setState(tenant.id, chatId, {}); return home({ ...ctx, user: null });
      case "s": return cfg.features.shop ? categories(ctx) : home(ctx);
      case "c": return cfg.features.shop ? productList(ctx, n(1), n(2)) : home(ctx);
      case "p": return cfg.features.shop ? productPage(ctx, n(1), n(2)) : home(ctx);
      case "b": return cfg.features.shop ? confirmBuy(ctx, n(1), n(2), n(3), String(p[4] ?? "")) : home(ctx);
      case "y": return cfg.features.shop ? payNow(ctx, String(p[1] ?? "")) : home(ctx);
      case "o": return cfg.features.orders ? orders(ctx) : home(ctx);
      case "r": return resetList(ctx);
      case "rk": {
        if (!user || !cfg.features.reset || tenant.id !== OWNER_TENANT_ID) return home(ctx);
        const r = await sarifResetApis();
        const apis = r.ok ? r.apis.filter((a) => !a.requires_password && a.actions.includes("reset")) : [];
        const a = apis[n(1)];
        if (!a) return resetList(ctx);
        await setState(tenant.id, chatId, { step: "reset_key", api_id: a.id, name: a.name });
        return say(ctx, `▍<b>Reset key</b>\n${esc(a.name)}\n\nSend the key to reset.`, [[cb("✖ Cancel", "h")]]);
      }
      default: return home(ctx);
    }
  }

  const text = String(m?.text ?? "").trim();
  if (!text) return;
  const del = () => tgApi(cfg.token, "deleteMessage", { chat_id: chatId, message_id: m.message_id });
  if (/^\/(start|menu)\b/i.test(text)) { await setState(tenant.id, chatId, {}); return home(ctx); }

  const st = await getState(tenant.id, chatId);
  if (st.step === "login_user") {
    await del();
    if (text.length > 100) return say(ctx, "That looks wrong. Send your username again.", []);
    await setState(tenant.id, chatId, { step: "login_pass", username: text });
    return say(ctx, "▍<b>Sign in</b>\n\nNow send your <b>password</b>. I will delete the message right away.", [[cb("✖ Cancel", "h")]]);
  }
  if (st.step === "login_pass") {
    await del();
    await setState(tenant.id, chatId, {});
    const ident = String(st.username ?? "");
    if (!rateLimit(`shopbot-login:${tenant.id}:${chatId}`, 6, 10 * 60_000) || !rateLimit(`shopbot-login-id:${tenant.id}:${ident.toLowerCase()}`, 10, 10 * 60_000)) return say(ctx, "Too many attempts. Try again later.", [[cb("‹ Menu", "h")]]);
    const db = tdb(tenant.id);
    const [a, b] = await Promise.all([db.from("users").select("username, role, password").eq("username", ident).limit(5), db.from("users").select("username, role, password").eq("mobile_number", ident).limit(5)]);
    const found = [...((a.data as any[]) ?? []), ...((b.data as any[]) ?? [])].find((u) => text.length <= 200 && verifyPassword(text, String(u.password ?? "")));
    if (!found) return say(ctx, "❌ Wrong username or password.", [[cb("🔑 Try again", "in"), cb("‹ Menu", "h")]]);
    await setLinked(tenant.id, chatId, String(found.username));
    return home({ ...ctx, user: { username: String(found.username), role: normalizeRole(found.role) }, msgId: null });
  }
  if (st.step === "reset_key" && user && cfg.features.reset && tenant.id === OWNER_TENANT_ID) {
    await setState(tenant.id, chatId, {});
    const day = new Date().toISOString().slice(0, 10);
    const ck = `shopbot_reset:${user.username}:${day}`;
    const cur = await readSetting(tenant.id, ck);
    const used = Number(cur.data?.value?.n ?? 0);
    if (used >= 2) return say(ctx, "You reached today's reset limit. Try tomorrow.", [[cb("‹ Menu", "h")]]);
    if (text.length > 300) return say(ctx, "That key looks wrong.", [[cb("‹ Menu", "h")]]);
    await writeSetting(tenant.id, ck, { n: used + 1 });
    const r = await sarifReset({ api_id: String(st.api_id), key: text });
    return say(ctx, r.ok ? `✅ ${esc(r.message)}` : `❌ ${esc(r.error)}`, [[cb("‹ Menu", "h")]]);
  }
  return home({ ...ctx, msgId: null });
}
