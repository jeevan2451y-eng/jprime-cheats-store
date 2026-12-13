/**
 * Guild Glory LAUNCHES on the Admin Shops seller (https://adminshops.com/api/v1), same token as SELLER3 (SELLER3_API_TOKEN).
 *   GET  /glory?guild_id=ID   free check  -> { ok, data: { guild_id, valid, message } }
 *   POST /generate            { product_id, quantity:1, guild_id, idempotency_key } buys one launch
 *   GET  /glory               your launches -> { ok, launches: [{ id, state, guild_id, price, refunded, detail }] }
 * state = pending | running | done | failed. A failed launch is refunded by the seller (refunded: true). Server only.
 */
const RELAY = String(process.env.TAHIR_RELAY_URL ?? "").trim().replace(/\/+$/, "");
const BASE = RELAY ? `${RELAY}/relay` : "https://adminshops.com/api/v1";

export const isGuildNo = (v: unknown) => /^[0-9]{5,20}$/.test(String(v ?? "").trim());
export type SellerLaunch = { id: string; state: string; guild_id: string; refunded: boolean; detail: string };

async function call(method: "GET" | "POST", path: string, body?: unknown): Promise<{ ok: boolean; json: any; error?: string }> {
  const token = process.env.SELLER3_API_TOKEN;
  if (!token) return { ok: false, json: null, error: "The seller connection is not set up yet." };
  try {
    const headers: Record<string, string> = { Authorization: `Bearer ${token}`, Accept: "application/json" };
    if (RELAY && process.env.TAHIR_RELAY_SECRET) headers["X-Relay-Secret"] = String(process.env.TAHIR_RELAY_SECRET);
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store", redirect: "manual" });
    const text = (await res.text()).replace(/^﻿/, "").trim();
    let json: any = null;
    try { json = JSON.parse(text); } catch {}
    if (res.status === 401 || res.status === 403) return { ok: false, json, error: "The seller token was rejected." };
    if (res.status === 429) return { ok: false, json, error: "The seller is busy. Try again in a minute." };
    const good = res.ok && json && json.ok !== false && json.success !== false;
    const msg = json?.error?.message ?? (typeof json?.error === "string" ? json.error : undefined) ?? json?.message;
    return { ok: !!good, json, error: good ? undefined : String(msg ?? "The seller rejected the request.").slice(0, 200) };
  } catch (e) {
    return { ok: false, json: null, error: e instanceof Error ? e.message.slice(0, 120) : "Seller request failed." };
  }
}

export async function gloryCheck(guildId: string): Promise<{ ok: true; valid: boolean; message: string } | { ok: false; error: string }> {
  const r = await call("GET", `/glory?guild_id=${encodeURIComponent(guildId)}`);
  if (!r.ok) return { ok: false, error: r.error || "Could not check the Guild ID." };
  return { ok: true, valid: r.json?.data?.valid !== false, message: String(r.json?.data?.message ?? "").slice(0, 160) };
}

/** Buys ONE launch. `idem` must be new for every attempt. */
export async function gloryLaunch(productId: number, guildId: string, idem: string): Promise<{ ok: true; id: string | null } | { ok: false; error: string }> {
  const r = await call("POST", "/generate", { product_id: productId, quantity: 1, guild_id: guildId, idempotency_key: idem });
  if (!r.ok) return { ok: false, error: r.error || "The seller rejected the launch." };
  const d = r.json?.data ?? {};
  const id = d.launch_id ?? d.id ?? d.launch?.id ?? d.launches?.[0]?.id ?? d.launches?.[0]?.launch_id ?? null;
  return { ok: true, id: id == null ? null : String(id).slice(0, 40) };
}

export async function gloryList(): Promise<SellerLaunch[] | null> {
  const r = await call("GET", "/glory");
  if (!r.ok) return null;
  const rows: any[] = Array.isArray(r.json?.launches) ? r.json.launches : Array.isArray(r.json?.data?.launches) ? r.json.data.launches : [];
  return rows.map((x) => ({ id: String(x.id ?? ""), state: String(x.state ?? "pending").toLowerCase(), guild_id: String(x.guild_id ?? ""), refunded: x.refunded === true, detail: String(x.detail ?? "").slice(0, 80) }));
}

/** One saved launch (what we keep per customer). */
export type LaunchRec = { id: string | null; idem: string; guild: string; region: string; price: number; at: string; refunded?: boolean; p?: "S4" };

/** Pairs saved launches without an id with the seller's launches of the same Guild ID (newest first). Returns true when something was paired. */
export function bindLaunches(recs: LaunchRec[], seller: SellerLaunch[]): boolean {
  let changed = false;
  const used = new Set(recs.map((r) => r.id).filter(Boolean) as string[]);
  const pool = [...seller].sort((a, b) => Number(b.id) - Number(a.id));
  for (const r of recs) if (!r.id) {
    const m = pool.find((s) => s.guild_id === r.guild && !used.has(s.id));
    if (m) { r.id = m.id; used.add(m.id); changed = true; }
  }
  return changed;
}
