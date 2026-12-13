/**
 * Sarif team seller (https://licencedashboard.store/api/v1) - OWNER STORE ONLY. Server only.
 * Env: SARIF_API_TOKEN (the ldk_... token). Optional: SARIF_API_URL.
 *   GET  /balance.php      -> { ok, data: { username, balance, currency } }
 *   POST /generate.php     -> { product_id, quantity } -> { ok, data: { keys: [...] } }
 *   GET  /reset_apis.php   -> { ok, apis: [{ id, name, requires_password, actions }], used_today, limit, left_today, ... }
 *   POST /reset.php        -> { api_id, key, action?, password? } -> { ok, message, used, limit }
 */
const BASE = (String(process.env.SARIF_API_URL ?? "").trim().replace(/\/+$/, "") || "https://licencedashboard.store/api/v1");

export const sarifConfigured = () => !!process.env.SARIF_API_TOKEN;

async function call(method: "GET" | "POST", path: string, body?: unknown, ms = 25000, tokenOverride?: string): Promise<{ ok: boolean; status: number; json: any; error?: string }> {
  const token = tokenOverride ?? process.env.SARIF_API_TOKEN;
  if (!token) return { ok: false, status: 0, json: null, error: "Sarif is not connected (SARIF_API_TOKEN is missing)." };
  try {
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json", ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(ms),
    });
    const text = (await res.text()).replace(/^﻿/, "").trim();
    let json: any = null;
    try { json = JSON.parse(text); } catch {}
    if (!json) return { ok: false, status: res.status, json: null, error: `Sarif replied HTTP ${res.status}, not JSON: "${text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").slice(0, 100)}"` };
    const msg = json?.error?.message ?? (typeof json?.error === "string" ? json.error : undefined) ?? json?.message;
    if (res.status === 401) return { ok: false, status: 401, json, error: "Sarif token rejected." };
    if (res.status === 402) return { ok: false, status: 402, json, error: "Sarif balance is low." };
    if (res.status === 429) return { ok: false, status: 429, json, error: "Sarif is busy. Try again in a minute." };
    const good = res.ok && json.ok !== false && json.success !== false;
    return { ok: good, status: res.status, json, error: good ? undefined : String(msg ?? "Sarif rejected the request.").slice(0, 200) };
  } catch (e) {
    return { ok: false, status: 0, json: null, error: e instanceof Error ? e.message.slice(0, 120) : "Sarif request failed." };
  }
}

export async function sarifBalance() {
  const r = await call("GET", "/balance.php");
  if (!r.ok) return { ok: false as const, error: r.error || "Could not read the balance." };
  const d = r.json?.data ?? {};
  return { ok: true as const, username: String(d.username ?? ""), balance: Number(d.balance ?? 0), currency: String(d.currency ?? "USD") };
}

/** POST /generate.php (older name: /generate_key.php, tried only when the first one does not exist). */
async function generate(body: Record<string, unknown>, token?: string) {
  let r = await call("POST", "/generate.php", body, 25000, token);
  if (r.status === 404) r = await call("POST", "/generate_key.php", body, 25000, token);
  return r;
}

/** Buys ONE key. `token` = a co-admin store's OWN Sarif token (owner store uses the platform token). */
export async function sarifBuyKey(productId: number, token?: string): Promise<{ success: true; key: string } | { success: false; error: string }> {
  const r = await generate({ product_id: productId, quantity: 1 }, token);
  if (!r.ok) return { success: false, error: r.error || "Sarif rejected the purchase." };
  const keys: unknown[] = Array.isArray(r.json?.data?.keys) ? r.json.data.keys : [];
  const key = keys.find((k) => typeof k === "string" && k.trim().length > 0);
  if (!key) return { success: false, error: "Sarif completed the purchase but returned no key." };
  return { success: true, key: String(key) };
}

/** Guild Glory launch item (needs a Guild ID). */
export async function sarifGloryLaunch(productId: number, guildId: string): Promise<{ ok: true; id: string | null } | { ok: false; error: string }> {
  const r = await generate({ product_id: productId, quantity: 1, guild_id: guildId });
  if (!r.ok) return { ok: false, error: r.error || "Sarif rejected the launch." };
  const d = r.json?.data ?? {};
  const id = d.launch_id ?? d.id ?? d.launch?.id ?? d.launches?.[0]?.id ?? d.launches?.[0]?.launch_id ?? null;
  return { ok: true, id: id == null ? null : String(id).slice(0, 40) };
}

export async function sarifGloryCheck(guildId: string): Promise<{ ok: true; valid: boolean; message: string } | { ok: false; error: string }> {
  const r = await call("GET", `/glory.php?guild_id=${encodeURIComponent(guildId)}`);
  if (!r.ok) return { ok: false, error: r.error || "Could not check the Guild ID." };
  return { ok: true, valid: r.json?.data?.valid !== false, message: String(r.json?.data?.message ?? "").slice(0, 160) };
}

export async function sarifGloryList(): Promise<{ id: string; state: string; guild_id: string; refunded: boolean; detail: string }[] | null> {
  const r = await call("GET", "/glory.php");
  if (!r.ok) return null;
  const j = r.json ?? {};
  const rows: any[] = Array.isArray(j.launches) ? j.launches : Array.isArray(j.data?.launches) ? j.data.launches : Array.isArray(j.data) ? j.data : [];
  return rows.map((x) => ({ id: String(x.id ?? ""), state: String(x.state ?? x.status ?? "pending").toLowerCase(), guild_id: String(x.guild_id ?? ""), refunded: x.refunded === true, detail: String(x.detail ?? "").slice(0, 80) }));
}

export async function sarifResetApis() {
  const r = await call("GET", "/reset_apis.php");
  if (!r.ok) return { ok: false as const, error: r.error || "Could not load the reset list." };
  const j = r.json ?? {};
  const d = j.data && typeof j.data === "object" ? j.data : j;
  const apis: any[] = Array.isArray(d.apis) ? d.apis : [];
  return {
    ok: true as const,
    apis: apis.map((a) => ({ id: String(a.id ?? ""), name: String(a.name ?? a.id ?? ""), requires_password: a.requires_password === true, actions: Array.isArray(a.actions) ? a.actions.map(String) : ["reset"] })),
    used_today: Number(d.used_today ?? 0), limit: Number(d.limit ?? 0), left_today: Number(d.left_today ?? 0),
    success_today: Number(d.success_today ?? 0), failed_today: Number(d.failed_today ?? 0), refills_at: d.refills_at ? String(d.refills_at) : null,
  };
}

export async function sarifReset(input: { api_id: string; key: string; action?: string; password?: string }) {
  const body: Record<string, unknown> = { api_id: input.api_id, key: input.key };
  if (input.action && input.action !== "reset") body.action = input.action;
  if (input.password) body.password = input.password;
  const r = await call("POST", "/reset.php", body, 40000);
  if (!r.ok) return { ok: false as const, error: r.error || "Reset failed." };
  const j = r.json ?? {};
  return { ok: true as const, message: String(j.message ?? j.data?.message ?? "Done").slice(0, 300), data: j.data ?? null, used: j.used ?? null, limit: j.limit ?? null };
}
