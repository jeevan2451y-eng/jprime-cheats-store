"use client";

import { useEffect, useMemo, useState } from "react";

type Row = { key: string; product: string; duration: string; pid: number; inr: number; custom: boolean };
const post = (body: object) => fetch("/api/admin/vip-portal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());

/** Owner: everything for the private VIP website in one tab. */
export default function VipPortalAdmin() {
  const [host, setHost] = useState("");
  const [enforce, setEnforce] = useState(true);
  const [usdOn, setUsdOn] = useState(true);
  const [rate, setRate] = useState("85");
  const [allRes, setAllRes] = useState(false); const [subsOn, setSubsOn] = useState(true); const [pause, setPause] = useState(false); const [notice, setNotice] = useState(""); const [usdRes, setUsdRes] = useState(false); const [title, setTitle] = useState(""); const [logo, setLogo] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [q, setQ] = useState("");
  const [u, setU] = useState(""); const [p, setP] = useState("");
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const j = await (await fetch("/api/admin/vip-portal?items=1", { cache: "no-store" })).json();
      if (!j.success) { setMsg(j.error || "Failed."); return; }
      setHost(j.host); setEnforce(j.enforce); setUsdOn(j.usdOn); setRate(String(j.rate)); setAllRes(j.allResellers === true); setSubsOn(j.allowSubs !== false); setPause(j.pause === true); setNotice(j.notice || ""); setUsdRes(j.usdReseller === true); setTitle(j.title || ""); setLogo(j.logo || ""); setRows(j.items || []); setDraft({});
    } catch { setMsg("Network error."); }
  }
  useEffect(() => { load(); }, []);

  async function run(body: object, ok?: (j: any) => void) {
    setBusy(true); setMsg("");
    try { const j = await post(body); if (!j.success) setMsg(j.error || "Failed."); else ok?.(j); } catch { setMsg("Network error."); }
    setBusy(false);
  }
  const r = Number(rate) > 0 ? Number(rate) : 85;
  const usd = (inr: number) => (inr / r).toFixed(2);
  const shown = useMemo(() => rows.filter((x) => `${x.product} ${x.duration} ${x.pid}`.toLowerCase().includes(q.toLowerCase())), [rows, q]);
  const changed = Object.keys(draft);

  if (!host) return <p className="text-xs text-slate-500">{msg || "Loading..."}</p>;
  const box = "rounded-2xl border border-violet-500/30 bg-violet-500/5 p-4 space-y-3";
  const inp = "rounded border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white";
  return (
    <div className="space-y-4">
      <div className={box}>
        <h3 className="text-sm font-bold text-white">Private VIP website</h3>
        <p className="text-xs text-slate-400">Link: <b className="text-violet-300">https://{host}</b>. Same accounts, wallet and prices as the main website. Only VIP / private-price sellers and admins can sign in. Nobody can sign up there. Normal resellers keep using the main website.</p>
        <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 cursor-pointer">
          <span className="text-xs text-slate-200">After login on the main website, VIP sellers see a box with the private website link</span>
          <input type="checkbox" checked={enforce} disabled={busy} onChange={(e) => run({ action: "enforce", on: e.target.checked }, (j) => setEnforce(j.enforce))} className="h-5 w-5 shrink-0" />
        </label>
        <p className="text-[11px] text-slate-500">Switch OFF if the private website has a problem and VIP sellers must use the main website again.</p>
      </div>

      <div className={box}>
        <h3 className="text-sm font-bold text-white">Controls</h3>
        {([
          ["Normal resellers see dollars ($) on the private website (OFF = rupees ₹)", usdRes, setUsdRes],
          ["Normal resellers must also use the private website (OFF = only VIP / private-price sellers)", allRes, setAllRes],
          ["VIP sellers can create sub-sellers (their price = own price + markup)", subsOn, setSubsOn],
          ["Pause buying on the private website (shows a message, main website is not affected)", pause, setPause],
        ] as [string, boolean, (v: boolean) => void][]).map(([t, v, set]) => (
          <label key={t} className="flex items-center justify-between gap-3 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 cursor-pointer"><span className="text-xs text-slate-200">{t}</span><input type="checkbox" checked={v} onChange={(e) => set(e.target.checked)} className="h-5 w-5 shrink-0" /></label>
        ))}
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="Browser tab title (e.g. VIP Seller Panel)" className={inp + " w-full"} />
        <input value={logo} onChange={(e) => setLogo(e.target.value)} placeholder="Tab logo: https:// image link (square png, optional)" className={inp + " w-full"} />
        <input value={notice} onChange={(e) => setNotice(e.target.value)} maxLength={300} placeholder="Notice shown on top of the private website (optional)" className={inp + " w-full"} />
        <button type="button" disabled={busy} onClick={() => run({ action: "settings", usdReseller: usdRes, title, logo, allResellers: allRes, allowSubs: subsOn, pause, notice }, () => setMsg("Controls saved."))} className="rounded bg-violet-600 px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-40">Save controls</button>
      </div>

      <div className={box}>
        <h3 className="text-sm font-bold text-white">Create VIP seller account</h3>
        <p className="text-xs text-slate-400">Only you can create these. Give the username and password to the seller in DM. They sign in at https://{host}. Change the password later from Users.</p>
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <input value={u} onChange={(e) => setU(e.target.value)} placeholder="Username" className={inp} />
          <input value={p} onChange={(e) => setP(e.target.value)} placeholder="Password (8+ characters)" className={inp} />
          <button type="button" disabled={busy || !u || !p} onClick={() => run({ action: "create", username: u.trim(), password: p }, (j) => { setMsg(`Done. Send this to the seller:\nWebsite: https://${j.host}\nUsername: ${j.username}\nPassword: ${p}`); setU(""); setP(""); })} className="rounded bg-violet-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-40 cursor-pointer">Create</button>
        </div>
        {msg && <pre className="whitespace-pre-wrap break-words text-xs text-slate-200 font-sans">{msg}</pre>}
      </div>

      <div className={box}>
        <h3 className="text-sm font-bold text-white">Dollar prices ($)</h3>
        <p className="text-xs text-slate-400">The private website can show everything in dollars. Wallet money stays in rupees: a seller who adds ₹{r * 10} sees ${(10).toFixed(2)}. Set how many rupees make 1 dollar, then (optional) set a dollar price per product below. It becomes the common VIP price (dollars × rate), so billing is always correct. Private prices given to one seller still win.</p>
        <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 cursor-pointer">
          <span className="text-xs text-slate-200">VIP sellers see dollars ($) on the private website (OFF = rupees ₹)</span>
          <input type="checkbox" checked={usdOn} disabled={busy} onChange={(e) => { setUsdOn(e.target.checked); run({ action: "usd_cfg", on: e.target.checked, rate }); }} className="h-5 w-5 shrink-0" />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-300">₹</span>
          <input value={rate} onChange={(e) => setRate(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" className={inp + " w-24"} />
          <span className="text-xs text-slate-300">= $1</span>
          <button type="button" disabled={busy} onClick={() => run({ action: "usd_cfg", on: usdOn, rate }, () => { setMsg("Rate saved."); load(); })} className="rounded bg-violet-600 px-3 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-40">Save rate</button>
        </div>
        <p className="text-[11px] text-amber-300/80">Changing the rate does not change rupee prices already saved. It only changes how they show in dollars and how new dollar prices convert.</p>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search product..." className={inp + " flex-1 min-w-[160px]"} />
          <button type="button" disabled={busy || !changed.length} onClick={() => run({ action: "usd_set", prices: Object.fromEntries(changed.map((k) => [k, draft[k].trim() === "" ? null : draft[k]])) }, (j) => { setMsg(`Saved ${j.saved} dollar price(s).`); load(); })} className="rounded bg-emerald-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-40 cursor-pointer">Save {changed.length || ""} changes</button>
        </div>
        <div className="max-h-[520px] overflow-y-auto rounded-lg border border-slate-800">
          <div className="grid grid-cols-[1fr_70px_90px] gap-2 px-3 py-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500 sticky top-0 bg-slate-900">
            <span>Product · duration</span><span className="text-right">VIP ₹</span><span className="text-right text-emerald-400">Price $</span>
          </div>
          {shown.map((x) => (
            <div key={x.key} className="grid grid-cols-[1fr_70px_90px] items-center gap-2 border-t border-slate-800 px-3 py-2">
              <div className="min-w-0"><p className="truncate text-xs text-slate-200">{x.product}</p><p className="text-[10px] text-slate-500">{x.duration} · ID {x.pid}{x.custom ? " · custom" : ""}</p></div>
              <span className="text-right text-xs text-slate-400">₹{x.inr}</span>
              <input inputMode="decimal" placeholder={usd(x.inr)} value={draft[x.key] ?? ""} onChange={(e) => setDraft((d) => ({ ...d, [x.key]: e.target.value.replace(",", ".").replace(/[^0-9.]/g, "") }))} className="w-full rounded border border-emerald-500/30 bg-slate-950 px-2 py-1.5 text-right text-xs text-emerald-200 placeholder-slate-600" />
            </div>
          ))}
        </div>
        <p className="text-[11px] text-slate-500">Grey number = current price in dollars. Type a new dollar price to change it. Leave a box untouched to keep it. To remove a custom price, type something, clear the box, then save.</p>
      </div>
    </div>
  );
}
