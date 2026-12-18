"use client";

import { useEffect, useState } from "react";
import { Bot, Loader2 } from "lucide-react";

const field = "w-full whitespace-pre-wrap bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-indigo-500";

/** Connect and control this store's Telegram shop bot. The owner also sees every launched bot. */
export default function ShopBotManager() {
  const [v, setV] = useState<any>(null);
  const [token, setToken] = useState("");
  const [welcome, setWelcome] = useState("");
  const [support, setSupport] = useState("");
  const [howto, setHowto] = useState("");
  const [channel, setChannel] = useState("");
  const [fileChannel, setFileChannel] = useState("");
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [amt, setAmt] = useState("");
  const [website, setWebsite] = useState(true);
  const [maint, setMaint] = useState(false);
  const [color, setColor] = useState("");
  const [vipPrice, setVipPrice] = useState("");
  const [bp, setBp] = useState<Record<string, string>>({});
  const [rbp, setRbp] = useState<Record<string, string>>({});
  const [vbp, setVbp] = useState<Record<string, string>>({});
  const [pbp, setPbp] = useState<Record<string, string>>({});
  const [mnt, setMnt] = useState<Set<string>>(new Set());
  const [useBot, setUseBot] = useState(true);
  const [vipMinOn, setVipMinOn] = useState(false);
  const [vipMin, setVipMin] = useState("");
  const [autoRole, setAutoRole] = useState("");
  const ROWS = [["shop", "🛍 Store"], ["profile", "👤 Profile"], ["orders", "📦 My orders"], ["topup", "💳 Add balance"], ["reset", "🔐 Reset key"], ["reseller", "⭐ Become reseller"], ["vip", "👑 Upgrade to VIP seller"], ["howto", "📘 How to use"], ["support", "🆘 Support"], ["channel", "📢 Main channel"], ["files", "📁 File channel"], ["signin", "🔑 Sign in / Sign out"], ["website", "🌐 Website"]] as [string, string][];
  const [storeName, setStoreName] = useState("");
  const [colors, setColors] = useState<Record<string, string>>({});
  const [order, setOrder] = useState<string[]>(ROWS.map(([k]) => k));
  const [layout, setLayout] = useState("");
  const [touched, setTouched] = useState(false);
  const move = (k: string, d: number) => { const i = order.indexOf(k), j = i + d; if (i < 0 || j < 0 || j >= order.length) return; const o = [...order]; [o[i], o[j]] = [o[j], o[i]]; setOrder(o); setTouched(true); };
  const dot: Record<string, string> = { "": "bg-slate-500", plain: "bg-slate-200", primary: "bg-sky-500", success: "bg-emerald-500", danger: "bg-rose-500" };
  const [code, setCode] = useState("");
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [hideMaint, setHideMaint] = useState(false);
  const [askPhone, setAskPhone] = useState(true);
  const [groups, setGroups] = useState<any[] | null>(null);
  const [hid, setHid] = useState<Set<string>>(new Set());
  const [base, setBase] = useState<string | null>(null);
  const [emo, setEmo] = useState<Record<string, string>>({});
  const [price, setPrice] = useState("");
  const [f, setF] = useState({ shop: true, orders: true, topup: true, reset: false, reseller: false, vip: false });
  const [users, setUsers] = useState<any[] | null>(null);
  const [uq, setUq] = useState("");
  const [open, setOpen] = useState("");
  const [ledger, setLedger] = useState<any[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function apply(j: any) { setV(j); setWelcome(j.welcome || ""); setSupport(j.support || ""); setHowto(j.howto || ""); setChannel(j.channel || ""); setFileChannel(j.fileChannel || ""); setLabels(j.labels || {}); setWebsite(j.website !== false); setMaint(j.maintenance === true); setColor(j.buttonColor || ""); setStoreName(j.storeName || ""); setVipPrice(String(j.vipPrice || "")); setAutoRole(j.autoRole || ""); setVipMinOn(j.vipMinOn === true); setVipMin(String(j.vipMin || "")); setColors(j.colors || {}); setLayout(j.layout || ""); setTouched(Array.isArray(j.order) && j.order.length > 0); setOrder(Array.isArray(j.order) && j.order.length ? [...j.order, ...ROWS.map(([k]) => k).filter((k) => !j.order.includes(k))] : ROWS.map(([k]) => k)); setTexts({ welcome: j.welcome || "", ...(j.texts || {}) }); setAskPhone(j.askPhone !== false); setF(j.features); setPrice(String(j.upgradePrice ?? "")); }
  useEffect(() => { fetch("/api/admin/shop-bot", { cache: "no-store" }).then((r) => r.json()).then((j) => j.success && apply(j)).catch(() => {}); }, []);

  async function call(body: any, ok: string) {
    setBusy(true); setMsg(null);
    try {
      const j = await (await fetch("/api/admin/shop-bot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();
      if (j.success) { apply(j); setToken(""); setMsg({ ok: true, text: ok }); } else setMsg({ ok: false, text: j.error || "Failed." });
    } catch { setMsg({ ok: false, text: "Network error." }); }
    setBusy(false);
  }

  async function loadUsers() {
    setUsers(null);
    try { const j = await (await fetch("/api/admin/shop-bot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "users", q: uq.trim() }) })).json(); setUsers(j.success ? j.users : []); } catch { setUsers([]); }
  }
  async function loadGroups() {
    setGroups(null);
    try {
      const j = await (await fetch("/api/admin/shop-bot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "products" }) })).json();
      const g = j.success ? j.groups : [];
      setBase("__reset__"); setGroups(g); setHideMaint(j.hideMaint === true); setHid(new Set(g.flatMap((x: any) => x.products.filter((p: any) => p.hidden).map((p: any) => p.name))));
      setEmo(Object.fromEntries(g.flatMap((x: any) => x.products.filter((p: any) => p.emoji).map((p: any) => [p.name, p.emoji]))));
      const pick = (f: string) => Object.fromEntries(g.flatMap((x: any) => x.products.flatMap((p: any) => (p.tiers || []).filter((t: any) => t[f] != null).map((t: any) => [`${p.name}|${t.duration}`, String(t[f])]))));
      setBp(pick("bot")); setRbp(pick("rbot")); setVbp(pick("vbot")); setPbp(pick("pbot")); setMnt(new Set(g.flatMap((x: any) => x.products.filter((p: any) => p.botMaint).map((p: any) => p.name)))); setUseBot(j.useBot !== false);
    } catch { setGroups([]); }
  }
  async function bulkRole(action: string, ask: string) {
    if (!confirm(ask)) return;
    setBusy(true); setMsg(null);
    try {
      const j = await (await fetch("/api/admin/shop-bot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action }) })).json();
      if (j.success) setAutoRole(j.autoRole ?? "");
      setMsg(j.success ? { ok: true, text: action === "auto_off" ? "OFF. Everyone is back to their normal role in the bot." : "ON for the bot only. The website was not changed." } : { ok: false, text: j.error || "Failed." });
    } catch { setMsg({ ok: false, text: "Network error." }); }
    setBusy(false);
  }
  const snap = JSON.stringify([bp, rbp, vbp, pbp, Array.from(hid), hideMaint, useBot]);
  useEffect(() => { if (base === "__reset__") setBase(snap); }, [base, snap]);
  const dirty = base !== null && base !== "__reset__" && base !== snap;
  async function saveProducts() {
    setBusy(true); setMsg(null);
    try {
      const j = await (await fetch("/api/admin/shop-bot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "products_save", hidden: [...hid], emoji: emo, hideMaint, prices: bp, rprices: rbp, vprices: vbp, pprices: pbp, useBot }) })).json();
      if (j.success) setBase("__reset__");
      setMsg(j.success ? { ok: true, text: "Bot products saved." } : { ok: false, text: j.error || "Failed." });
    } catch { setMsg({ ok: false, text: "Network error." }); }
    setBusy(false);
  }
  async function userOp(body: any, u: string) {
    setBusy(true); setMsg(null);
    try {
      const j = await (await fetch("/api/admin/shop-bot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();
      setMsg(j.success ? { ok: true, text: "Done." } : { ok: false, text: j.error || "Failed." });
      if (j.success) { setAmt(""); await loadUsers(); setOpen(""); await showLedger(u); }
    } catch { setMsg({ ok: false, text: "Network error." }); }
    setBusy(false);
  }
  async function showLedger(u: string) {
    if (open === u) { setOpen(""); return; }
    setOpen(u); setLedger(null);
    try { const j = await (await fetch("/api/admin/shop-bot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "ledger", username: u }) })).json(); setLedger(j.success ? j.rows : []); } catch { setLedger([]); }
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
        <label className="block text-sm text-slate-200">
          <span className="mb-1 block font-bold">Bot store name (the title at the top of every bot message)</span>
          <input value={storeName} maxLength={30} onChange={(e) => setStoreName(e.target.value.replace(/[<>&]/g, ""))} placeholder={v?.brandName || "Your store name"} className={field} />
        </label>
        <div className="space-y-3 rounded-lg border border-slate-800 p-2">
          <div className="text-xs text-slate-400">Bot texts. Each box already holds the ready-made text. Edit it, or press Reset to go back to the default. <code>{"{price}"}</code> <code>{"{balance}"}</code> <code>{"{section}"}</code> are filled in automatically.</div>
          {([["welcome", "Welcome text (first screen)"], ["sections", "Sections screen"], ["products", "Product list screen"], ["reseller", "Reseller screen (price shows only here)"], ["topup", "Add balance screen"], ["profile", "Profile title"]] as [string, string][]).map(([k, label]) => (
            <div key={k}>
              <div className="mb-1 flex items-center justify-between text-xs text-slate-300"><span>{label}</span><button type="button" onClick={() => setTexts({ ...texts, [k]: v.defaults?.[k] ?? "" })} className="text-sky-300 underline">Reset to default</button></div>
              <textarea value={texts[k] ?? ""} onChange={(e) => setTexts({ ...texts, [k]: e.target.value })} rows={k === "profile" ? 1 : 5} maxLength={600} className={field} />
            </div>
          ))}
        </div>
        <input value={howto} onChange={(e) => setHowto(e.target.value)} placeholder="How to use link: YouTube or any https:// link (optional)" className={field} />
        <input value={support} onChange={(e) => setSupport(e.target.value)} placeholder="Support: @username or link (optional)" className={field} />
        <input value={channel} onChange={(e) => setChannel(e.target.value)} placeholder="Main channel: @username or link (optional)" className={field} />
        <input value={fileChannel} onChange={(e) => setFileChannel(e.target.value)} placeholder="File channel: @username or link (optional)" className={field} />
        <details className="rounded-lg border border-slate-800 p-2">
          <summary className="cursor-pointer text-sm text-slate-200">Button names (leave empty for the default)</summary>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {([["shop", "🛍 Store"], ["profile", "👤 Profile"], ["orders", "📦 My orders"], ["topup", "💳 Add balance"], ["reseller", "⭐ Become reseller"], ["vip", "👑 Upgrade to VIP seller"], ["support", "🆘 Support"], ["howto", "📘 How to use"], ["channel", "📢 Main channel"], ["files", "📁 File channel"], ["signin", "🔑 Sign in"], ["signout", "🚪 Sign out"], ["website", "🌐 Website"]] as [string, string][]).map(([k, d]) => (
              <input key={k} value={labels[k] || ""} maxLength={24} onChange={(e) => setLabels({ ...labels, [k]: e.target.value })} placeholder={d} className={field} />
            ))}
          </div>
        </details>

        <label className="flex items-start gap-2 text-sm text-slate-200 rounded-lg border border-slate-800 p-2">
          <input type="checkbox" className="mt-1" checked={website} onChange={(e) => setWebsite(e.target.checked)} />
          <span><b>Connect with website</b><br /><span className="text-xs text-slate-400">ON: customers sign in with their website account and the Website button shows. OFF: bot only. No sign in, no website link; every customer gets an account automatically from Telegram.</span></span>
        </label>

        <div className="rounded-lg border border-slate-800 p-2 text-sm text-slate-200">
          <div className="mb-1 font-bold">Button colour</div>
          <div className="flex flex-wrap gap-2">
            {([["", "Transparent"], ["primary", "Blue"], ["success", "Green"], ["danger", "Red"]] as [string, string][]).map(([k, n]) => (
              <button key={k} type="button" onClick={() => setColor(k)} className={`rounded-lg border px-3 py-1 text-xs ${color === k ? "border-indigo-400 bg-indigo-500/20 text-white" : "border-slate-700 text-slate-300"} ${k === "primary" ? "text-sky-300" : k === "success" ? "text-emerald-300" : k === "danger" ? "text-red-300" : ""}`}>{n}</button>
            ))}
          </div>
          <div className="mt-1 text-xs text-slate-400">Colour of your main menu buttons in the bot. Each bot can have its own colour.</div>
        </div>

        <details className="rounded-lg border border-slate-800 p-2">
          <summary className="cursor-pointer text-sm text-slate-200">Button order, colour and alignment</summary>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-300">
            <span>Buttons per row:</span>
            {([["", "Classic"], ["1", "1"], ["2", "2"], ["3", "3"]] as [string, string][]).map(([k, n]) => (
              <button key={k} type="button" onClick={() => setLayout(k)} className={`rounded-lg border px-3 py-1 ${layout === k ? "border-indigo-400 bg-indigo-500/20 text-white" : "border-slate-700"}`}>{n}</button>
            ))}
          </div>
          <div className="mt-2 space-y-1.5">
            {order.map((k, i) => { const d = ROWS.find(([x]) => x === k)?.[1] || k; return (
              <div key={k} className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/50 px-2 py-1.5">
                <div className="flex flex-col">
                  <button type="button" disabled={i === 0} onClick={() => move(k, -1)} aria-label="Move up" className="h-4 w-6 text-[10px] leading-none text-slate-300 disabled:opacity-30">▲</button>
                  <button type="button" disabled={i === order.length - 1} onClick={() => move(k, 1)} aria-label="Move down" className="h-4 w-6 text-[10px] leading-none text-slate-300 disabled:opacity-30">▼</button>
                </div>
                <span className="min-w-0 flex-1 truncate text-sm text-slate-200">{(labels[k] || d)}</span>
                <span className={`h-4 w-4 shrink-0 rounded ${dot[colors[k] ?? ""]}`} />
                <select value={colors[k] ?? ""} onChange={(e) => { const n = { ...colors }; if (e.target.value) n[k] = e.target.value; else delete n[k]; setColors(n); }} className="rounded-md border border-slate-700 bg-slate-950 px-1.5 py-1 text-xs text-slate-200">
                  <option value="">Default</option><option value="plain">Transparent</option><option value="primary">Blue</option><option value="success">Green</option><option value="danger">Red</option>
                </select>
              </div>
            ); })}
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 text-xs text-slate-400">
            <span>Use ▲ ▼ to move a button. Pick 1, 2 or 3 per row. &quot;Classic&quot; keeps the original look.</span>
            <button type="button" onClick={() => { setOrder(ROWS.map(([k]) => k)); setColors({}); setLayout(""); setTouched(false); }} className="shrink-0 rounded-md border border-slate-700 px-2 py-1 text-slate-200">Reset</button>
          </div>
        </details>
        <label className="flex items-start gap-2 text-sm text-slate-200 rounded-lg border border-amber-500/30 bg-amber-500/5 p-2">
          <input type="checkbox" className="mt-1" checked={maint} onChange={(e) => setMaint(e.target.checked)} />
          <span><b>Bot maintenance</b><br /><span className="text-xs text-slate-400">ON: every customer sees "Bot under maintenance, please wait" with your support username. Your website is not affected.</span></span>
        </label>
        <label className="flex items-center gap-2 text-sm text-slate-200"><input type="checkbox" checked={askPhone} onChange={(e) => setAskPhone(e.target.checked)} />Require customers to share their mobile number (verification)</label>

        <div className="space-y-1">
          <Check k="shop" label="Store (browse and buy)" />
          <Check k="orders" label="Purchase history (past keys)" />
          <Check k="topup" label="Add balance (your payment gateway, inside the bot)" />
          <Check k="reseller" label="Become reseller button" />
          <Check k="vip" label="Upgrade to VIP seller button (resellers only)" />
          <Check k="reset" label="Key reset (uses the main Sarif account, limited per customer)" hide={!v.isOwner} />
        </div>
        {f.vip && (
          <div className="flex items-center gap-2 text-sm text-slate-200">VIP seller upgrade price ₹
            <input value={vipPrice} onChange={(e) => setVipPrice(e.target.value.replace(/[^0-9]/g, ""))} className={`${field} w-28`} />
            <span className="text-xs text-slate-400">(paid from the reseller&apos;s wallet; the button shows only to resellers who are not VIP yet)</span>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-200">
          <label className="flex items-center gap-2"><input type="checkbox" checked={vipMinOn} onChange={(e) => setVipMinOn(e.target.checked)} />Minimum deposit for VIP sellers: ON</label>
          <span>₹</span><input value={vipMin} onChange={(e) => setVipMin(e.target.value.replace(/[^0-9]/g, ""))} className={`${field} w-28`} disabled={!vipMinOn} />
          <span className="text-xs text-slate-400">(VIP sellers cannot add less than this in the bot. Press Save bot control.)</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button type="button" disabled={busy} onClick={() => bulkRole("all_reseller", "Bot only: everyone gets RESELLER prices in the bot? (Website is not changed.)")} className="rounded-lg border border-emerald-500/40 px-3 py-1.5 font-semibold text-emerald-300 disabled:opacity-40">Make everyone reseller</button>
          <button type="button" disabled={busy} onClick={() => bulkRole("all_vip", "Bot only: everyone gets VIP prices in the bot? (Website is not changed.)")} className="rounded-lg border border-amber-500/40 px-3 py-1.5 font-semibold text-amber-300 disabled:opacity-40">Make everyone VVIP seller</button>
          <button type="button" disabled={busy} onClick={() => bulkRole("all_pvt", "Bot only: everyone gets PVT VVIP prices in the bot? (Website is not changed.)")} className="rounded-lg border border-fuchsia-500/40 px-3 py-1.5 font-semibold text-fuchsia-300 disabled:opacity-40">Make everyone PVT VVIP seller</button>
          {autoRole && <button type="button" disabled={busy} onClick={() => bulkRole("auto_off", "Turn off the automatic upgrade for new users?")} className="rounded-lg border border-red-500/40 px-3 py-1.5 font-semibold text-red-300 disabled:opacity-40">Turn OFF (back to normal)</button>}
          <span className="text-slate-400">{autoRole === "pvt" ? "ON (bot only): everyone has PVT VVIP prices in the bot." : autoRole === "vip" ? "ON (bot only): everyone has VIP prices in the bot." : autoRole === "reseller" ? "ON (bot only): everyone has reseller prices in the bot." : "OFF: every user keeps their normal role. The website is never changed by these buttons."}</span>
        </div>
        {f.reseller && (
          <div className="flex items-center gap-2 text-sm text-slate-200">Reseller upgrade price ₹
            <input value={price} onChange={(e) => setPrice(e.target.value.replace(/[^0-9]/g, ""))} className={`${field} w-28`} />
            <span className="text-xs text-slate-400">(same price as your website upgrade)</span>
          </div>
        )}
        <button disabled={busy} onClick={() => call({ action: "save", welcome: texts.welcome ?? welcome, texts, support, howto, channel, fileChannel, labels, maintenance: maint, buttonColor: color, storeName, vipPrice, vipMinOn, vipMin, colors, layout, order: touched || layout ? order : [], askPhone, website, features: f, upgradePrice: f.reseller ? price : undefined }, "Saved.")} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-40">Save bot control</button>
      </div>

      {(v.connected || v.botUsername) && (
        <button disabled={busy} onClick={() => confirm("Delete this bot? It stops working and all bot settings are removed.") && call({ action: "delete" }, "Bot deleted.")} className="rounded-lg border border-red-500/40 px-4 py-2 text-sm font-bold text-red-300">Delete bot</button>
      )}
      {msg && <div className={`rounded-lg border px-3 py-2 text-xs ${msg.ok ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-red-500/30 bg-red-500/10 text-red-300"}`}>{msg.text}</div>}

      <div className="space-y-2 rounded-xl border border-slate-800 p-3">
        <div className="text-sm font-bold text-white">Bot owner control in Telegram</div>
        <p className="text-xs text-slate-400">Link your own Telegram so <b>only you</b> see a 🛠 Admin control button inside the bot: turn maintenance on or off (same switch as here) and send announcements (text, photo, video, file or a forwarded message) to all bot users. Other customers never see it.</p>
        <div className="text-xs text-slate-300">Linked owner accounts: <b>{v.owners ?? 0}</b>{(v.owners ?? 0) > 0 && <button disabled={busy} onClick={() => confirm("Remove admin access from every linked Telegram account?") && call({ action: "owner_unlink" }, "Owner access removed.")} className="ml-3 text-red-300 underline">Unlink all</button>}</div>
        <button disabled={busy || !v.connected} onClick={async () => { const j = await (await fetch("/api/admin/shop-bot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "owner_code" }) })).json(); setCode(j.success ? j.code : ""); setMsg(j.success ? null : { ok: false, text: j.error || "Failed." }); }} className="rounded-lg bg-slate-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-40">Get my link code</button>
        {code && <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-2 text-sm text-emerald-200">Open your bot in Telegram and send:<br /><code className="text-base font-bold">/admin {code}</code><br /><span className="text-xs text-emerald-300/80">The code works once and expires in 10 minutes.</span></div>}
      </div>

      <div className="space-y-2 rounded-xl border border-slate-800 p-3">
        <div className="flex items-center justify-between">
          <div className="text-sm font-bold text-white">Bot products</div>
          <button onClick={loadGroups} className="text-xs text-sky-300 underline">{groups ? "Refresh" : "Load products"}</button>
        </div>
        <p className="text-xs text-slate-400">Hide a product from the bot only (your website keeps it). Emoji box: paste an emoji, or a Telegram custom emoji ID (numbers) to show it in front of the product button.</p>
        <div className="flex flex-wrap items-center gap-4 rounded-lg border border-slate-700 px-3 py-2 text-sm text-slate-200">
          <label className="flex items-center gap-2"><input type="checkbox" checked={!useBot} onChange={() => setUseBot(false)} />Use website price</label>
          <label className="flex items-center gap-2"><input type="checkbox" checked={useBot} onChange={() => setUseBot(true)} />Use bot customize price</label>
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-200"><input type="checkbox" checked={hideMaint} onChange={(e) => setHideMaint(e.target.checked)} />Hide products under maintenance from the bot (one click)</label>
        {groups && groups.length === 0 && <div className="text-xs text-slate-400">No products found.</div>}
        {groups && groups.map((g) => (
          <div key={g.category} className="space-y-1">
            <div className="mt-2 text-xs font-bold uppercase tracking-wide text-indigo-300">{g.label} ({g.products.length})</div>
            {g.products.map((p: any) => (
              <div key={p.name} className="rounded-lg border border-slate-800 p-2 text-xs text-slate-200">
                <div className={`font-bold ${hid.has(p.name) ? "text-slate-500 line-through" : ""}`}>{p.status === "MAINTENANCE" || mnt.has(p.name) ? "🔴 " : ""}{p.name}</div>
                <div className="mt-1 flex items-center gap-2">
                  <input value={emo[p.name] || ""} onChange={(e) => setEmo({ ...emo, [p.name]: e.target.value })} placeholder="emoji or emoji ID" className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white outline-none" />
                  <label className="flex shrink-0 items-center gap-1"><input type="checkbox" checked={hid.has(p.name)} onChange={(e) => { const n = new Set(hid); e.target.checked ? n.add(p.name) : n.delete(p.name); setHid(n); }} />Hide</label>
                </div>
                {(p.tiers || []).length > 0 && (
                  <div className="mt-2 space-y-1">
                    {p.tiers.map((t: any) => (
                      <div key={t.duration} className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate">{t.duration}</span>
                        <span className="shrink-0 text-slate-500">web ₹{t.web}</span>
                        {([["user", bp, setBp], ["reseller", rbp, setRbp], ["VIP", vbp, setVbp], ["PVT", pbp, setPbp]] as any[]).map(([lab, m, set]) => (
                          <input key={lab} value={m[`${p.name}|${t.duration}`] ?? ""} onChange={(e) => set({ ...m, [`${p.name}|${t.duration}`]: e.target.value.replace(/[^0-9.]/g, "") })} inputMode="decimal" placeholder={`${lab} ₹`} className="w-14 rounded-lg border border-slate-700 bg-slate-900 px-1 py-1 text-right text-xs text-white outline-none sm:w-[4.5rem]" />
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        ))}
        {groups && groups.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button type="button" onClick={() => { const all = groups.flatMap((g: any) => g.products.flatMap((p: any) => (p.tiers || []).map((t: any) => [`${p.name}|${t.duration}`, t] as [string, any]))); setBp(Object.fromEntries(all.map(([k, t]) => [k, String(t.web)]))); setRbp(Object.fromEntries(all.map(([k, t]) => [k, String(t.webR ?? t.web)]))); setVbp(Object.fromEntries(all.map(([k, t]) => [k, String(t.webV ?? t.webR ?? t.web)]))); setPbp(Object.fromEntries(all.map(([k, t]) => [k, String(t.webV ?? t.webR ?? t.web)]))); }} className="rounded-lg border border-slate-600 px-3 py-1.5 text-slate-200">Copy website price for all products</button>
            <button type="button" onClick={() => { setBp({}); setRbp({}); setVbp({}); setPbp({}); }} className="rounded-lg border border-slate-600 px-3 py-1.5 text-slate-200">Clear bot prices (follow the website)</button>
            <span className="text-slate-500">Boxes: user / reseller / VIP price in the bot. Empty box = website price for that group. Press Save bot products.</span>
          </div>
        )}
        {dirty && (
          <div className="fixed inset-x-3 bottom-3 z-50 mx-auto flex max-w-xl items-center justify-between gap-3 rounded-xl border border-amber-400/60 bg-slate-900/95 px-4 py-3 shadow-2xl backdrop-blur">
            <span className="text-xs font-semibold text-amber-300">Not saved yet! Your bot price changes are not live.</span>
            <button disabled={busy} onClick={saveProducts} className="shrink-0 rounded-lg bg-emerald-500 px-4 py-2 text-sm font-bold text-black disabled:opacity-40">Save now</button>
          </div>
        )}
        {groups && groups.length > 0 && <button disabled={busy} onClick={saveProducts} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-40">Save bot products</button>}
      </div>

      <div className="space-y-2 rounded-xl border border-slate-800 p-3">
        <div className="flex items-center justify-between">
          <div className="text-sm font-bold text-white">Bot users{users ? ` (${users.length})` : ""}</div>
          <button onClick={loadUsers} className="text-xs text-sky-300 underline">{users ? "Refresh" : "Load list"}</button>
        </div>
        <div className="flex gap-2">
          <input value={uq} onChange={(e) => setUq(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") loadUsers(); }} placeholder="Search username or @telegram" className={`${field} flex-1`} />
          <button onClick={loadUsers} className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-bold text-white">Search</button>
        </div>
        {users && users.length === 0 && <div className="text-xs text-slate-400">No bot user found.</div>}
        {users && users.length > 0 && (
          <div className="divide-y divide-slate-800 text-xs text-slate-200">
            {users.map((u) => (
              <div key={u.chat} className="py-1.5">
                <button onClick={() => showLedger(u.username)} className="flex w-full items-center justify-between text-left">
                  <span><b>{u.username}</b> <span className="text-slate-500">· {u.vip && u.role === "reseller" ? "👑 VIP reseller" : u.role}{u.botRole ? ` · bot: ${u.botRole}` : ""}{u.tg ? ` · @${u.tg}` : ""}{u.phone ? ` · ${u.phone}` : ""}</span></span>
                  <span className="font-bold text-emerald-300">₹{u.balance}</span>
                </button>
                {open === u.username && (
                  <div className="mt-1 rounded-lg bg-slate-900 p-2">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <input value={amt} onChange={(e) => setAmt(e.target.value.replace(/[^0-9.]/g, ""))} placeholder="₹ amount" className={`${field} w-28`} />
                      <button disabled={busy || !amt} onClick={() => userOp({ action: "wallet", op: "add", username: u.username, amount: amt }, u.username)} className="rounded bg-emerald-600 px-2 py-1 font-bold text-white disabled:opacity-40">Add</button>
                      <button disabled={busy || !amt} onClick={() => userOp({ action: "wallet", op: "remove", username: u.username, amount: amt }, u.username)} className="rounded bg-red-600 px-2 py-1 font-bold text-white disabled:opacity-40">Remove</button>
                      <label className="flex items-center gap-1">Bot role:
                        <select value={u.botRole || ""} disabled={busy} onChange={(e) => userOp({ action: "bot_role", username: u.username, role: e.target.value }, u.username)} className="rounded border border-slate-600 bg-slate-900 px-1 py-1 text-white">
                          <option value="">Follow default</option><option value="user">Customer</option><option value="reseller">Reseller</option><option value="vip">VIP seller</option><option value="pvt">PVT VVIP seller</option>
                        </select>
                      </label>
                      {(u.role === "user" || u.role === "reseller") && <button disabled={busy} onClick={() => userOp({ action: "role", username: u.username, role: u.role === "user" ? "reseller" : "user" }, u.username)} className="rounded bg-indigo-600 px-2 py-1 font-bold text-white">Make {u.role === "user" ? "reseller" : "customer"}</button>}
                    </div>
                    {!ledger ? <Loader2 className="h-4 w-4 animate-spin text-slate-400" /> : ledger.length === 0 ? <div className="text-slate-400">No ledger entries.</div> : ledger.map((r, i) => (
                      <div key={i} className="flex justify-between gap-2 border-b border-slate-800 py-1 last:border-0">
                        <span className="min-w-0 truncate">{r.description || r.type}<span className="block text-[10px] text-slate-500">{r.created_at ? new Date(r.created_at).toLocaleString("en-IN") : ""}</span></span>
                        <span className="shrink-0 text-right">{/^(debit|purchase)/i.test(r.type) ? "-" : "+"}₹{r.amount}<span className="block text-[10px] text-slate-500">bal ₹{r.balance_after}</span></span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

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
