"use client";

import { useEffect, useState } from "react";
import { Bot, Loader2 } from "lucide-react";

const field = "w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-indigo-500";

/** Connect and control this store's Telegram shop bot. The owner also sees every launched bot. */
export default function ShopBotManager() {
  const [v, setV] = useState<any>(null);
  const [token, setToken] = useState("");
  const [welcome, setWelcome] = useState("");
  const [support, setSupport] = useState("");
  const [howto, setHowto] = useState("");
  const [website, setWebsite] = useState(true);
  const [price, setPrice] = useState("");
  const [f, setF] = useState({ shop: true, orders: true, topup: true, reset: false, reseller: false });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function apply(j: any) { setV(j); setWelcome(j.welcome || ""); setSupport(j.support || ""); setHowto(j.howto || ""); setWebsite(j.website !== false); setF(j.features); setPrice(String(j.upgradePrice ?? "")); }
  useEffect(() => { fetch("/api/admin/shop-bot", { cache: "no-store" }).then((r) => r.json()).then((j) => j.success && apply(j)).catch(() => {}); }, []);

  async function call(body: any, ok: string) {
    setBusy(true); setMsg(null);
    try {
      const j = await (await fetch("/api/admin/shop-bot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();
      if (j.success) { apply(j); setToken(""); setMsg({ ok: true, text: ok }); } else setMsg({ ok: false, text: j.error || "Failed." });
    } catch { setMsg({ ok: false, text: "Network error." }); }
    setBusy(false);
  }

  if (!v) return <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>;
  const Check = ({ k, label, hide }: { k: keyof typeof f; label: string; hide?: boolean }) => hide ? null : (
    <label className="flex items-center gap-2 text-sm text-slate-200"><input type="checkbox" checked={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.checked })} />{label}</label>
  );
  return (
    <div className="space-y-4 max-w-xl">
      <h2 className="flex items-center gap-2 text-lg font-bold text-white"><Bot className="h-5 w-5 text-sky-300" />Telegram shop bot</h2>
      <p className="text-xs text-slate-400">Customers sign in (or get an automatic account), browse your products, add balance with your payment gateway and buy, all inside Telegram. Same prices and stock as your website.</p>

      {v.connected ? (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
          Live: <a className="underline font-bold" href={`https://t.me/${v.botUsername}`} target="_blank" rel="noreferrer">@{v.botUsername}</a>
        </div>
      ) : (
        <div className="space-y-2">
          <ol className="text-xs text-slate-300 list-decimal pl-5 space-y-1">
            <li>In Telegram open <b>@BotFather</b>, send <b>/newbot</b> and follow the steps.</li>
            <li>Copy the token it gives you and paste it below.</li>
          </ol>
          <input value={token} onChange={(e) => setToken(e.target.value)} placeholder="123456789:AAH..." className={field} autoComplete="off" />
          <button disabled={busy || !token.trim()} onClick={() => call({ action: "connect", token }, "Bot is live.")} className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-40">{busy ? "…" : "Connect bot"}</button>
        </div>
      )}

      <div className="space-y-3 rounded-xl border border-slate-800 p-3">
        <div className="text-sm font-bold text-white">Bot control</div>
        <textarea value={welcome} onChange={(e) => setWelcome(e.target.value)} maxLength={300} rows={3} placeholder="Welcome text on the first screen (optional)" className={field} />
        <input value={howto} onChange={(e) => setHowto(e.target.value)} placeholder="How to use link: YouTube or any https:// link (optional)" className={field} />
        <input value={support} onChange={(e) => setSupport(e.target.value)} placeholder="Support: @username or link (optional)" className={field} />

        <label className="flex items-start gap-2 text-sm text-slate-200 rounded-lg border border-slate-800 p-2">
          <input type="checkbox" className="mt-1" checked={website} onChange={(e) => setWebsite(e.target.checked)} />
          <span><b>Connect with website</b><br /><span className="text-xs text-slate-400">ON: customers sign in with their website account and the Website button shows. OFF: bot only. No sign in, no website link; every customer gets an account automatically from Telegram.</span></span>
        </label>

        <div className="space-y-1">
          <Check k="shop" label="Store (browse and buy)" />
          <Check k="orders" label="Purchase history (past keys)" />
          <Check k="topup" label="Add balance (your payment gateway, inside the bot)" />
          <Check k="reseller" label="Become reseller button" />
          <Check k="reset" label="Key reset (uses the main Sarif account, limited per customer)" hide={!v.isOwner} />
        </div>
        {f.reseller && (
          <div className="flex items-center gap-2 text-sm text-slate-200">Reseller upgrade price ₹
            <input value={price} onChange={(e) => setPrice(e.target.value.replace(/[^0-9]/g, ""))} className={`${field} w-28`} />
            <span className="text-xs text-slate-400">(same price as your website upgrade)</span>
          </div>
        )}
        <button disabled={busy} onClick={() => call({ action: "save", welcome, support, howto, website, features: f, upgradePrice: f.reseller ? price : undefined }, "Saved.")} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-40">Save bot control</button>
      </div>

      {(v.connected || v.botUsername) && (
        <button disabled={busy} onClick={() => confirm("Delete this bot? It stops working and all bot settings are removed.") && call({ action: "delete" }, "Bot deleted.")} className="rounded-lg border border-red-500/40 px-4 py-2 text-sm font-bold text-red-300">Delete bot</button>
      )}
      {msg && <div className={`rounded-lg border px-3 py-2 text-xs ${msg.ok ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-red-500/30 bg-red-500/10 text-red-300"}`}>{msg.text}</div>}

      {v.isOwner && (
        <div className="space-y-2 rounded-xl border border-slate-800 p-3">
          <div className="text-sm font-bold text-white">All launched bots ({(v.bots ?? []).length})</div>
          {(v.bots ?? []).length === 0 ? <div className="text-xs text-slate-400">No bot launched yet.</div> : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-slate-200">
                <thead><tr className="text-left text-slate-400"><th className="py-1 pr-3">Bot</th><th className="pr-3">Store</th><th className="pr-3">Admin</th><th className="pr-3">Mode</th><th>State</th></tr></thead>
                <tbody>
                  {(v.bots as any[]).map((b) => (
                    <tr key={b.tenantId} className="border-t border-slate-800">
                      <td className="py-1 pr-3"><a className="text-sky-300 underline" href={`https://t.me/${b.bot}`} target="_blank" rel="noreferrer">@{b.bot}</a></td>
                      <td className="pr-3">{b.store}{b.parentStore ? <span className="text-slate-500"> (under {b.parentStore})</span> : null}</td>
                      <td className="pr-3">{b.admin}</td>
                      <td className="pr-3">{b.website ? "with website" : "bot only"}</td>
                      <td>{b.live ? <span className="text-emerald-300">live</span> : <span className="text-slate-500">off</span>}{b.status && b.status !== "active" ? <span className="text-amber-300"> · {b.status}</span> : null}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
