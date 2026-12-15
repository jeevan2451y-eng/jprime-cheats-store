"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Crown, Flame, Globe, Loader2, Rocket, ShieldCheck, Users, Wallet } from "lucide-react";
import type { Product } from "@/lib/products";

const WALLET_BALANCE_EVENT = "wallet-balance-updated";
const rupees = (v: unknown) => Number(String(v ?? "").replace(/[^\d.]/g, "")) || 0;
type Row = { id: string | null; guild: string; region: string; at: string; state: string; detail: string; refunded: boolean };
const STATE: Record<string, string> = { pending: "Starting", running: "Running", done: "Finished", failed: "Failed" };

/** Live price overrides (Admin > Prices) so the card shows the SAME price the server charges. */
function useLivePrices(productName: string) {
  const [ov, setOv] = useState<Record<string, { p: number; r?: number }>>({});
  useEffect(() => {
    let on = true;
    fetch(`/api/product-prices?product=${encodeURIComponent(productName)}`, { cache: "no-store" }).then((r) => r.json()).then((j) => {
      if (!on) return;
      const m: Record<string, { p: number; r?: number }> = {};
      for (const row of Array.isArray(j?.rows) ? j.rows : []) {
        if (row.duration === "__status__") continue;
        const p = Number(row.price_inr); if (!Number.isFinite(p) || p <= 0) continue;
        m[String(row.duration).trim()] = { p, r: row.reseller_price != null && Number(row.reseller_price) > 0 ? Number(row.reseller_price) : undefined };
      }
      setOv(m);
    }).catch(() => {});
    return () => { on = false; };
  }, [productName]);
  return ov;
}

async function api(url: string, body?: unknown) {
  const res = await fetch(url, body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = await res.json().catch(() => ({}));
  return { ok: res.ok && !!j.success, j };
}

/** Guild Glory launch (main store): pick the region, enter the Guild ID, check it, pay from the wallet, watch the launch. */
export function GloryLaunchCard({ product }: { product: Product }) {
  const [loggedIn, setLoggedIn] = useState<boolean | null>(null);
  const [role, setRole] = useState("user");
  const [balance, setBalance] = useState<number | null>(null);
  const [duration, setDuration] = useState(product.prices[0]?.duration ?? "");
  const [guild, setGuild] = useState("");
  const [checked, setChecked] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<"" | "check" | "launch">("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [rows, setRows] = useState<Row[]>([]);

  const load = useCallback(async () => {
    try { const { ok, j } = await api("/api/glory/mine"); if (ok) setRows(j.rows || []); } catch {}
  }, []);

  useEffect(() => {
    let live = true;
    fetch("/api/auth/me", { cache: "no-store" }).then((r) => r.json()).then((j) => {
      if (!live) return;
      if (j?.success && j.user) { const r = String(j.user.role || "user").toLowerCase(); setRole(r === "reseller" || r === "admin" ? r : "user"); setLoggedIn(true); load(); } else setLoggedIn(false);
    }).catch(() => {});
    fetch("/api/get-wallet", { cache: "no-store" }).then((r) => r.json()).then((j) => { if (live && j?.success) setBalance(Number(j.balance) || 0); }).catch(() => {});
    const onBal = (e: Event) => { const b = Number((e as CustomEvent).detail?.balance); if (Number.isFinite(b)) setBalance(b); };
    window.addEventListener(WALLET_BALANCE_EVENT, onBal);
    return () => { live = false; window.removeEventListener(WALLET_BALANCE_EVENT, onBal); };
  }, [load]);

  // keep the live state fresh while something is still starting / running
  const active = rows.some((r) => r.state === "pending" || r.state === "running");
  useEffect(() => {
    if (!active) return;
    const t = setInterval(load, 40000);
    return () => clearInterval(t);
  }, [active, load]);

  const tier = product.prices.find((p) => p.duration === duration) ?? product.prices[0];
  const live = useLivePrices(product.name);
  const lo = tier ? live[String(tier.duration ?? "").trim()] : undefined;
  const price = tier ? (role === "reseller" && (lo?.r || tier.resellerPrice) ? (lo?.r ?? rupees(tier.resellerPrice)) : (lo ? lo.p : rupees(tier.priceINR))) : 0;
  const maintenance = product.status === "MAINTENANCE";
  const field = "w-full rounded-xl border border-white/15 bg-black/25 px-4 py-3 text-base font-semibold text-white outline-none placeholder:text-white/30 focus:border-violet-400";

  async function check() {
    setMsg(null); setChecked(null);
    if (!/^\d{5,20}$/.test(guild)) return setMsg({ ok: false, text: "Enter the correct Guild / Clan ID (numbers only)." });
    setBusy("check");
    try {
      const { ok, j } = await api(`/api/glory/check?guild_id=${encodeURIComponent(guild)}&product=${encodeURIComponent(product.name)}&duration=${encodeURIComponent(duration)}`);
      setChecked(ok ? { ok: !!j.valid, text: j.valid ? "Guild found. You can start the bots." : j.message || "Guild not found." } : { ok: false, text: j.error || "Could not check right now." });
    } catch { setChecked({ ok: false, text: "Network problem. Please try again." }); }
    setBusy("");
  }

  async function launch() {
    setMsg(null);
    if (!loggedIn) return setMsg({ ok: false, text: "Please log in first." });
    if (!/^\d{5,20}$/.test(guild)) return setMsg({ ok: false, text: "Enter the correct Guild / Clan ID (numbers only)." });
    setBusy("launch");
    try {
      const { ok, j } = await api("/api/glory/launch", { product_name: product.name, duration, guild_id: guild });
      if (Number.isFinite(Number(j.newBalance))) { setBalance(Number(j.newBalance)); window.dispatchEvent(new CustomEvent(WALLET_BALANCE_EVENT, { detail: { balance: Number(j.newBalance) } })); }
      if (ok) { setMsg({ ok: true, text: j.message || "Bots are joining your guild." }); setGuild(""); setChecked(null); await load(); }
      else setMsg({ ok: false, text: j.error || "Could not start the bots." });
    } catch { setMsg({ ok: false, text: "Network problem. Please try again." }); }
    setBusy("");
  }

  return (
    <div data-store-card className="relative overflow-hidden rounded-[2rem] border border-white/15 bg-white/[0.04] backdrop-blur-sm">
      <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-violet-500/25 blur-3xl" aria-hidden />
      <div className="relative flex items-start gap-3 p-5 pb-3">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white shadow-lg shadow-violet-500/30"><Flame className="h-6 w-6" /></span>
        <div className="min-w-0 flex-1">
          <h3 className="text-lg font-extrabold leading-tight text-white">{product.name}</h3>
          <p className="mt-0.5 text-xs text-white/55">Bots join your guild and push its glory up.</p>
        </div>
      </div>
      {maintenance && <p className="mx-5 mb-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-300">Under maintenance. Please check back soon.</p>}
      {product.features.length > 0 && (
        <ul className="space-y-1.5 px-5 pb-3">
          {product.features.slice(0, 4).map((f, i) => (<li key={i} className="flex items-start gap-2 text-[13px] text-white/75"><Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-fuchsia-300" />{f}</li>))}
        </ul>
      )}

      <div className="relative space-y-4 p-5 pt-2">
        <div>
          <p className="mb-2 flex items-center gap-2 text-sm font-bold text-white"><Globe className="h-4 w-4 text-fuchsia-300" />Account region</p>
          <div className="flex flex-wrap gap-2">
            {product.prices.map((p) => (<button key={p.duration} type="button" onClick={() => setDuration(p.duration)} className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${duration === p.duration ? "border-transparent bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white" : "border-white/20 text-white/75 hover:border-white/50"}`}>{p.duration}</button>))}
          </div>
        </div>
        <label className="block">
          <span className="mb-2 flex items-center gap-2 text-sm font-bold text-white"><Users className="h-4 w-4 text-fuchsia-300" />Guild / Clan ID</span>
          <div className="flex gap-2">
            <input value={guild} onChange={(e) => { setGuild(e.target.value.replace(/\D/g, "").slice(0, 20)); setChecked(null); }} inputMode="numeric" placeholder="e.g. 123456789" className={`${field} min-w-0 flex-1`} />
            <button type="button" onClick={check} disabled={busy !== ""} className="flex shrink-0 items-center gap-1.5 rounded-xl bg-white/10 px-4 text-sm font-bold text-white hover:bg-white/20 disabled:opacity-60 cursor-pointer">{busy === "check" ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}Check</button>
          </div>
        </label>
        {checked && <p className={`rounded-xl border px-3 py-2 text-sm ${checked.ok ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-rose-500/30 bg-rose-500/10 text-rose-300"}`}>{checked.text}</p>}
        <p className="flex items-center gap-2 text-xs text-white/55"><Wallet className="h-4 w-4" />Paid from your wallet{balance !== null ? ` · ₹${balance.toFixed(2)} available` : ""}</p>
        {msg && <p className={`rounded-xl border px-3 py-2 text-sm ${msg.ok ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-rose-500/30 bg-rose-500/10 text-rose-300"}`}>{msg.text}</p>}
        <button onClick={launch} disabled={busy !== "" || maintenance || !tier} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-violet-600 to-fuchsia-600 text-sm font-extrabold text-white shadow-lg shadow-violet-600/30 hover:brightness-110 disabled:opacity-60 cursor-pointer">
          {busy === "launch" ? <Loader2 className="h-5 w-5 animate-spin" /> : <Rocket className="h-5 w-5" />}{busy === "launch" ? "Starting the bots…" : `Start bots · ₹${price}`}
        </button>
        <p className="text-center text-[11px] text-white/45">If the bots cannot start, your money comes back automatically.</p>

        {rows.length > 0 && (
          <div className="space-y-2 pt-1">
            <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-white/55"><Crown className="h-3.5 w-3.5" />Your launches</p>
            {rows.slice(0, 5).map((r) => (
              <div key={(r.id ?? "") + r.at} className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-black/20 px-3 py-2 text-sm">
                <span className="min-w-0"><b className="block truncate text-white">{r.guild}</b><span className="text-[11px] text-white/50">{r.region} · {new Date(r.at).toLocaleString("en-IN")}</span></span>
                <span className="shrink-0 text-right"><b className={r.state === "failed" ? "text-rose-300" : r.state === "done" ? "text-sky-300" : "text-emerald-300"}>{STATE[r.state] ?? r.state}</b>{r.detail && <span className="block text-[11px] text-white/50">{r.detail}</span>}{r.refunded && <span className="block text-[11px] text-amber-300">Refunded</span>}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
