import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { rateLimit, requireTenantAdmin } from "@/lib/auth";
import { OWNER_TENANT_ID } from "@/lib/tenant";
import { loadBotConfig, saveBotConfig, tgApi } from "@/lib/shop-bot";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
const fail = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status, headers: NO_STORE });
const TOKEN_RE = /^\d{5,15}:[A-Za-z0-9_-]{30,60}$/;

function view(c: Awaited<ReturnType<typeof loadBotConfig>>, isOwner: boolean) {
  return { success: true, isOwner, connected: !!c.token && c.enabled, botUsername: c.botUsername, welcome: c.welcome, support: c.support, features: c.features };
}

/** Store admin: connect / control THIS store's Telegram shop bot. The token never leaves the server. */
export async function GET(request: NextRequest) {
  const auth = await requireTenantAdmin(request);
  if (!auth.ok) return auth.response;
  return NextResponse.json(view(await loadBotConfig(auth.tenant.id), auth.tenant.id === OWNER_TENANT_ID), { headers: NO_STORE });
}

export async function POST(request: NextRequest) {
  const auth = await requireTenantAdmin(request);
  if (!auth.ok) return auth.response;
  if (!rateLimit(`shop-bot-admin:${auth.user.username}`, 20, 60_000)) return fail("Too many requests.", 429);
  const tenantId = auth.tenant.id, isOwner = tenantId === OWNER_TENANT_ID;
  const b = await request.json().catch(() => ({}));
  const action = String(b?.action ?? "");
  const cfg = await loadBotConfig(tenantId);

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
    return NextResponse.json(view(next, isOwner), { headers: NO_STORE });
  }

  if (action === "disconnect") {
    if (cfg.token) await tgApi(cfg.token, "deleteWebhook", {});
    const next = { ...cfg, token: "", secret: "", enabled: false, botUsername: "" };
    await saveBotConfig(tenantId, next);
    return NextResponse.json(view(next, isOwner), { headers: NO_STORE });
  }

  if (action === "save") {
    const f = b?.features && typeof b.features === "object" ? b.features : {};
    const next = {
      ...cfg,
      welcome: String(b?.welcome ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, 300),
      support: String(b?.support ?? "").trim().slice(0, 150),
      features: {
        shop: f.shop !== false,
        orders: f.orders !== false,
        topup: f.topup !== false,
        // key reset uses the platform owner's Sarif account: owner store only
        reset: isOwner ? f.reset === true : false,
      },
    };
    if (next.support && !/^(https?:\/\/\S+|@?[A-Za-z][A-Za-z0-9_]{3,31})$/.test(next.support)) return fail("Support must be a link or a @username.");
    const w = await saveBotConfig(tenantId, next);
    if (w.error) return fail("Could not save. Try again.", 500);
    return NextResponse.json(view(next, isOwner), { headers: NO_STORE });
  }

  return fail("Unknown action.");
}
