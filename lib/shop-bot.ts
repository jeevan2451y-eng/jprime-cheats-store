/**
 * Telegram SHOP BOT: every store (owner or co-admin) can connect its OWN bot (token from @BotFather).
 * Customers sign in with their store account, browse, buy with the store wallet, see orders, open the website to top up.
 * Everything runs through the same trusted price, wallet and delivery code as the website. Server only.
 * Stored in app_settings per store: shop_bot (config), shopbot_chat:<chat> (signed-in account), shopbot_state:<chat> (one-step memory).
 */
import { loadVisibility } from "@/lib/product-visibility";
import { createHash, randomBytes } from "crypto";
import { tdb, readSetting, writeSetting } from "@/lib/tenant-db";
import { OWNER_TENANT_ID, canTransact, storeSiteUrl, SUSPENDED_MESSAGE, type Tenant } from "@/lib/tenant";
import { rateLimit, verifyPassword, normalizeRole, hashPassword } from "@/lib/auth";
import { categoriesFor, categoryLabel } from "@/lib/categories";
import { getTrustedQuote } from "@/lib/pricing";
import { releaseProduct } from "@/lib/release-product";
import { sendTelegramPurchase } from "@/lib/telegram";
import { isResellerRole } from "@/lib/roles";
import { acquire, creditWallet, debitWallet, finalizeDeposit, getBalance, logWalletTransaction, release } from "@/lib/wallet";
import { isVipUser, loadVipRole, saveVipRole } from "@/lib/vip-role";
import { createGatewayOrder, gatewayNeedsUtr, getActiveGatewayId, getGatewayConfig, isAmountAcceptable, normalizeBankReference, resolveGatewayId, tenantGatewayReady, verifyGatewayPayment } from "@/lib/payment-gateway";
import { getStoreOptions } from "@/lib/store-options";
import { upgradeToReseller } from "@/lib/upgrade-reseller";
import { loadResetItems, publicMsg } from "@/lib/key-reset";
import { sarifConfigured, sarifReset, sarifResetApis } from "@/lib/sarif";

export type BotFeatures = { shop: boolean; orders: boolean; topup: boolean; reset: boolean; reseller: boolean; vip: boolean };
export type BotConfig = { enabled: boolean; token: string; secret: string; botUsername: string; welcome: string; support: string; howto: string; channel: string; fileChannel: string; labels: Record<string, string>; texts: Record<string, string>; maintenance: boolean; askPhone: boolean; buttonColor: string; vipPrice: number; vipMinOn: boolean; vipMin: number; autoRole: "" | "reseller" | "vip" | "pvt"; storeName: string; colors: Record<string, string>; order: string[]; layout: string; website: boolean; features: BotFeatures };
export const LABEL_KEYS = ["vip", "shop", "topup", "profile", "orders", "reseller", "support", "howto", "signin", "signout", "website", "channel", "files"] as const;
export const cleanLabels = (v: any): Record<string, string> => { const o: Record<string, string> = {}; for (const k of LABEL_KEYS) { const t = String(v?.[k] ?? "").replace(/[\u0000-\u001f<>&]/g, "").trim().slice(0, 24); if (t) o[k] = t; } return o; };
/** Main-menu buttons the store can re-order and colour. "signin" also stands for Sign out. */
export const ORDER_KEYS = ["shop", "profile", "orders", "topup", "reset", "reseller", "vip", "howto", "support", "channel", "files", "signin", "website"] as const;
const COLORS = ["primary", "success", "danger", "plain"];
export const cleanColors = (v: any): Record<string, string> => { const o: Record<string, string> = {}; for (const k of ORDER_KEYS) { const t = String(v?.[k] ?? ""); if (COLORS.includes(t)) o[k] = t; } return o; };
export const cleanOrder = (v: any): string[] => (Array.isArray(v) ? Array.from(new Set(v.map((x) => String(x)).filter((x) => (ORDER_KEYS as readonly string[]).includes(x)))) : []);
export const cleanLayout = (v: any): string => (["1", "2", "3"].includes(String(v)) ? String(v) : "");
export const cleanStoreName = (v: any): string => String(v ?? "").replace(/[\u0000-\u001f<>&]/g, "").trim().slice(0, 30);
const lbl = (c: BotConfig, k: string, d: string) => c.labels[k] || d;
const linkOf = (v: string) => (/^https?:\/\//i.test(v) ? v : v ? `https://t.me/${v.replace(/^@/, "")}` : "");
export const DEFAULT_FEATURES: BotFeatures = { shop: true, orders: true, topup: true, reset: false, reseller: false, vip: false };

const KEY = "shop_bot";
export async function loadBotConfig(tenantId: string): Promise<BotConfig> {
  const r = await readSetting(tenantId, KEY);
  const v: any = r.data?.value && typeof r.data.value === "object" ? r.data.value : {};
  return {
    enabled: v.enabled === true,
    token: typeof v.token === "string" ? v.token : "",
    secret: typeof v.secret === "string" ? v.secret : "",
    botUsername: typeof v.botUsername === "string" ? v.botUsername : "",
    welcome: typeof v.welcome === "string" ? v.welcome.slice(0, 600) : "",
    support: typeof v.support === "string" ? v.support.slice(0, 200) : "",
    howto: typeof v.howto === "string" ? v.howto.slice(0, 300) : "",
    channel: typeof v.channel === "string" ? v.channel.slice(0, 200) : "",
    fileChannel: typeof v.fileChannel === "string" ? v.fileChannel.slice(0, 200) : "",
    labels: cleanLabels(v.labels),
    texts: cleanTexts(v.texts),
    maintenance: v.maintenance === true,
    buttonColor: ["primary", "success", "danger"].includes(v.buttonColor) ? v.buttonColor : "",
    vipMinOn: v.vipMinOn === true,
    autoRole: v.autoRole === "pvt" ? "pvt" : v.autoRole === "vip" ? "vip" : v.autoRole === "reseller" ? "reseller" : "",
    vipMin: Number.isFinite(Number(v.vipMin)) && Number(v.vipMin) >= 1 && Number(v.vipMin) <= 50000 ? Math.round(Number(v.vipMin)) : 0,
    vipPrice: Number.isFinite(Number(v.vipPrice)) && Number(v.vipPrice) >= 1 && Number(v.vipPrice) <= 100000 ? Math.round(Number(v.vipPrice)) : 0,
    storeName: cleanStoreName(v.storeName),
    colors: cleanColors(v.colors),
    order: cleanOrder(v.order),
    layout: cleanLayout(v.layout),
    askPhone: v.askPhone !== false,
    website: v.website !== false,
    features: { ...DEFAULT_FEATURES, ...(v.features && typeof v.features === "object" ? { shop: v.features.shop !== false, orders: v.features.orders !== false, topup: v.features.topup !== false, reset: v.features.reset === true, reseller: v.features.reseller === true, vip: v.features.vip === true } : {}) },
  };
}
export async function saveBotConfig(tenantId: string, c: BotConfig) {
  return writeSetting(tenantId, KEY, c);
}


/* ---------------- languages (Telegram menu text only; product names are never translated) ---------------- */
export const LANGS = [["en", "English"], ["ta", "தமிழ்"], ["hi", "हिन्दी"], ["te", "తెలుగు"], ["ne", "नेपाली"]] as const;
type Lang = "en" | "ta" | "hi" | "te" | "ne";
const LI: Record<string, number> = { ta: 0, hi: 1, te: 2, ne: 3 };
/** English text -> [Tamil, Hindi, Telugu, Nepali]. Anything not listed stays English. */
const PH: Record<string, string[]> = {
  "🛍 Store": ["🛍 கடை", "🛍 स्टोर", "🛍 స్టోర్", "🛍 स्टोर"],
  "👤 Profile": ["👤 சுயவிவரம்", "👤 प्रोफ़ाइल", "👤 ప్రొఫైల్", "👤 प्रोफाइल"],
  "📦 My orders": ["📦 என் ஆர்டர்கள்", "📦 मेरे ऑर्डर", "📦 నా ఆర్డర్లు", "📦 मेरा अर्डर"],
  "💳 Add balance": ["💳 பணம் சேர்", "💳 बैलेंस जोड़ें", "💳 బ్యాలెన్స్ జోడించండి", "💳 ब्यालेन्स थप्नुहोस्"],
  "⭐ Become reseller": ["⭐ ரீசெல்லர் ஆகுங்கள்", "⭐ रिसेलर बनें", "⭐ రీసెల్లర్ అవ్వండి", "⭐ रिसेलर बन्नुहोस्"],
  "🆘 Support": ["🆘 உதவி", "🆘 सहायता", "🆘 సహాయం", "🆘 सहयोग"],
  "📘 How to use": ["📘 பயன்படுத்துவது எப்படி", "📘 कैसे उपयोग करें", "📘 ఎలా వాడాలి", "📘 कसरी प्रयोग गर्ने"],
  "📢 Main channel": ["📢 முதன்மை சேனல்", "📢 मुख्य चैनल", "📢 ప్రధాన ఛానల్", "📢 मुख्य च्यानल"],
  "📁 File channel": ["📁 கோப்பு சேனல்", "📁 फ़ाइल चैनल", "📁 ఫైల్ ఛానల్", "📁 फाइल च्यानल"],
  "🔑 Sign in": ["🔑 உள்நுழை", "🔑 साइन इन", "🔑 సైన్ ఇన్", "🔑 साइन इन"],
  "🚪 Sign out": ["🚪 வெளியேறு", "🚪 साइन आउट", "🚪 సైన్ అవుట్", "🚪 साइन आउट"],
  "🌐 Website": ["🌐 இணையதளம்", "🌐 वेबसाइट", "🌐 వెబ్‌సైట్", "🌐 वेबसाइट"],
  "🈯 Language": ["🈯 மொழி", "🈯 भाषा", "🈯 భాష", "🈯 भाषा"],
  "‹ Menu": ["‹ மெனு", "‹ मेनू", "‹ మెనూ", "‹ मेनु"],
  "‹ Back": ["‹ பின்", "‹ वापस", "‹ వెనుకకు", "‹ पछाडि"],
  "‹ Sections": ["‹ பிரிவுகள்", "‹ सेक्शन", "‹ విభాగాలు", "‹ खण्डहरू"],
  "✖ Cancel": ["✖ ரத்து", "✖ रद्द करें", "✖ రద్దు", "✖ रद्द"],
  "Pick a section": ["பிரிவைத் தேர்ந்தெடுக்கவும்", "सेक्शन चुनें", "విభాగాన్ని ఎంచుకోండి", "खण्ड छान्नुहोस्"],
  "Choose a product": ["பொருளைத் தேர்ந்தெடுக்கவும்", "प्रोडक्ट चुनें", "ప్రోడక్ట్‌ను ఎంచుకోండి", "उत्पादन छान्नुहोस्"],
  "Pick a plan": ["திட்டத்தைத் தேர்ந்தெடுக்கவும்", "प्लान चुनें", "ప్లాన్‌ను ఎంచుకోండి", "प्लान छान्नुहोस्"],
  "Confirm order": ["ஆர்டரை உறுதிசெய்", "ऑर्डर कन्फ़र्म करें", "ఆర్డర్‌ను నిర్ధారించండి", "अर्डर पक्का गर्नुहोस्"],
  "Order complete ✅": ["ஆர்டர் முடிந்தது ✅", "ऑर्डर पूरा ✅", "ఆర్డర్ పూర్తైంది ✅", "अर्डर पूरा ✅"],
  "My orders": ["என் ஆர்டர்கள்", "मेरे ऑर्डर", "నా ఆర్డర్లు", "मेरा अर्डर"],
  "Add balance": ["பணம் சேர்", "बैलेंस जोड़ें", "బ్యాలెన్స్ జోడించండి", "ब्यालेन्स थप्नुहोस्"],
  "Choose an amount": ["தொகையைத் தேர்ந்தெடுக்கவும்", "राशि चुनें", "మొత్తాన్ని ఎంచుకోండి", "रकम छान्नुहोस्"],
  "Not enough balance.": ["போதிய இருப்பு இல்லை.", "बैलेंस पर्याप्त नहीं है।", "బ్యాలెన్స్ సరిపోదు.", "ब्यालेन्स पुग्दैन।"],
  "✅ I have paid": ["✅ நான் பணம் செலுத்தினேன்", "✅ मैंने भुगतान कर दिया", "✅ నేను చెల్లించాను", "✅ मैले भुक्तानी गरें"],
  "Become a reseller": ["ரீசெல்லர் ஆகுங்கள்", "रिसेलर बनें", "రీసెల్లర్ అవ్వండి", "रिसेलर बन्नुहोस्"],
  "Choose your language": ["உங்கள் மொழியைத் தேர்ந்தெடுக்கவும்", "अपनी भाषा चुनें", "మీ భాషను ఎంచుకోండి", "आफ्नो भाषा छान्नुहोस्"],
  "YOUR PROFILE": ["உங்கள் சுயவிவரம்", "आपकी प्रोफ़ाइल", "మీ ప్రొఫైల్", "तपाईंको प्रोफाइल"],
  "Customer": ["வாடிக்கையாளர்", "ग्राहक", "కస్టమర్", "ग्राहक"],
  "Reseller": ["ரீசெல்லர்", "रिसेलर", "రీసెల్లర్", "रिसेलर"],
  "Wallet": ["வாலட்", "वॉलेट", "వాలెట్", "वालेट"],
  "Orders": ["ஆர்டர்கள்", "ऑर्डर", "ఆర్డర్లు", "अर्डर"],
  "Spent": ["செலவு", "खर्च", "ఖర్చు", "खर्च"],
  "Last order": ["கடைசி ஆர்டர்", "पिछला ऑर्डर", "చివరి ఆర్డర్", "पछिल्लो अर्डर"],
  "Member since": ["உறுப்பினர் ஆன நாள்", "सदस्य बने", "సభ్యులైన తేదీ", "सदस्य मिति"],
  "Telegram": ["டெலிகிராம்", "टेलीग्राम", "టెలిగ్రామ్", "टेलिग्राम"],
  "Nothing is on sale right now.": ["இப்போது விற்பனைக்கு எதுவும் இல்லை.", "अभी कुछ भी बिक्री पर नहीं है।", "ప్రస్తుతం అమ్మకానికి ఏమీ లేదు.", "अहिले बिक्रीमा केही छैन।"],
  "🛠 Bot under maintenance": ["🛠 பாட் பராமரிப்பில் உள்ளது", "🛠 बॉट मेंटेनेंस में है", "🛠 బాట్ మెయింటెనెన్స్‌లో ఉంది", "🛠 बट मर्मतमा छ"],
  "We are improving the store. Please wait a little and try again soon.": ["கடையை மேம்படுத்துகிறோம். சிறிது நேரம் காத்திருந்து மீண்டும் முயற்சிக்கவும்.", "हम स्टोर को बेहतर बना रहे हैं। कृपया थोड़ा इंतज़ार करें और फिर कोशिश करें।", "మేము స్టోర్‌ను మెరుగుపరుస్తున్నాము. దయచేసి కొంచెం వేచి ఉండి మళ్లీ ప్రయత్నించండి.", "हामी स्टोर सुधार गर्दैछौं। कृपया केही पर्खनुहोस् र फेरि प्रयास गर्नुहोस्।"],
  "Need help? Contact support:": ["உதவி தேவையா? ஆதரவைத் தொடர்பு கொள்ளவும்:", "मदद चाहिए? सपोर्ट से संपर्क करें:", "సహాయం కావాలా? సపోర్ట్‌ను సంప్రదించండి:", "सहयोग चाहिन्छ? सपोर्टलाई सम्पर्क गर्नुहोस्:"],
  "Under maintenance": ["பராமரிப்பில் உள்ளது", "मेंटेनेंस में है", "మెయింటెనెన్స్‌లో ఉంది", "मर्मतमा छ"],
};
export const LINE = "━━━━━━━━━━━━━━━━━━";
export const DEFAULT_TEXTS: Record<string, string> = {
  sections: `◈ Choose what you play on ◈\n${"━".repeat(18)}\n📱 Tap a section below to see every product 👇`,
  products: `◈ {section} ◈\n${"━".repeat(18)}\n⚡ Instant key delivery  ·  🔒 100% genuine\n👇 Tap a product to see plans and prices`,
  reseller: `💎 BECOME A RESELLER 💎\n${"━".repeat(18)}\n✅ Special reseller price on every product\n✅ Priority support for your requests\n✅ Instant delivery and bulk buying\n${"━".repeat(18)}\n💵 One-time fee  {price}\n💰 Your wallet  {balance}`,
  topup: `◈ ADD BALANCE ◈\n${"━".repeat(18)}\n💰 Your wallet  {balance}\n⚡ Pay with UPI. Balance is added in seconds.\n✅ Use your balance for instant purchases.\n${"━".repeat(18)}\nSelect an amount 👇`,
  profile: "YOUR PROFILE",
};
export const TEXT_KEYS = Object.keys(DEFAULT_TEXTS);
export const cleanTexts = (v: any): Record<string, string> => { const o: Record<string, string> = {}; for (const k of TEXT_KEYS) { const t = String(v?.[k] ?? "").replace(/[\u0000-\u0008\u000b-\u001f]/g, " ").trim().slice(0, 600); if (t && t !== DEFAULT_TEXTS[k]) o[k] = t; } return o; };
const textOf = (c: BotConfig, k: string) => c.texts[k] || DEFAULT_TEXTS[k];
const fill = (t: string, vars: Record<string, string>) => t.replace(/\{(\w+)\}/g, (_m, k) => vars[k] ?? "");
export const DEFAULT_WELCOME = "✦ ━━━ WELCOME ━━━ ✦\n\nPremium keys. Instant delivery. Zero hassle.\n\n❖ Genuine products, checked every day\n❖ Your key arrives in seconds\n❖ Easy wallet top-up\n❖ Friendly support, always\n\n━━━━━━━━━━━━━━━━━━\n👇 Tap a button below to begin";
const WELCOME_TR: Record<string, string> = {
  ta: "✦ ━━━ வரவேற்பு ━━━ ✦\n\nபிரீமியம் கீகள். உடனடி டெலிவரி. எந்த தொந்தரவும் இல்லை.\n\n❖ உண்மையான பொருட்கள், தினமும் சரிபார்ப்பு\n❖ சில நொடிகளில் உங்கள் கீ\n❖ எளிதான வாலட் டாப்-அப்\n❖ எப்போதும் நட்பான உதவி\n\n━━━━━━━━━━━━━━━━━━\n👇 தொடங்க கீழே உள்ள பொத்தானைத் தட்டவும்",
  hi: "✦ ━━━ स्वागत ━━━ ✦\n\nप्रीमियम की। तुरंत डिलीवरी। कोई झंझट नहीं।\n\n❖ असली प्रोडक्ट, रोज़ चेक किए जाते हैं\n❖ आपकी की कुछ ही सेकंड में\n❖ आसान वॉलेट टॉप-अप\n❖ हमेशा दोस्ताना सपोर्ट\n\n━━━━━━━━━━━━━━━━━━\n👇 शुरू करने के लिए नीचे बटन दबाएँ",
  te: "✦ ━━━ స్వాగతం ━━━ ✦\n\nప్రీమియం కీలు. తక్షణ డెలివరీ. ఎలాంటి ఇబ్బంది లేదు.\n\n❖ నిజమైన ప్రోడక్ట్స్, రోజూ తనిఖీ\n❖ సెకన్లలో మీ కీ\n❖ సులభమైన వాలెట్ టాప్-అప్\n❖ ఎప్పుడూ స్నేహపూర్వక సపోర్ట్\n\n━━━━━━━━━━━━━━━━━━\n👇 ప్రారంభించడానికి కింది బటన్ నొక్కండి",
  ne: "✦ ━━━ स्वागत ━━━ ✦\n\nप्रिमियम की। तुरुन्तै डेलिभरी। कुनै झन्झट छैन।\n\n❖ असली उत्पादन, हरेक दिन जाँच\n❖ केही सेकेन्डमा तपाईंको की\n❖ सजिलो वालेट टप-अप\n❖ सधैं मैत्रीपूर्ण सहयोग\n\n━━━━━━━━━━━━━━━━━━\n👇 सुरु गर्न तलको बटन थिच्नुहोस्",
};
const HEAD = ["🛠 Bot under maintenance", "We are improving the store. Please wait a little and try again soon.", "Need help? Contact support:", "Pick a section", "Choose a product", "Pick a plan", "Confirm order", "Order complete ✅", "My orders", "Add balance", "Choose an amount", "Become a reseller", "Choose your language", "Nothing is on sale right now.", "Under maintenance", "Not enough balance."];
const tx = (lang: Lang, en: string) => (lang === "en" ? en : PH[en]?.[LI[lang]] ?? en);
/** Translate known phrases inside a message (whole phrases only). */
function trText(lang: Lang, text: string) {
  if (lang === "en") return text;
  let out = text;
  for (const k of HEAD) if (out.includes(k)) out = out.split(k).join(PH[k][LI[lang]]);
  return out;
}
async function getLang(tenantId: string, chatId: number): Promise<Lang> {
  const r = await readSetting(tenantId, `shopbot_lang:${chatId}`);
  const l = String(r.data?.value?.l ?? "en");
  return (["ta", "hi", "te", "ne"].includes(l) ? l : "en") as Lang;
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
type Btn = { text: string; callback_data?: string; url?: string; icon_custom_emoji_id?: string; style?: "primary" | "success" | "danger" };
const sb = (text: string, data: string, style: "primary" | "success" | "danger"): Btn => ({ text, callback_data: data, style });
const cb = (text: string, data: string): Btn => ({ text, callback_data: data });

export type BotTier = "user" | "reseller" | "vip" | "pvt";
type Linked = { id: string; username: string; role: string; mobile: string; tg: string; tier?: BotTier; realRole?: string } | null;
type Ctx = { tenant: Tenant; cfg: BotConfig; chatId: number; msgId: number | null; user: Linked; site: string; lang: Lang; isOwner: boolean };
/** Main-menu button in the colour the store picked (empty = plain/transparent). */
const mb = (cfg: BotConfig, text: string, data: string): Btn => (cfg.buttonColor ? sb(text, data, cfg.buttonColor as "primary" | "success" | "danger") : cb(text, data));
/** Colour a main-menu button: the store's per-button choice wins; otherwise Store / Add balance / Reseller follow the global colour. */
const kb = (cfg: BotConfig, key: string, b: Btn): Btn => {
  const own = cfg.colors[key];
  const c = own ?? (["shop", "topup", "reseller"].includes(key) ? cfg.buttonColor : "");
  return ["primary", "success", "danger"].includes(c) ? { ...b, style: c as "primary" | "success" | "danger" } : b;
};
/** Name shown in the headers: the store's own "Bot store name", else the website brand. */
const sname = (ctx: Ctx) => ctx.cfg.storeName || ctx.tenant.brandName || "Store";

async function say(ctx: Ctx, textIn: string, rowsIn: Btn[][] = []) {
  const text = trText(ctx.lang, textIn);
  const rows = ctx.lang === "en" ? rowsIn : rowsIn.map((r) => r.map((b) => ({ ...b, text: tx(ctx.lang, b.text) })));
  const reply_markup = { inline_keyboard: rows };
  const plain = { inline_keyboard: rows.map((r) => r.map(({ icon_custom_emoji_id, style, ...b }) => b)) };
  const hasIcons = rows.some((r) => r.some((b) => b.icon_custom_emoji_id || b.style));
  // custom emoji icons need a Premium bot owner: if Telegram refuses them, show the same menu without icons
  const attempt = async (rm: unknown) => {
    if (ctx.msgId) {
      const r = await tgApi(ctx.cfg.token, "editMessageText", { chat_id: ctx.chatId, message_id: ctx.msgId, text, parse_mode: "HTML", disable_web_page_preview: true, reply_markup: rm });
      if (r.ok || /not modified/i.test(r.error ?? "")) return { ok: true as const };
      if (hasIcons && rm === reply_markup && /emoji|icon|button|style|entity/i.test(r.error ?? "")) return { ok: false as const, retry: true };
    }
    const r2 = await tgApi(ctx.cfg.token, "sendMessage", { chat_id: ctx.chatId, text, parse_mode: "HTML", disable_web_page_preview: true, reply_markup: rm });
    return r2.ok ? { ok: true as const } : { ok: false as const, retry: hasIcons && rm === reply_markup };
  };
  const first = await attempt(reply_markup);
  if (!first.ok && first.retry) await attempt(plain);
}

/* ---------------- account link + one-step memory ---------------- */
async function getLinked(tenantId: string, chatId: number): Promise<Linked> {
  const r = await readSetting(tenantId, `shopbot_chat:${chatId}`);
  const v = r.data?.value;
  if (!v?.username) return null;
  const u = await tdb(tenantId).from("users").select("id, username, role, mobile_number").eq("username", String(v.username)).maybeSingle();
  if (u.error || !u.data) return null;
  const d: any = u.data;
  return { id: String(d.id), username: String(d.username), role: normalizeRole(d.role), mobile: String(d.mobile_number ?? ""), tg: String(v.tg ?? "") };
}
const setLinked = (tenantId: string, chatId: number, username: string | null, tg = "") => writeSetting(tenantId, `shopbot_chat:${chatId}`, username ? { username, tg } : {});
type State = { step?: string; [k: string]: unknown };
async function getState(tenantId: string, chatId: number): Promise<State> {
  const r = await readSetting(tenantId, `shopbot_state:${chatId}`);
  return r.data?.value && typeof r.data.value === "object" ? r.data.value : {};
}
const setState = (tenantId: string, chatId: number, s: State) => writeSetting(tenantId, `shopbot_state:${chatId}`, s);

/* ---------------- catalogue ---------------- */
type ShopTier = { duration: string; price: number; web: number; reseller: number | null };
type ShopProduct = { name: string; category: string; status: string; tiers: ShopTier[]; emoji: string; hidden: boolean };
export type ProductPrefs = { hidden: string[]; emoji: Record<string, string>; hideMaint: boolean; prices: Record<string, number>; rprices: Record<string, number>; vprices: Record<string, number>; pprices: Record<string, number>; maint: string[]; maintOwn: boolean; useBot: boolean };
function cleanPriceMap(m: any): Record<string, number> {
  const out: Record<string, number> = {};
  if (m && typeof m === "object") for (const [k, x] of Object.entries(m)) { const n = Number(x); if (Number.isFinite(n) && n >= 1 && n <= 100000) out[String(k).slice(0, 300)] = Math.round(n * 100) / 100; }
  return out;
}
const prefsCache = new Map<string, { at: number; v: ProductPrefs }>();
export async function loadProductPrefs(tenantId: string): Promise<ProductPrefs> {
  const hit = prefsCache.get(tenantId);
  if (hit && Date.now() - hit.at < 15_000) return hit.v;
  const v = await loadProductPrefsFresh(tenantId);
  prefsCache.set(tenantId, { at: Date.now(), v });
  return v;
}
async function loadProductPrefsFresh(tenantId: string): Promise<ProductPrefs> {
  const r = await readSetting(tenantId, "shop_bot_products");
  const v: any = r.data?.value ?? {};
  const emoji: Record<string, string> = {};
  if (v.emoji && typeof v.emoji === "object") for (const [k, e] of Object.entries(v.emoji)) { const t = String(e ?? "").trim().slice(0, 40); if (t) emoji[String(k).slice(0, 200)] = t; }
  const prices = cleanPriceMap(v.prices);
  return { prices, rprices: cleanPriceMap(v.rprices), vprices: cleanPriceMap(v.vprices), pprices: cleanPriceMap(v.pprices), maintOwn: v.maintOwn === true, maint: Array.isArray(v.maint) ? v.maint.map((x: any) => String(x).slice(0, 200)).slice(0, 2000) : [], useBot: v.useBot !== false, hideMaint: v.hideMaint === true, hidden: Array.isArray(v.hidden) ? v.hidden.map((x: any) => String(x).slice(0, 200)).slice(0, 1000) : [], emoji };
}
export async function saveProductPrefs(tenantId: string, p: ProductPrefs) { prefsCache.delete(tenantId); shopCache.clear(); return writeSetting(tenantId, "shop_bot_products", p); }
const num = (v: unknown) => { const n = parseFloat(String(v ?? "").replace(/[^\d.]/g, "")); return Number.isFinite(n) ? n : 0; };

type ShopData = { cats: string[]; byCat: Record<string, ShopProduct[]> };
const shopCache = new Map<string, { at: number; v: ShopData }>();
async function loadShop(tenantId: string, includeHidden = false): Promise<ShopData> {
  const ck = `${tenantId}:${includeHidden ? 1 : 0}`;
  const hit = shopCache.get(ck);
  if (hit && Date.now() - hit.at < 15_000) return hit.v;
  const v = await loadShopFresh(tenantId, includeHidden);
  shopCache.set(ck, { at: Date.now(), v });
  return v;
}
async function loadShopFresh(tenantId: string, includeHidden = false): Promise<ShopData> {
  const prefs = await loadProductPrefs(tenantId);
  const botVis = await loadVisibility(tenantId);
  const hiddenSet = new Set([...prefs.hidden, ...Object.keys(botVis).filter((n) => botVis[n].bot === true)]);
  const [cat, ov] = await Promise.all([
    tdb(tenantId).from("products_catalog").select("name, data").order("id", { ascending: true }),
    tdb(tenantId).from("product_prices").select("product_name, duration, price_inr, reseller_price"),
  ]);
  const over = new Map<string, { p: number; r: number | null }>();
  const maint = new Set<string>(prefs.maint);
  for (const r of ((ov.data as any[]) ?? [])) {
    if (r.duration === "__status__") { if (!prefs.maintOwn && Number(r.price_inr) === 1) maint.add(String(r.product_name)); continue; }
    over.set(`${r.product_name}|${String(r.duration).trim()}`, { p: Number(r.price_inr), r: r.reseller_price != null && Number(r.reseller_price) > 0 ? Number(r.reseller_price) : null });
  }
  const list: ShopProduct[] = [];
  for (const row of ((cat.data as any[]) ?? [])) {
    const d = row?.data;
    if (!d || d.hidden === true || d.kind === "guild" || d.kind === "glory") continue;
    const tiers: ShopTier[] = (Array.isArray(d.prices) ? d.prices : []).filter((t: any) => String(t?.duration ?? "").trim() && String(t.duration) !== "__status__").map((t: any) => {
      const o = over.get(`${row.name}|${String(t.duration).trim()}`);
      const dur = String(t.duration).trim();
      const web = o && Number.isFinite(o.p) && o.p > 0 ? o.p : num(t.priceINR);
      return { duration: dur, web, price: prefs.useBot ? (prefs.prices[`${row.name}|${dur}`] ?? web) : web, reseller: o?.r ?? (t.resellerPrice ? num(t.resellerPrice) : null) };
    }).filter((t: ShopTier) => t.price > 0);
    if (!tiers.length) continue;
    if (!includeHidden && hiddenSet.has(String(row.name))) continue;
    if (!includeHidden && prefs.hideMaint && (maint.has(String(row.name)) || (!prefs.maintOwn && String(d.status || "").toUpperCase() === "MAINTENANCE"))) continue;
    list.push({ emoji: prefs.emoji[String(row.name)] ?? "", hidden: hiddenSet.has(String(row.name)), name: String(row.name), category: String(d.category || "others"), status: maint.has(String(row.name)) || (!prefs.maintOwn && String(d.status || "").toUpperCase() === "MAINTENANCE") ? "MAINTENANCE" : "ONLINE", tiers });
  }
  const cats = categoriesFor(list.map((p) => p.category)).filter((c) => list.some((p) => p.category === c));
  const byCat: Record<string, ShopProduct[]> = {};
  for (const c of cats) { const inCat = list.filter((p) => p.category === c); byCat[c] = [...inCat.filter((p) => p.status !== "MAINTENANCE"), ...inCat.filter((p) => p.status === "MAINTENANCE")]; }
  return { cats, byCat };
}

/* ---------------- screens ---------------- */
function welcomeText(ctx: Ctx) {
  const w = ctx.cfg.welcome.trim();
  if (!w || w === DEFAULT_WELCOME) return ctx.lang === "en" ? DEFAULT_WELCOME : WELCOME_TR[ctx.lang] ?? DEFAULT_WELCOME;
  return w;
}

async function home(ctx: Ctx) {
  const { cfg, user, tenant } = ctx;
  const head = `<b>${esc(sname(ctx).toUpperCase())}</b>\n${LINE}\n\n${esc(welcomeText(ctx))}\n`;
  const items: { k: string; g: string; b: Btn }[] = [];
  const add = (k: string, g: string, b: Btn) => items.push({ k, g, b: kb(cfg, k, b) });
  if (cfg.features.shop) add("shop", "r1", cb(lbl(cfg, "shop", "🛍 Store"), "s"));
  if (user) add("profile", "r1", cb(lbl(cfg, "profile", "👤 Profile"), "pf"));
  if (cfg.features.orders && user) add("orders", "orders", cb(lbl(cfg, "orders", "📦 My orders"), "o"));
  if (cfg.features.topup && user && (await topupReady(tenant))) add("topup", "r2", cb(lbl(cfg, "topup", "💳 Add balance"), "t"));
  if (cfg.features.reset && user && tenant.id === OWNER_TENANT_ID && sarifConfigured()) add("reset", "r2", cb("🔐 Reset key", "r"));
  if (cfg.features.reseller && user && user.role === "user") {
    const o = await getStoreOptions(tenant.id);
    if (o.upgradePrice >= 1) add("reseller", "rs", cb(lbl(cfg, "reseller", "⭐ Become reseller"), "rs"));
  }
  if (cfg.features.vip && cfg.vipPrice >= 1 && user && user.tier === "reseller" && !isVipUser(await loadVipRole(tenant.id), user.username)) add("vip", "rs", cb(lbl(cfg, "vip", "👑 Upgrade to VIP seller"), "vo"));
  if (cfg.howto && /^https?:\/\//i.test(cfg.howto)) add("howto", "r3", { text: lbl(cfg, "howto", "📘 How to use"), url: cfg.howto });
  if (cfg.support) add("support", "r3", { text: lbl(cfg, "support", "🆘 Support"), url: linkOf(cfg.support) });
  if (cfg.channel) add("channel", "ch", { text: lbl(cfg, "channel", "📢 Main channel"), url: linkOf(cfg.channel) });
  if (cfg.fileChannel) add("files", "fc", { text: lbl(cfg, "files", "📁 File channel"), url: linkOf(cfg.fileChannel) });
  if (cfg.website) add("signin", "r4", user ? cb(lbl(cfg, "signout", "🚪 Sign out"), "out") : cb(lbl(cfg, "signin", "🔑 Sign in"), "in"));
  if (cfg.website && ctx.site) add("website", "r4", { text: lbl(cfg, "website", "🌐 Website"), url: ctx.site });
  const rows: Btn[][] = [];
  if (!cfg.order.length && !cfg.layout) {
    // classic arrangement
    let last = "";
    for (const it of items) { if (it.g !== last || !rows.length) rows.push([]); rows[rows.length - 1].push(it.b); last = it.g; }
  } else {
    // the store's own order + buttons per row
    const pos = (k: string, i: number) => { const x = cfg.order.indexOf(k); return x === -1 ? 1000 + i : x; };
    const sorted = items.map((it, i) => ({ it, p: pos(it.k, i) })).sort((a, b) => a.p - b.p).map((x) => x.it);
    const cols = Number(cfg.layout) || 2;
    for (let i = 0; i < sorted.length; i += cols) rows.push(sorted.slice(i, i + cols).map((x) => x.b));
  }
  rows.push([cb("🈯 Language", "lg")]);
  if (ctx.isOwner) rows.push([cb("🛠 Admin control", "ad")]);
  await say(ctx, head, rows);
}

/** Profile card: account, tier, wallet, orders and total spent. */
async function profile(ctx: Ctx) {
  if (!ctx.user) return signInPrompt(ctx);
  const { tenant, user, cfg } = ctx;
  const [bal, hist, u] = await Promise.all([
    getBalance(tenant.id, user.username),
    tdb(tenant.id).from("purchase_history").select("price_paid, purchased_at").eq("username", user.username).order("purchased_at", { ascending: false }).limit(1000),
    tdb(tenant.id).from("users").select("created_at").eq("username", user.username).maybeSingle(),
  ]);
  const rows = ((hist.data as any[]) ?? []);
  const spent = rows.reduce((a, r) => a + (Number(r.price_paid) || 0), 0);
  const since = String((u.data as any)?.created_at ?? "").slice(0, 10);
  const last = rows[0]?.purchased_at ? String(rows[0].purchased_at).slice(0, 10) : "-";
  const reseller = isResellerRole(user.role);
  const L = (k: string) => tx(ctx.lang, k);
  const roleName = user.tier === "pvt" ? "💎 PVT VVIP Seller" : user.tier === "vip" ? "👑 VIP Seller" : reseller ? "⭐ Reseller" : "🙂 Customer";
  const line = "━━━━━━━━━━━━━━━━━━";
  const vmin = await vipMinFor(ctx);
  const text =
    `✦ <b>${esc(ctx.cfg.texts.profile || L("YOUR PROFILE"))}</b> ✦\n${line}\n` +
    `👤  <b>${esc(user.username)}</b>\n` +
    (user.tg ? `✈️  @${esc(user.tg)}\n` : "") +
    `🏷  ${L("Account type")}:  <b>${roleName}</b>\n` +
    (vmin > 0 ? `📥  ${L("Minimum deposit")}:  <b>${money(vmin)}</b>\n` : "") +
    `${line}\n` +
    `💰  ${L("Wallet")}:  <b>${money(bal ?? 0)}</b>\n` +
    `🧾  ${L("Orders")}:  <b>${rows.length}</b>\n` +
    `💸  ${L("Spent")}:  <b>${money(spent)}</b>\n` +
    `🕒  ${L("Last order")}:  <b>${esc(last)}</b>\n` +
    (since ? `📅  ${L("Member since")}:  <b>${esc(since)}</b>\n` : "") +
    `${line}` +
    (ctx.isOwner ? `\n🛠 <i>Owner check: bot mode <b>${cfg.autoRole || "OFF"}</b> · website role <b>${esc(user.realRole ?? user.role)}</b> · bot role <b>${user.tier ?? "-"}</b></i>` : "");
  const rws: Btn[][] = [];
  const a: Btn[] = [];
  if (cfg.features.topup && (await topupReady(tenant))) a.push(cb("💳 Add balance", "t"));
  if (cfg.features.orders) a.push(cb("📦 My orders", "o"));
  if (a.length) rws.push(a);
  if (cfg.features.reseller && !reseller && user.role === "user") rws.push([cb("⭐ Become reseller", "rs")]);
  if (cfg.features.vip && cfg.vipPrice >= 1 && user.tier === "reseller") rws.push([cb("👑 Upgrade to VIP", "vo")]);
  rws.push([cb("‹ Menu", "h")]);
  await say(ctx, text, rws);
}

async function languageMenu(ctx: Ctx) {
  const rows: Btn[][] = [];
  for (let i = 0; i < LANGS.length; i += 2) rows.push(LANGS.slice(i, i + 2).map(([c, n]) => cb(`${c === ctx.lang ? "✅ " : ""}${n}`, `lg:${c}`)));
  rows.push([cb("‹ Menu", "h")]);
  await say(ctx, "✦ ━━ <b>🈯 Choose your language</b> ━━ ✦", rows);
}

/** Admin view: every product grouped by section, with its bot emoji and hidden flag. */
export async function listBotProducts(tenantId: string) {
  const [shop, prefs, vipR] = await Promise.all([loadShop(tenantId, true), loadProductPrefs(tenantId), loadVipRole(tenantId)]);
  const at = (m: Record<string, number>, n: string, d: string) => m[`${n}|${d}`] ?? null;
  return shop.cats.map((c) => ({ category: c, label: categoryLabel(c), products: shop.byCat[c].map((p) => ({ name: p.name, status: p.status, emoji: p.emoji, hidden: p.hidden, botMaint: p.status === "MAINTENANCE", tiers: p.tiers.map((t) => ({ duration: t.duration, web: t.web, webR: t.reseller ?? null, webV: vipR.prices[`${p.name.trim()}::${t.duration.trim()}`] ?? null, bot: at(prefs.prices, p.name, t.duration), rbot: at(prefs.rprices, p.name, t.duration), vbot: at(prefs.vprices, p.name, t.duration), pbot: at(prefs.pprices, p.name, t.duration) })) })) }));
}

async function categories(ctx: Ctx) {
  const shop = await loadShop(ctx.tenant.id);
  if (!shop.cats.length) return say(ctx, "Nothing is on sale right now.", [[cb("‹ Back", "h")]]);
  const rows: Btn[][] = shop.cats.map((c, i) => [cb(`${categoryLabel(c)}  ·  ${shop.byCat[c].length}`, `c:${i}:0`)]);
  rows.push([cb("‹ Back", "h")]);
  await say(ctx, esc(textOf(ctx.cfg, "sections")), rows);
}

/** The WHOLE section on one screen (Telegram allows up to 100 buttons). */
async function productList(ctx: Ctx, ci: number, _page = 0) {
  const shop = await loadShop(ctx.tenant.id);
  const cat = shop.cats[ci];
  if (!cat) return categories(ctx);
  const items = shop.byCat[cat].slice(0, 90);
  const rows: Btn[][] = items.map((p, k) => {
    const custom = /^\d{8,25}$/.test(p.emoji);
    const pre = p.status === "MAINTENANCE" ? "🔴 " : !custom && p.emoji ? `${p.emoji} ` : "";
    const b: Btn = cb(`${pre}${p.name}`.slice(0, 60), `p:${ci}:${k}`);
    if (custom && p.status !== "MAINTENANCE") b.icon_custom_emoji_id = p.emoji;
    if (p.status === "MAINTENANCE") b.style = "danger";
    return [b];
  });
  rows.push([cb("‹ Sections", "s")]);
  await say(ctx, esc(fill(textOf(ctx.cfg, "products"), { section: categoryLabel(cat).toUpperCase() })), rows);
}

async function productPage(ctx: Ctx, ci: number, pi: number) {
  const shop = await loadShop(ctx.tenant.id);
  const cat = shop.cats[ci];
  const p = cat ? shop.byCat[cat][pi] : undefined;
  if (!p) return categories(ctx);
  const reseller = !!ctx.user && isResellerRole(ctx.user.role);
  if (p.status === "MAINTENANCE") return say(ctx, `✦ ━━ <b>${esc(p.name)}</b> ━━ ✦\n\n🔴 Under maintenance. Please check back soon.`, [[cb("‹ Back", `c:${ci}:0`)]]);
  const shown = p.tiers.slice(0, 12);
  const live = reseller && ctx.user ? await Promise.all(shown.map((t) => botQuote({ tenantId: ctx.tenant.id, username: ctx.user!.username, role: ctx.user!.role, tier: ctx.user!.tier, productName: p.name, duration: t.duration }))) : null;
  const rows: Btn[][] = shown.map((t, ti) => { const lq: any = live?.[ti]; const price = lq?.ok ? lq.price : reseller && t.reseller ? t.reseller : t.price; return [cb(`${t.duration}  ·  ${money(price)}`, `b:${ci}:${pi}:${ti}:${tag(p.name, t.duration)}`)]; });
  rows.push([cb("‹ Back", `c:${ci}:0`)]);
  await say(ctx, `✦ ━━ <b>${esc(p.name)}</b> ━━ ✦\nPick a plan`, rows);
}

/** Trusted quote, then this bot's own price for the buyer's bot group (customer / reseller / VIP / PVT VIP). Bot-only: the website is never touched. */
async function botQuote(p: { tenantId: string; username: string; role: string; tier?: BotTier; productName: string; duration: string }) {
  const q = await getTrustedQuote(p);
  if (!q.ok) return q;
  const [prefs, vipR] = await Promise.all([loadProductPrefs(p.tenantId), loadVipRole(p.tenantId)]);
  const realVip = isVipUser(vipR, p.username);
  const tier: BotTier = p.tier ?? (isResellerRole(p.role) ? (realVip ? "vip" : "reseller") : "user");
  const key = `${p.productName}|${p.duration}`;
  const webVip = vipR.prices[`${p.productName.trim()}::${p.duration.trim()}`];
  // a bot-only VIP / PVT (not a real VIP on the website) pays the website VIP price when no bot price is typed
  const vipFallback = realVip ? undefined : (webVip ?? (prefs.useBot ? prefs.rprices[key] : undefined));
  let own: number | undefined;
  if (tier === "user") own = prefs.useBot ? prefs.prices[key] : undefined;
  else if (tier === "reseller") own = prefs.useBot ? prefs.rprices[key] : undefined;
  else if (tier === "vip") own = (prefs.useBot ? prefs.vprices[key] : undefined) ?? vipFallback;
  else own = (prefs.useBot ? (prefs.pprices[key] ?? prefs.vprices[key]) : undefined) ?? vipFallback;
  return own ? { ...q, price: own } : q;
}

/** Is this product under maintenance IN THE BOT? Once the bot has its own maintenance list it ignores the website status. */
async function botUnderMaint(tenantId: string, productName: string, websiteStatus: string) {
  const prefs = await loadProductPrefs(tenantId);
  return prefs.maintOwn ? prefs.maint.includes(productName) : websiteStatus === "MAINTENANCE";
}

async function confirmBuy(ctx: Ctx, ci: number, pi: number, ti: number, h: string) {
  if (!ctx.user) return signInPrompt(ctx);
  const shop = await loadShop(ctx.tenant.id);
  const cat = shop.cats[ci];
  const p = cat ? shop.byCat[cat][pi] : undefined;
  const t = p?.tiers[ti];
  if (!p || !t || tag(p.name, t.duration) !== h) return say(ctx, "This list changed. Please open the store again.", [[cb("🛍 Store", "s")]]);
  const q = await botQuote({ tenantId: ctx.tenant.id, username: ctx.user.username, role: ctx.user.role, tier: ctx.user.tier, productName: p.name, duration: t.duration });
  if (!q.ok) return say(ctx, esc(q.error), [[cb("‹ Back", `p:${ci}:${pi}`)]]);
  if (await botUnderMaint(ctx.tenant.id, p.name, q.status)) return say(ctx, "🛠 This product is under maintenance.", [[cb("‹ Back", `p:${ci}:${pi}`)]]);
  const bal = (await getBalance(ctx.tenant.id, ctx.user.username)) ?? 0;
  const nonce = randomBytes(6).toString("hex");
  await setState(ctx.tenant.id, ctx.chatId, { step: "pay", nonce, name: p.name, duration: t.duration, price: q.price });
  const short = bal < q.price;
  const rows: Btn[][] = [];
  if (!short) rows.push([sb(`✅ Pay ${money(q.price)}`, `y:${nonce}`, "success")]);
  else if (ctx.site) rows.push([{ text: "💳 Add money", url: ctx.site }]);
  rows.push([cb("‹ Back", `p:${ci}:${pi}`)]);
  await say(ctx, `✦ ━━ <b>Confirm order</b> ━━ ✦\n\n📦 ${esc(p.name)}\n⏱ ${esc(t.duration)}\n💵 Price  <b>${money(q.price)}</b>\n💰 Wallet <b>${money(bal)}</b>${short ? "\n\n⚠️ Not enough balance." : ""}`, rows);
}

/** Same steps as the website wallet purchase: trusted price, atomic debit, deliver, refund once on failure, history, store alert. */
async function payNow(ctx: Ctx, nonce: string) {
  if (!ctx.user) return signInPrompt(ctx);
  const tenantId = ctx.tenant.id, { username, role, tier } = ctx.user;
  const st = await getState(tenantId, ctx.chatId);
  if (st.step !== "pay" || st.nonce !== nonce) return say(ctx, "This order was already handled or expired.", [[cb("🛍 Store", "s")]]);
  await setState(tenantId, ctx.chatId, {}); // one-time: a repeated tap or Telegram retry can never pay twice
  if (!canTransact(ctx.tenant)) return say(ctx, esc(SUSPENDED_MESSAGE), [[cb("‹ Menu", "h")]]);
  if (!rateLimit(`shopbot-buy:${tenantId}:${username}`, 10, 60_000)) return say(ctx, "Too many requests. Wait a minute.", [[cb("‹ Menu", "h")]]);
  const lockKey = `wallet-buy:${tenantId}:${username}`;
  if (!acquire(lockKey)) return say(ctx, "Another purchase is in progress.", [[cb("‹ Menu", "h")]]);
  try {
    const productName = String(st.name), duration = String(st.duration), shown = Number(st.price);
    const quote = await botQuote({ tenantId, username, role, tier, productName, duration });
    if (!quote.ok) return say(ctx, esc(quote.error), [[cb("‹ Menu", "h")]]);
    if (await botUnderMaint(tenantId, productName, quote.status)) return say(ctx, "🛠 This product is under maintenance.", [[cb("‹ Menu", "h")]]);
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
    try { await sendTelegramPurchase({ username, product: productName, duration, amount: quote.price, method: "Wallet · Telegram bot", reseller: isResellerRole(role), key, tenantId }); } catch {}
    await say(ctx, `✦ ━━ <b>Order complete ✅</b> ━━ ✦\n\n📦 ${esc(productName)}\n⏱ ${esc(duration)}\n\n🔑 <code>${esc(key)}</code>\n\n💰 Wallet left  <b>${money(debit.balance)}</b>`, [[cb("🛍 Store", "s"), cb("‹ Menu", "h")]]);
  } finally {
    release(lockKey);
  }
}

async function orders(ctx: Ctx) {
  if (!ctx.user) return signInPrompt(ctx);
  const r = await tdb(ctx.tenant.id).from("purchase_history").select("product_name, duration, key_code, price_paid, purchased_at").eq("username", ctx.user.username).order("purchased_at", { ascending: false }).limit(6);
  const rows = ((r.data as any[]) ?? []);
  if (!rows.length) return say(ctx, "✦ ━━ <b>My orders</b> ━━ ✦\n\nNo orders yet.", [[cb("‹ Menu", "h")]]);
  const body = rows.map((o) => `📦 <b>${esc(o.product_name)}</b> · ${esc(o.duration)}\n🔑 <code>${esc(o.key_code)}</code>\n🕒 ${esc(String(o.purchased_at ?? "").slice(0, 10))}`).join("\n\n");
  await say(ctx, `✦ ━━ <b>My orders</b> ━━ ✦  (last ${rows.length})\n\n${body}`.slice(0, 3900), [[cb("‹ Menu", "h")]]);
}

async function signInPrompt(ctx: Ctx) {
  await setState(ctx.tenant.id, ctx.chatId, { step: "login_user" });
  await say(ctx, "✦ ━━ <b>Sign in</b> ━━ ✦\n\nSend your store <b>username</b> (or mobile number).\n\nNo account? Create one on the website first.", [[...(ctx.site ? [{ text: "🌐 Website", url: ctx.site } as Btn] : []), cb("✖ Cancel", "h")]]);
}

async function resetList(ctx: Ctx) {
  if (!ctx.user || !ctx.cfg.features.reset || ctx.tenant.id !== OWNER_TENANT_ID || !sarifConfigured()) return home(ctx);
  const r = await sarifResetApis();
  if (!r.ok) return say(ctx, "Key reset is not available right now.", [[cb("‹ Menu", "h")]]);
  const pubItems = await loadResetItems(ctx.tenant.id);
  const apis = r.apis.filter((a) => !a.requires_password && a.actions.includes("reset") && pubItems.some((p) => p.id === a.id)).map((a) => ({ ...a, name: pubItems.find((p) => p.id === a.id)!.label }));
  if (!apis.length) return say(ctx, "Key reset is not available right now.", [[cb("‹ Menu", "h")]]);
  const rows: Btn[][] = [];
  for (let i = 0; i < apis.length; i += 2) rows.push(apis.slice(i, i + 2).map((a, k) => cb(a.name.slice(0, 28), `rk:${i + k}`)));
  rows.push([cb("‹ Menu", "h")]);
  await say(ctx, "✦ ━━ <b>Reset key</b> ━━ ✦\nChoose the product", rows);
}

/* ---------------- add balance (payment gateway inside the bot) ---------------- */
async function topupReady(tenant: Tenant): Promise<boolean> {
  try { return tenant.id === OWNER_TENANT_ID ? true : await tenantGatewayReady(tenant.id); } catch { return false; }
}

/** Minimum deposit for VIP sellers (0 = none). */
async function vipMinFor(ctx: Ctx): Promise<number> {
  const { cfg, user, tenant } = ctx;
  if (!user || !cfg.vipMinOn || cfg.vipMin < 1) return 0;
  return user.tier === "vip" || user.tier === "pvt" ? cfg.vipMin : 0;
}
async function topupMenu(ctx: Ctx) {
  if (!ctx.user) return signInPrompt(ctx);
  if (!(await topupReady(ctx.tenant))) return say(ctx, "Payments are not set up for this store yet.", [[cb("‹ Menu", "h")]]);
  const bal = (await getBalance(ctx.tenant.id, ctx.user.username)) ?? 0;
  const vmin = await vipMinFor(ctx);
  const amts = [50, 100, 200, 500, 1000, 2000].filter((a) => a >= vmin);
  if (vmin > 0 && !amts.includes(vmin)) amts.unshift(vmin);
  const rows: Btn[][] = [];
  for (let i = 0; i < amts.length; i += 3) rows.push(amts.slice(i, i + 3).map((a) => cb(money(a), `ta:${a}`)));
  rows.push([cb("✏️ Other amount", "tc")]);
  rows.push([cb("‹ Menu", "h")]);
  await say(ctx, esc(fill(textOf(ctx.cfg, "topup"), { balance: money(bal) })) + (vmin > 0 ? `\n\n👑 Minimum deposit for VIP sellers: <b>${money(vmin)}</b>` : ""), rows);
}

/** Same steps as the website: new order on the store's active gateway, saved as a pending deposit, QR sent to the chat. */
async function topupCreate(ctx: Ctx, amountIn: number) {
  if (!ctx.user) return signInPrompt(ctx);
  const tenantId = ctx.tenant.id, { username } = ctx.user;
  const amount = Math.round(amountIn * 100) / 100;
  if (!Number.isFinite(amount) || amount < 1 || amount > 50000) return say(ctx, "Amount must be between ₹1 and ₹50000.", [[cb("‹ Back", "t")]]);
  const vmin = await vipMinFor(ctx);
  if (vmin > 0 && amount < vmin) return say(ctx, `👑 The minimum deposit for VIP sellers is ${money(vmin)}.`, [[cb("‹ Back", "t")]]);
  if (!canTransact(ctx.tenant)) return say(ctx, esc(SUSPENDED_MESSAGE), [[cb("‹ Menu", "h")]]);
  if (!(await topupReady(ctx.tenant))) return say(ctx, "Payments are not set up for this store yet.", [[cb("‹ Menu", "h")]]);
  if (!rateLimit(`shopbot-topup:${tenantId}:${username}`, 8, 60_000)) return say(ctx, "Too many requests. Wait a minute.", [[cb("‹ Menu", "h")]]);
  const gatewayId = await getActiveGatewayId(tenantId);
  const cfg = await getGatewayConfig(gatewayId, false, tenantId);
  if (!cfg.apiKey) return say(ctx, "Payments are not available right now.", [[cb("‹ Menu", "h")]]);
  const created = await createGatewayOrder(cfg, amount, tenantId === OWNER_TENANT_ID ? undefined : ctx.tenant.brandName);
  if (!created.ok) return say(ctx, esc(created.error), [[cb("‹ Back", "t")]]);
  const o = created.order;
  if (!isAmountAcceptable(amount, o.amount)) return say(ctx, "Payment gateway returned an unexpected amount.", [[cb("‹ Back", "t")]]);
  const row = { username, amount: o.amountText, gateway_order_id: o.order_id, mobile_number: ctx.user.mobile || `tg${ctx.chatId}`, status: "pending" };
  let ins = await tdb(tenantId).from("deposit_history").insert([{ ...row, gateway: gatewayId }]);
  if (ins.error && (ins.error.code === "42703" || ins.error.code === "PGRST204") && gatewayId === "xyz") ins = await tdb(tenantId).from("deposit_history").insert([row]);
  if (ins.error) { console.error("BOT DEPOSIT INSERT ERROR:", ins.error.message); return say(ctx, "Could not save the payment order. Try again.", [[cb("‹ Back", "t")]]); }
  const needsUtr = gatewayNeedsUtr(gatewayId);
  await setState(tenantId, ctx.chatId, { step: "topup", order_id: o.order_id, needs_utr: needsUtr, amount: o.amountText });
  const caption = `✦ ━━ <b>Pay ${money(Number(o.amountText))}</b> ━━ ✦\n\n1️⃣ Scan the QR with any UPI app${o.upi_id ? `\n   or pay to <code>${esc(o.upi_id)}</code>` : ""}\n2️⃣ Pay the <b>exact</b> amount\n3️⃣ Tap <b>I have paid</b>${needsUtr ? " and send the UTR number" : ""}\n\n🧾 Ref <code>${esc(o.order_id)}</code>`;
  const markup = { inline_keyboard: [[cb("✅ I have paid", "tv")], [cb("✖ Cancel", "tx")]] };
  if (ctx.msgId) await tgApi(ctx.cfg.token, "deleteMessage", { chat_id: ctx.chatId, message_id: ctx.msgId });
  const photo = /^https?:\/\//i.test(String(o.qr_url ?? "")) ? await tgApi(ctx.cfg.token, "sendPhoto", { chat_id: ctx.chatId, photo: o.qr_url, caption, parse_mode: "HTML", reply_markup: markup }) : { ok: false };
  if (!photo.ok) await tgApi(ctx.cfg.token, "sendMessage", { chat_id: ctx.chatId, text: caption + (o.upi_link ? `\n\n<code>${esc(o.upi_link)}</code>` : ""), parse_mode: "HTML", reply_markup: markup });
}

/** Same checks as the website verify route (gateway confirms the exact order, amount must match, credit in one DB transaction). */
async function topupVerify(ctx: Ctx, utrIn = "") {
  if (!ctx.user) return signInPrompt(ctx);
  const tenantId = ctx.tenant.id, { username } = ctx.user;
  const st = await getState(tenantId, ctx.chatId);
  if (st.step !== "topup" && st.step !== "utr") return say(ctx, "No payment is waiting. Start a new one.", [[cb("💳 Add balance", "t"), cb("‹ Menu", "h")]]);
  const orderId = String(st.order_id ?? "");
  const needsUtr = st.needs_utr === true;
  const utr = utrIn.replace(/\D/g, "");
  if (needsUtr && (utr.length < 10 || utr.length > 30)) {
    await setState(tenantId, ctx.chatId, { ...st, step: "utr" });
    return say(ctx, "Send the <b>UTR</b> number from your payment (10 to 30 digits).", [[cb("✖ Cancel", "tx")]]);
  }
  if (!rateLimit(`shopbot-verify:${tenantId}:${username}`, 20, 60_000)) return say(ctx, "Too many attempts. Wait a minute.", [[cb("🔄 Check again", "tv")]]);
  const dep = await tdb(tenantId).from("deposit_history").select("*").eq("gateway_order_id", orderId).maybeSingle();
  const d: any = dep.data;
  if (dep.error || !d || d.username !== username) return say(ctx, "Payment order not found.", [[cb("‹ Menu", "h")]]);
  if (d.status === "success") { await setState(tenantId, ctx.chatId, {}); return say(ctx, "This payment was already added to your wallet.", [[cb("‹ Menu", "h")]]); }
  if (d.status !== "pending") return say(ctx, "This payment can no longer be checked. Start a new one.", [[cb("💳 Add balance", "t")]]);
  const gatewayId = resolveGatewayId(d.gateway);
  const cfg = await getGatewayConfig(gatewayId, false, tenantId);
  if (!cfg.apiKey) return say(ctx, "Payments are not available right now.", [[cb("‹ Menu", "h")]]);
  const v = await verifyGatewayPayment(cfg, { orderId, utr });
  const again = [[cb("🔄 Check again", "tv")], [cb("✖ Cancel", "tx")]];
  if (v.state === "pending") return say(ctx, "⏳ Payment not received yet. Wait a few seconds after paying, then check again.", again);
  if (v.state === "expired") { await setState(tenantId, ctx.chatId, {}); return say(ctx, "This payment expired. Please start a new one.", [[cb("💳 Add balance", "t")]]); }
  if (v.state === "failed") return say(ctx, esc(v.message || "Could not verify the payment."), needsUtr ? [[cb("🔄 Send UTR again", "tv")], [cb("✖ Cancel", "tx")]] : again);
  const expected = Number(d.amount), paid = Number(v.amount);
  if (!Number.isFinite(expected) || !Number.isFinite(paid) || expected <= 0 || Math.abs(expected - paid) > 0.01) return say(ctx, "The paid amount does not match the order. Contact support with your reference.", [[cb("‹ Menu", "h")]]);
  const verifiedUtr = needsUtr ? (String(v.utr || utr).replace(/\D/g, "") || utr) : normalizeBankReference(orderId, v.utr, { fallbackToOrder: true });
  const fin = await finalizeDeposit(tenantId, orderId, username, verifiedUtr, expected);
  if (fin.ok) {
    try {
      const now = new Date().toISOString();
      await tdb(tenantId).from("wallet_transactions").update({ created_at: now }).eq("username", username).eq("type", "deposit").is("created_at", null);
      await tdb(tenantId).from("deposit_history").update({ updated_at: now }).eq("gateway_order_id", orderId);
    } catch {}
    await setState(tenantId, ctx.chatId, {});
    return say(ctx, `✅ <b>${money(expected)}</b> added.\n\n💰 Wallet  <b>${money(fin.balance)}</b>`, [[cb("🛍 Store", "s"), cb("‹ Menu", "h")]]);
  }
  if (fin.status === "already_verified") return say(ctx, "This payment was already added to your wallet.", [[cb("‹ Menu", "h")]]);
  if (fin.status === "duplicate_utr") return say(ctx, "This UTR was already used for another payment.", [[cb("‹ Menu", "h")]]);
  return say(ctx, "Your payment was verified, but the credit could not be confirmed. Do <b>not</b> pay again. Tap check again, or contact support with your reference.", [[cb("🔄 Check again", "tv")]]);
}

/* ---------------- become reseller ---------------- */
async function resellerOffer(ctx: Ctx) {
  if (!ctx.user || !ctx.cfg.features.reseller || ctx.user.role !== "user") return home(ctx);
  const o = await getStoreOptions(ctx.tenant.id);
  if (!(o.upgradePrice >= 1)) return home(ctx);
  const bal = (await getBalance(ctx.tenant.id, ctx.user.username)) ?? 0;
  const short = bal < o.upgradePrice;
  const rows: Btn[][] = [];
  if (!short) rows.push([sb(`✅ Upgrade for ${money(o.upgradePrice)}`, "ru", "success")]);
  else if (ctx.cfg.features.topup) rows.push([cb("💳 Add balance", "t")]);
  rows.push([cb("‹ Menu", "h")]);
  await say(ctx, esc(fill(textOf(ctx.cfg, "reseller"), { price: money(o.upgradePrice), balance: money(bal) })) + (short ? "\n\n⚠️ Not enough balance." : ""), rows);
}
async function resellerDo(ctx: Ctx) {
  if (!ctx.user || !ctx.cfg.features.reseller) return home(ctx);
  if (!canTransact(ctx.tenant)) return say(ctx, esc(SUSPENDED_MESSAGE), [[cb("‹ Menu", "h")]]);
  const r = await upgradeToReseller(ctx.tenant.id, { id: ctx.user.id, username: ctx.user.username, role: ctx.user.role }, { ignoreSwitch: true });
  if (!r.ok) return say(ctx, esc(r.error), [[cb("‹ Menu", "h")]]);
  await say(ctx, `🎉 <b>You are a reseller now.</b>\n\nReseller prices are active.\n💰 Wallet  <b>${money(r.balance)}</b>`, [[cb("🛍 Store", "s"), cb("‹ Menu", "h")]]);
}

/** Resellers can pay the store's VIP price from their wallet and become VIP sellers. */
async function vipOffer(ctx: Ctx) {
  const { cfg, user, tenant } = ctx;
  if (!user || !cfg.features.vip || cfg.vipPrice < 1 || user.tier !== "reseller" || user.realRole !== "reseller") return home(ctx);
  const v = await loadVipRole(tenant.id);
  if (isVipUser(v, user.username)) return say(ctx, "👑 You are already a <b>VIP seller</b>.", [[cb("‹ Menu", "h")]]);
  const bal = (await getBalance(tenant.id, user.username)) ?? 0;
  const short = bal < cfg.vipPrice;
  const rows: Btn[][] = [];
  if (!short) rows.push([sb(`✅ Upgrade for ${money(cfg.vipPrice)}`, "vu", "success")]);
  else if (cfg.features.topup) rows.push([cb("💳 Add balance", "t")]);
  rows.push([cb("‹ Menu", "h")]);
  await say(ctx, `✦ ━━ <b>👑 VIP seller</b> ━━ ✦\n\nGet the special VIP prices on your products.\n\n💵 Price  <b>${money(cfg.vipPrice)}</b>\n💰 Wallet <b>${money(bal)}</b>${short ? "\n\n⚠️ Not enough balance." : ""}`, rows);
}
async function vipDo(ctx: Ctx) {
  const { cfg, user, tenant } = ctx;
  if (!user || !cfg.features.vip || cfg.vipPrice < 1 || user.tier !== "reseller" || user.realRole !== "reseller") return home(ctx);
  if (!canTransact(tenant)) return say(ctx, esc(SUSPENDED_MESSAGE), [[cb("‹ Menu", "h")]]);
  const lock = `vipup:${tenant.id}:${user.username}`;
  if (!acquire(lock)) return say(ctx, "Please wait, your upgrade is processing.", [[cb("‹ Menu", "h")]]);
  try {
    const v = await loadVipRole(tenant.id);
    if (isVipUser(v, user.username)) return say(ctx, "👑 You are already a <b>VIP seller</b>.", [[cb("‹ Menu", "h")]]);
    const price = cfg.vipPrice;
    const debit = await debitWallet(tenant.id, user.username, price);
    if (!debit.ok) return say(ctx, debit.reason === "insufficient" ? "Not enough wallet balance." : "Payment could not be processed.", [[cb("‹ Menu", "h")]]);
    await logWalletTransaction({ tenantId: tenant.id, username: user.username, type: "debit", amount: price, balance_after: debit.balance, description: "Upgrade to VIP seller [bot]" });
    const next = { ...v, users: Array.from(new Set([...v.users, user.username])) };
    const saved = await saveVipRole(tenant.id, next);
    if (saved.error) {
      const back = await creditWallet(tenant.id, user.username, price);
      if (back.ok) await logWalletTransaction({ tenantId: tenant.id, username: user.username, type: "refund", amount: price, balance_after: back.balance, description: "Refund: VIP upgrade failed [bot]" });
      return say(ctx, "The upgrade could not be completed. Your money was returned.", [[cb("‹ Menu", "h")]]);
    }
    await say(ctx, `🎉 <b>You are a VIP seller now.</b>\n\nVIP prices are active.\n💰 Wallet  <b>${money(debit.balance)}</b>`, [[cb("🛍 Store", "s"), cb("‹ Menu", "h")]]);
  } finally { release(lock); }
}

/**
 * Bot-only roles. The website account is NEVER changed.
 * tier = this customer's own bot role (set in the bot users list) or, when none is set, the bot's "everyone is ..." mode,
 * but never lower than what the account really is on the website.
 */
const LVL: Record<BotTier, number> = { user: 0, reseller: 1, vip: 2, pvt: 3 };
const TIERS: BotTier[] = ["user", "reseller", "vip", "pvt"];
export const botRoleKey = (username: string) => `shopbot_role:${username}`;
async function applyBotTier(tenantId: string, cfg: BotConfig, user: NonNullable<Linked>): Promise<NonNullable<Linked>> {
  if (user.role !== "user" && user.role !== "reseller") return { ...user, tier: user.role === "user" ? "user" : "reseller" };
  let base: BotTier = "user";
  const [vr, ownRow] = await Promise.all([user.role === "reseller" ? loadVipRole(tenantId) : Promise.resolve(null), readSetting(tenantId, botRoleKey(user.username))]);
  if (vr) base = isVipUser(vr, user.username) ? "vip" : "reseller";
  // highest of: the real role, this person's own bot role, and the "everyone is ..." mode (nothing ever lowers a real role)
  let tier: BotTier = base;
  const own = String(ownRow.data?.value?.role ?? "");
  if (TIERS.includes(own as BotTier) && LVL[own as BotTier] > LVL[tier]) tier = own as BotTier;
  if (cfg.autoRole && LVL[cfg.autoRole] > LVL[tier]) tier = cfg.autoRole;
  return { ...user, role: tier === "user" ? "user" : "reseller", tier, realRole: user.role };
}

/** Bot-only stores (website OFF): the customer's Telegram account becomes a store account automatically. */
async function ensureBotAccount(tenantId: string, chatId: number, tg: string): Promise<Linked> {
  const db = tdb(tenantId);
  const fallback = `tg${chatId}`;
  let username = fallback;
  if (/^[A-Za-z0-9_.-]{3,32}$/.test(tg) && tg.toLowerCase() !== fallback) {
    const taken = await db.from("users").select("username, mobile_number").eq("username", tg).maybeSingle();
    if (!taken.data || String((taken.data as any).mobile_number ?? "") === fallback) username = tg; // their Telegram name is free (or already theirs)
  }
  const ex = await db.from("users").select("id, username, role, mobile_number").eq("username", username).maybeSingle();
  let d: any = ex.data;
  if (!d) {
    const ins = await db.from("users").insert([{ username, password: hashPassword(randomBytes(24).toString("hex")), email: "", mobile_number: fallback, role: "user" }]);
    if (ins.error) { console.error("BOT ACCOUNT CREATE ERROR:", ins.error.message); return null; }
    const again = await db.from("users").select("id, username, role, mobile_number").eq("username", username).maybeSingle();
    d = again.data;
  }
  if (!d) return null;
  await setLinked(tenantId, chatId, username, tg);
  return { id: String(d.id), username, role: normalizeRole(d.role), mobile: String(d.mobile_number ?? ""), tg };
}

/* ---------------- maintenance, phone, announcements ---------------- */
async function maintenanceScreen(ctx: Ctx) {
  const sup = ctx.cfg.support || (ctx.tenant.telegramUsername ? `@${ctx.tenant.telegramUsername.replace(/^@/, "")}` : "");
  const name = sup && !/^https?:\/\//i.test(sup) ? `\n<b>${esc(sup.startsWith("@") ? sup : "@" + sup)}</b>` : "";
  const rows: Btn[][] = [];
  if (sup) rows.push([{ text: "🆘 Support", url: linkOf(sup) }]);
  await say({ ...ctx, msgId: null }, `✦ ━━ <b>🛠 Bot under maintenance</b> ━━ ✦\n\nWe are improving the store. Please wait a little and try again soon.\n${sup ? `\nNeed help? Contact support:${name}` : ""}`, rows);
}

const PHONE_KEY = (chat: number) => `shopbot_phone:${chat}`;
async function askPhone(ctx: Ctx) {
  await tgApi(ctx.cfg.token, "sendMessage", {
    chat_id: ctx.chatId, parse_mode: "HTML",
    text: `✦ ━━ <b>${esc(sname(ctx))}</b> ━━ ✦\n\n📱 To verify your account, please share your mobile number.\n\nTap <b>Share my number</b> below. It stays private with the store and is used only for support.`,
    reply_markup: { keyboard: [[{ text: "📱 Share my number", request_contact: true }]], resize_keyboard: true, one_time_keyboard: false },
  });
}

/* ---------------- bot owner (admin control inside Telegram) ---------------- */
const ownersCache = new Map<string, { at: number; v: number[] }>();
export async function loadOwners(tenantId: string): Promise<number[]> {
  const hit = ownersCache.get(tenantId);
  if (hit && Date.now() - hit.at < 20_000) return hit.v;
  const r = await readSetting(tenantId, "shopbot_owners");
  const v = Array.isArray(r.data?.value?.chats) ? r.data.value.chats.map(Number).filter(Number.isFinite).slice(0, 5) : [];
  ownersCache.set(tenantId, { at: Date.now(), v });
  return v;
}
export const saveOwners = (tenantId: string, chats: number[]) => (ownersCache.delete(tenantId), writeSetting(tenantId, "shopbot_owners", { chats: chats.slice(0, 5) }));
/** One-time 6-digit code made on the website; the admin sends "/admin CODE" to the bot from their own Telegram. */
export async function makeOwnerCode(tenantId: string): Promise<string> {
  const code = String(100000 + (randomBytes(4).readUInt32BE() % 900000));
  await writeSetting(tenantId, "shopbot_ownercode", { code, exp: Date.now() + 10 * 60_000 });
  return code;
}
async function claimOwner(ctx: Ctx, given: string): Promise<boolean> {
  if (!rateLimit(`shopbot-owner:${ctx.tenant.id}:${ctx.chatId}`, 5, 10 * 60_000)) return false;
  const r = await readSetting(ctx.tenant.id, "shopbot_ownercode");
  const v = r.data?.value;
  if (!v?.code || Date.now() > Number(v.exp) || !/^\d{6}$/.test(given) || v.code !== given) return false;
  await writeSetting(ctx.tenant.id, "shopbot_ownercode", {}); // single use
  const cur = await loadOwners(ctx.tenant.id);
  if (!cur.includes(ctx.chatId)) await saveOwners(ctx.tenant.id, [...cur, ctx.chatId]);
  return true;
}

async function audience(tenantId: string, exceptChat: number): Promise<number[]> {
  const { listSettingsByPrefix } = await import("@/lib/tenant-db");
  const ids = new Set<number>();
  for (const [c] of await listSettingsByPrefix(tenantId, "shopbot_seen:", 1500)) { const n = Number(c); if (Number.isFinite(n)) ids.add(n); }
  for (const [c, v] of await listSettingsByPrefix(tenantId, "shopbot_chat:", 1500)) { const n = Number(c); if (Number.isFinite(n) && v?.username) ids.add(n); }
  ids.delete(exceptChat);
  return [...ids];
}

async function adminPanel(ctx: Ctx) {
  if (!ctx.isOwner) return home(ctx);
  const n = (await audience(ctx.tenant.id, ctx.chatId)).length;
  await say(ctx, `✦ ━━ <b>ADMIN CONTROL</b> ━━ ✦\nOnly you can see this.\n\n🛠 Maintenance  <b>${ctx.cfg.maintenance ? "ON" : "OFF"}</b>\n👥 Bot users  <b>${n}</b>\n\nThe maintenance switch is the same one as on your website.`, [
    [cb(ctx.cfg.maintenance ? "✅ Turn maintenance OFF" : "🛠 Turn maintenance ON", "am")],
    [cb("📣 Send announcement", "an")],
    [cb("‹ Menu", "h")],
  ]);
}

/** Copies the owner's message (text, photo, video, file, forwarded post...) to every bot user. */
async function sendAnnouncement(ctx: Ctx, mid: number): Promise<{ sent: number; failed: number }> {
  const list = await audience(ctx.tenant.id, ctx.chatId);
  let sent = 0, failed = 0;
  const started = Date.now();
  for (let i = 0; i < list.length; i += 20) {
    if (Date.now() - started > 45_000) { failed += list.length - i; break; } // stay inside the 60 second limit
    const res = await Promise.all(list.slice(i, i + 20).map((c) => tgApi(ctx.cfg.token, "copyMessage", { chat_id: c, from_chat_id: ctx.chatId, message_id: mid }).then((r) => r.ok).catch(() => false)));
    for (const ok of res) ok ? sent++ : failed++;
    await new Promise((r) => setTimeout(r, 700));
  }
  return { sent, failed };
}

/* ---------------- entry point ---------------- */
export async function handleBotUpdate(tenant: Tenant, cfg: BotConfig, update: any) {
  const m = update?.message, q = update?.callback_query;
  const chat = m?.chat ?? q?.message?.chat;
  if (!chat || chat.type !== "private") return;
  const chatId = Number(chat.id);
  if (!Number.isFinite(chatId)) return;
  const tgName = String((m?.from ?? q?.from)?.username ?? "").slice(0, 40);
  const [lang, user0] = await Promise.all([getLang(tenant.id, chatId), getLinked(tenant.id, chatId)]);
  let user = user0;
  if (!user && !cfg.website) user = await ensureBotAccount(tenant.id, chatId, tgName);
  else if (user && tgName && user.tg !== tgName) { user = { ...user, tg: tgName }; await setLinked(tenant.id, chatId, user.username, tgName); }
  const [tiered, site, owners] = await Promise.all([user ? applyBotTier(tenant.id, cfg, user) : Promise.resolve(user), storeSiteUrl(tenant.id), loadOwners(tenant.id)]);
  user = tiered;
  const isOwner = owners.includes(chatId);
  const ctx: Ctx = { tenant, cfg, chatId, msgId: q?.message?.message_id ?? null, user, site, lang, isOwner };

  // "/admin 123456" links this Telegram account as the bot owner (code made on the website)
  const adminCmd = /^\/admin(?:@\w+)?(?:\s+(\d{6}))?\s*$/i.exec(String(m?.text ?? ""));
  if (adminCmd) {
    if (isOwner) return adminPanel(ctx);
    if (adminCmd[1] && (await claimOwner(ctx, adminCmd[1]))) {
      await tgApi(cfg.token, "sendMessage", { chat_id: chatId, text: "✅ You are now the owner of this bot. You will see 🛠 Admin control in the menu." });
      return home({ ...ctx, isOwner: true, msgId: null });
    }
    return void (await tgApi(cfg.token, "sendMessage", { chat_id: chatId, text: "That code is wrong or expired. Make a new one on your website." }));
  }

  // owner is sending the announcement message (any type: text, photo, video, file, forwarded post)
  if (m && isOwner) {
    const st0 = await getState(tenant.id, chatId);
    if (st0.step === "ann" && !String(m.text ?? "").startsWith("/")) {
      await setState(tenant.id, chatId, { step: "annok", mid: m.message_id });
      const n = (await audience(tenant.id, chatId)).length;
      await tgApi(cfg.token, "sendMessage", { chat_id: chatId, text: `👆 This is what ${n} user(s) will receive. Send it?`, reply_to_message_id: m.message_id, reply_markup: { inline_keyboard: [[cb("✅ Send to all", "ay")], [cb("✖ Cancel", "h")]] } });
      return;
    }
  }

  if (cfg.maintenance && !isOwner) {
    if (q) await tgApi(cfg.token, "answerCallbackQuery", { callback_query_id: q.id });
    return maintenanceScreen(ctx);
  }

  // phone number shared with the "Share my number" button (must be the sender's OWN number)
  if (m?.contact) {
    const own = Number(m.contact.user_id) === Number(m.from?.id);
    const digits = String(m.contact.phone_number ?? "").replace(/[^\d+]/g, "").slice(0, 20);
    if (!own || digits.replace(/\D/g, "").length < 8) return void (await tgApi(cfg.token, "sendMessage", { chat_id: chatId, text: "Please share your own number with the button." }));
    await writeSetting(tenant.id, PHONE_KEY(chatId), { n: digits });
    if (user && /^tg\d+$/.test(user.mobile)) { try { await tdb(tenant.id).from("users").update({ mobile_number: digits }).eq("username", user.username); } catch {} }
    await tgApi(cfg.token, "sendMessage", { chat_id: chatId, text: "✅ Thank you!", reply_markup: { remove_keyboard: true } });
    return home({ ...ctx, msgId: null });
  }
  if (m && /^\/(start|menu)\b/i.test(String(m.text ?? ""))) await writeSetting(tenant.id, `shopbot_seen:${chatId}`, { at: new Date().toISOString().slice(0, 10) });
  if (cfg.askPhone && !isOwner) {
    const ph = await readSetting(tenant.id, PHONE_KEY(chatId));
    if (!ph.data?.value?.n) { if (q) await tgApi(cfg.token, "answerCallbackQuery", { callback_query_id: q.id }); return askPhone({ ...ctx, msgId: null }); }
  }

  if (q) {
    await tgApi(cfg.token, "answerCallbackQuery", { callback_query_id: q.id });
    const d = String(q.data ?? "").slice(0, 64);
    const p = d.split(":");
    const n = (i: number) => Math.max(0, Math.min(10_000, parseInt(p[i] ?? "0", 10) || 0));
    switch (p[0]) {
      case "h": await setState(tenant.id, chatId, {}); return home(ctx);
      case "ad": return adminPanel(ctx);
      case "am": {
        if (!isOwner) return home(ctx);
        const next = { ...cfg, maintenance: !cfg.maintenance };
        await saveBotConfig(tenant.id, next);
        return adminPanel({ ...ctx, cfg: next });
      }
      case "an": {
        if (!isOwner) return home(ctx);
        await setState(tenant.id, chatId, { step: "ann" });
        return say(ctx, "✦ ━━ <b>ANNOUNCEMENT</b> ━━ ✦\nSend me the message now. It can be text, a photo, a video, a file, or a message you forward to me.\n\nI will show you a preview before anything is sent.", [[cb("✖ Cancel", "h")]]);
      }
      case "ay": {
        if (!isOwner) return home(ctx);
        const st1 = await getState(tenant.id, chatId);
        if (st1.step !== "annok" || !st1.mid) return adminPanel(ctx);
        await setState(tenant.id, chatId, {});
        await say(ctx, "📣 Sending… please wait.", []);
        const r = await sendAnnouncement(ctx, Number(st1.mid));
        return say({ ...ctx, msgId: null }, `✅ Announcement sent to <b>${r.sent}</b> user(s).${r.failed ? `\n⚠️ ${r.failed} could not receive it (they may have blocked the bot).` : ""}`, [[cb("🛠 Admin control", "ad"), cb("‹ Menu", "h")]]);
      }
      case "in": return cfg.website ? signInPrompt(ctx) : home(ctx);
      case "out": if (!cfg.website) return home(ctx); await setLinked(tenant.id, chatId, null); await setState(tenant.id, chatId, {}); return home({ ...ctx, user: null });
      case "s": return cfg.features.shop ? categories(ctx) : home(ctx);
      case "c": return cfg.features.shop ? productList(ctx, n(1), n(2)) : home(ctx);
      case "p": return cfg.features.shop ? productPage(ctx, n(1), n(2)) : home(ctx);
      case "b": return cfg.features.shop ? confirmBuy(ctx, n(1), n(2), n(3), String(p[4] ?? "")) : home(ctx);
      case "y": return cfg.features.shop ? payNow(ctx, String(p[1] ?? "")) : home(ctx);
      case "o": return cfg.features.orders ? orders(ctx) : home(ctx);
      case "r": return resetList(ctx);
      case "t": return cfg.features.topup ? topupMenu(ctx) : home(ctx);
      case "ta": return cfg.features.topup ? topupCreate(ctx, Number(p[1])) : home(ctx);
      case "tc": if (!cfg.features.topup || !user) return home(ctx); await setState(tenant.id, chatId, { step: "amt" }); return say(ctx, "Send the amount in rupees (₹1 to ₹50000).", [[cb("✖ Cancel", "h")]]);
      case "tv": return cfg.features.topup ? topupVerify(ctx) : home(ctx);
      case "tx": await setState(tenant.id, chatId, {}); return home(ctx);
      case "pf": return profile(ctx);
      case "lg": {
        if (["ta", "hi", "te", "ne", "en"].includes(String(p[1]))) { await writeSetting(tenant.id, `shopbot_lang:${chatId}`, { l: p[1] }); return home({ ...ctx, lang: p[1] as Lang }); }
        return languageMenu(ctx);
      }
      case "rs": return resellerOffer(ctx);
      case "ru": return resellerDo(ctx);
      case "vo": return vipOffer(ctx);
      case "vu": return vipDo(ctx);
      case "rk": {
        if (!user || !cfg.features.reset || tenant.id !== OWNER_TENANT_ID) return home(ctx);
        const r = await sarifResetApis();
        const pubItems = await loadResetItems(tenant.id);
        const apis = r.ok ? r.apis.filter((a) => !a.requires_password && a.actions.includes("reset") && pubItems.some((p) => p.id === a.id)).map((a) => ({ ...a, name: pubItems.find((p) => p.id === a.id)!.label })) : [];
        const a = apis[n(1)];
        if (!a) return resetList(ctx);
        await setState(tenant.id, chatId, { step: "reset_key", api_id: a.id, name: a.name });
        return say(ctx, `✦ ━━ <b>Reset key</b> ━━ ✦\n${esc(a.name)}\n\nSend the key to reset.`, [[cb("✖ Cancel", "h")]]);
      }
      default: return home(ctx);
    }
  }

  const text = String(m?.text ?? "").trim();
  if (!text) return;
  const del = () => tgApi(cfg.token, "deleteMessage", { chat_id: chatId, message_id: m.message_id });
  if (/^\/(start|menu)\b/i.test(text)) { await setState(tenant.id, chatId, {}); return home(ctx); }

  const st = await getState(tenant.id, chatId);
  if (st.step === "amt" && user && cfg.features.topup) {
    await setState(tenant.id, chatId, {});
    const a = Number(text.replace(/[^\d.]/g, ""));
    return topupCreate({ ...ctx, msgId: null }, a);
  }
  if (st.step === "utr" && user && cfg.features.topup) {
    return topupVerify({ ...ctx, msgId: null }, text);
  }
  if (st.step === "login_user" && cfg.website) {
    await del();
    if (text.length > 100) return say(ctx, "That looks wrong. Send your username again.", []);
    await setState(tenant.id, chatId, { step: "login_pass", username: text });
    return say(ctx, "✦ ━━ <b>Sign in</b> ━━ ✦\n\nNow send your <b>password</b>. I will delete the message right away.", [[cb("✖ Cancel", "h")]]);
  }
  if (st.step === "login_pass" && cfg.website) {
    await del();
    await setState(tenant.id, chatId, {});
    const ident = String(st.username ?? "");
    if (!rateLimit(`shopbot-login:${tenant.id}:${chatId}`, 6, 10 * 60_000) || !rateLimit(`shopbot-login-id:${tenant.id}:${ident.toLowerCase()}`, 10, 10 * 60_000)) return say(ctx, "Too many attempts. Try again later.", [[cb("‹ Menu", "h")]]);
    const db = tdb(tenant.id);
    const [a, b] = await Promise.all([db.from("users").select("id, username, role, mobile_number, password").eq("username", ident).limit(5), db.from("users").select("id, username, role, mobile_number, password").eq("mobile_number", ident).limit(5)]);
    const found = [...((a.data as any[]) ?? []), ...((b.data as any[]) ?? [])].find((u) => text.length <= 200 && verifyPassword(text, String(u.password ?? "")));
    if (!found) return say(ctx, "❌ Wrong username or password.", [[cb("🔑 Try again", "in"), cb("‹ Menu", "h")]]);
    await setLinked(tenant.id, chatId, String(found.username), tgName);
    return home({ ...ctx, user: { id: String(found.id), username: String(found.username), role: normalizeRole(found.role), mobile: String(found.mobile_number ?? ""), tg: tgName }, msgId: null });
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
    if (!(await loadResetItems(tenant.id)).some((p) => p.id === String(st.api_id))) return say(ctx, "Reset is not available for this product.", [[cb("‹ Menu", "h")]]);
    const r = await sarifReset({ api_id: String(st.api_id), key: text });
    return say(ctx, r.ok ? `✅ ${esc(publicMsg(r.message))}` : `❌ ${esc(publicMsg(r.error))}`, [[cb("‹ Menu", "h")]]);
  }
  return home({ ...ctx, msgId: null });
}
