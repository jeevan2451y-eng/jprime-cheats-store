/**
 * Drip Guru seller (https://dripclientofficial.dev/api/v1). Server only.
 * Env: DRIP_API_TOKEN (drip_sk_live_...). Optional: DRIP_API_URL.
 *   POST /orders { sku, quantity } + Idempotency-Key header -> { data: { keys: [...] } }
 *   GET  /balance -> { data: { balanceUsd } }
 * The product "ID" saved on a tier is the SKU (items[].apiCode, e.g. "SANDBOX-DEMO-30D").
 */
import { randomUUID } from "crypto";

const BASE = (String(process.env.DRIP_API_URL ?? "").trim().replace(/\/+$/, "") || "https://dripclientofficial.dev") + "/api/v1";

export const dripConfigured = () => !!process.env.DRIP_API_TOKEN;

async function call(method: "GET" | "POST", path: string, token: string, body?: unknown, idem?: string) {
  try {
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json", ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...(idem ? { "Idempotency-Key": idem } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(25000),
    });
    const text = (await res.text()).trim();
    let json: any = null;
    try { json = JSON.parse(text); } catch {}
    if (!json) return { ok: false, status: res.status, code: "", json: null, error: `Drip replied HTTP ${res.status}, not JSON: "${text.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").slice(0, 100)}"` };
    const code = String(json?.error?.code ?? "");
    const ok = res.ok && !json?.error;
    return { ok, status: res.status, code, json, error: ok ? undefined : String(json?.error?.message ?? "Drip rejected the request.").slice(0, 200) };
  } catch (e) {
    return { ok: false, status: 0, code: "", json: null, error: e instanceof Error ? e.message.slice(0, 120) : "Drip request failed." };
  }
}

export async function dripBalance() {
  const token = process.env.DRIP_API_TOKEN;
  if (!token) return { ok: false as const, error: "Drip is not connected (DRIP_API_TOKEN is missing)." };
  const r = await call("GET", "/balance", token);
  if (!r.ok) return { ok: false as const, error: r.error || "Could not read the balance." };
  return { ok: true as const, balanceUsd: String(r.json?.data?.balanceUsd ?? "0") };
}

/** Buys ONE key. `token` = a co-admin store's OWN Drip key (owner store uses the platform token). */
export async function dripBuyKey(sku: string, token?: string): Promise<{ success: true; key: string } | { success: false; error: string }> {
  const t = token ?? process.env.DRIP_API_TOKEN;
  if (!t) return { success: false, error: "Drip is not connected (DRIP_API_TOKEN is missing)." };
  const cleanSku = String(sku || "").trim();
  if (!cleanSku) return { success: false, error: "Drip SKU is not set." };
  const idem = randomUUID();
  let r = await call("POST", "/orders", t, { sku: cleanSku, quantity: 1 }, idem);
  // still processing with this same Idempotency-Key: ask again with the SAME key (never a new one, so it cannot double-buy)
  for (let i = 0; i < 3 && r.code === "PURCHASE_PENDING"; i++) {
    await new Promise((s) => setTimeout(s, 1500));
    r = await call("POST", "/orders", t, { sku: cleanSku, quantity: 1 }, idem);
  }
  if (!r.ok) {
    if (r.status === 401) return { success: false, error: "Drip token rejected." };
    if (r.code === "INSUFFICIENT_BALANCE") return { success: false, error: "Drip balance is low." };
    if (r.code === "BUSY") return { success: false, error: "Drip is out of stock or busy. Try again soon." };
    return { success: false, error: r.error || "Drip rejected the purchase." };
  }
  const keys: unknown[] = Array.isArray(r.json?.data?.keys) ? r.json.data.keys : [];
  const key = keys.find((k) => typeof k === "string" && k.trim().length > 0);
  if (!key) return { success: false, error: "Drip completed the purchase but returned no key." };
  return { success: true, key: String(key) };
}
