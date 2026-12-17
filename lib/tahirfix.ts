/**
 * "Tahir fix" seller (https://adminshops.com/api/v1). Server only.
 * Env: TAHIRFIX_API_TOKEN. Optional: TAHIRFIX_API_URL.
 *   POST /generate { product_id, quantity, idempotency_key } -> { ok, data: { keys: [...] } } or { ok:false, error:{message} }
 * The product "ID" saved on a tier is the numeric product_id from its /catalog.
 */
import { randomUUID } from "crypto";

const BASE = (String(process.env.TAHIRFIX_API_URL ?? "").trim().replace(/\/+$/, "") || "https://adminshops.com") + "/api/v1";

export const tahirFixConfigured = () => !!process.env.TAHIRFIX_API_TOKEN;

async function call(method: "GET" | "POST", path: string, token: string, body?: unknown) {
  try {
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, "User-Agent": "MyBot/1.0", Accept: "application/json", ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(25000),
    });
    const text = (await res.text()).trim();
    let json: any = null;
    try { json = JSON.parse(text); } catch {}
    if (!json) return { ok: false, status: res.status, json: null, error: `Tahir fix replied HTTP ${res.status}, not JSON: "${text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").slice(0, 80)}"` };
    const ok = res.ok && json?.ok !== false && !json?.error;
    return { ok, status: res.status, json, error: ok ? undefined : String(json?.error?.message ?? json?.error ?? "Tahir fix rejected the request.").slice(0, 200) };
  } catch (e) {
    return { ok: false, status: 0, json: null, error: e instanceof Error ? e.message.slice(0, 120) : "Tahir fix request failed." };
  }
}

export async function tahirFixBalance() {
  const token = process.env.TAHIRFIX_API_TOKEN;
  if (!token) return { ok: false as const, error: "Tahir fix is not connected (TAHIRFIX_API_TOKEN is missing)." };
  const r = await call("GET", "/balance", token);
  if (!r.ok) return { ok: false as const, error: r.error || "Could not read the balance." };
  return { ok: true as const, balance: String(r.json?.data?.balance ?? "0"), currency: String(r.json?.data?.currency ?? "INR") };
}

/** Buys ONE key. `token` = a co-admin store's OWN key (owner store uses the platform token). */
export async function tahirFixBuyKey(productId: number, token?: string): Promise<{ success: true; key: string } | { success: false; error: string }> {
  const t = token ?? process.env.TAHIRFIX_API_TOKEN;
  if (!t) return { success: false, error: "Tahir fix is not connected (TAHIRFIX_API_TOKEN is missing)." };
  if (!Number.isInteger(productId) || productId <= 0) return { success: false, error: "Tahir fix product ID is not set." };
  const idem = randomUUID();
  const send = () => call("POST", "/generate", t, { product_id: productId, quantity: 1, idempotency_key: idem });
  let r = await send();
  // slow-down or network hiccup: ask again with the SAME idempotency key (it can never charge twice)
  for (let i = 0; i < 2 && !r.ok && (r.status === 429 || r.status === 0); i++) {
    await new Promise((s) => setTimeout(s, 2500));
    r = await send();
  }
  if (!r.ok) {
    if (r.status === 401) return { success: false, error: "Tahir fix token rejected." };
    if (r.status === 429) return { success: false, error: "Tahir fix is busy. Try again in a minute." };
    return { success: false, error: r.error || "Tahir fix rejected the purchase." };
  }
  const keys: unknown[] = Array.isArray(r.json?.data?.keys) ? r.json.data.keys : [];
  const key = keys.find((k) => typeof k === "string" && k.trim().length > 0);
  if (!key) return { success: false, error: "Tahir fix completed the purchase but returned no key." };
  return { success: true, key: String(key) };
}
