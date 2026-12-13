"use client";

import { useEffect, useState } from "react";
import { Bot, Loader2 } from "lucide-react";

const field = "w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-indigo-500";

/** Connect and control this store's Telegram shop bot (customers sign in, browse, buy with their wallet). */
export default function ShopBotManager() {
  const [v, setV] = useState<any>(null);
  const [token, setToken] = useState("");
  const [welcome, setWelcome] = useState("");
  const [support, setSupport] = useState("");
  const [f, setF] = useState({ shop: true, orders: true, topup: true, reset: false });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function apply(j: any) { setV(j); setWelcome(j.welcome || ""); setSupport(j.support || ""); setF(j.features); }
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
      <p className="text-xs text-slate-400">Your customers can sign in with their store account in Telegram, browse your products and buy with their wallet. Everything uses the same prices and stock as your website.</p>

      {v.connected ? (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
          Live: <a className="underline font-bold" href={`https://t.me/${v.botUsername}`} target="_blank" rel="noreferrer">@{v.botUsername}</a>
          <button disabled={busy} onClick={() => confirm("Stop this bot?") && call({ action: "disconnect" }, "Bot stopped.")} className="ml-3 text-xs text-red-300 underline">Disconnect</button>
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

      <div className="space-y-2 rounded-xl border border-slate-800 p-3">
        <div className="text-sm font-bold text-white">Bot settings</div>
        <textarea value={welcome} onChange={(e) => setWelcome(e.target.value)} maxLength={300} rows={3} placeholder="Welcome text on the first screen (optional)" className={field} />
        <input value={support} onChange={(e) => setSupport(e.target.value)} placeholder="Support: @username or link (optional)" className={field} />
        <div className="space-y-1">
          <Check k="shop" label="Store (browse and buy)" />
          <Check k="orders" label="My orders (shows past keys)" />
          <Check k="topup" label="Add money button (opens your website)" />
          <Check k="reset" label="Key reset (uses the main Sarif account, limited per customer)" hide={!v.isOwner} />
        </div>
        <button disabled={busy} onClick={() => call({ action: "save", welcome, support, features: f }, "Saved.")} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-40">Save settings</button>
      </div>
      {msg && <div className={`rounded-lg border px-3 py-2 text-xs ${msg.ok ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-red-500/30 bg-red-500/10 text-red-300"}`}>{msg.text}</div>}
    </div>
  );
}
