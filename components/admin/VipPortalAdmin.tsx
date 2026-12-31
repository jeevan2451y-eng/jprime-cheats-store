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
  const [face, setFace] = useState(""); const [members, setMembers] = useState<{ username: string; why: string }[]>([]);
  const [u, setU] = useState(""); const [p, setP] = useState("");
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const j = await (await fetch("/api/admin/vip-portal?items=1", { cache: "no-store" })).json();
      if (!j.success) { setMsg(j.error || "Failed."); return; }
      setHost(j.host); setEnforce(j.enforce); setUsdOn(j.usdOn); setRate(String(j.rate)); setAllRes(j.allResellers === true); setSubsOn(j.allowSubs !== false); setPause(j.pause === true); setNotice(j.notice || ""); setUsdRes(j.usdReseller === true); setTitle(j.title || ""); setLogo(j.logo || ""); setMembers(j.members || []); setFace(j.faceRate > 0 ? String(j.faceRate) : "");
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
        <p className="text-xs text-slate-400">You only set prices in rupees (₹), as always. The private website turns every ₹ amount into dollars automatically: dollars = ₹ ÷ rate. Example: a ₹15 key is ${(15 / r).toFixed(2)} at ₹{r} = $1. Change the rate and every dollar amount updates by itself. Rupee prices, balances and billing never change.</p>
        <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 cursor-pointer">
          <span className="text-xs text-slate-200">VIP sellers see dollars ($) on the private website (OFF = rupees ₹)</span>
          <input type="checkbox" checked={usdOn} disabled={busy} onChange={(e) => { setUsdOn(e.target.checked); run({ action: "usd_cfg", on: e.target.checked, rate, faceRate: face }); }} className="h-5 w-5 shrink-0" />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-300">₹</span>
          <input value={rate} onChange={(e) => setRate(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" className={inp + " w-24"} />
          <span className="text-xs text-slate-300">= $1</span>
          <button type="button" disabled={busy} onClick={() => run({ action: "usd_cfg", on: usdOn, rate, faceRate: face }, () => { setMsg("Saved."); load(); })} className="rounded bg-violet-600 px-3 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-40">Save rate</button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-300">Deposit page: &quot;Pay $1&quot; costs ₹</span>
          <input value={face} onChange={(e) => setFace(e.target.value.replace(/[^0-9.]/g, ""))} placeholder={rate} inputMode="decimal" className={inp + " w-24"} />
          <span className="text-xs text-slate-400">(empty = same as rate)</span>
        </div>
        {Number(face) > 0 && Number(rate) > 0 && <p className="text-xs text-emerald-300">Deposit page shows: Pay $1 (₹{face}) → Get ${(Number(face) / Number(rate)).toFixed(2)}{Number(face) > Number(rate) ? ` (+${Math.round((Number(face) / Number(rate) - 1) * 100)}%)` : ""}. Example for ₹100 = $4: set rate 25 and this to 100. Every dollar amount in the portal follows the rate, so prices and balances stay matched.</p>}
        <p className="text-[11px] text-slate-500">Changing the rate only changes how amounts look in dollars. Nobody gains or loses money.</p>

      </div>
      <div className={box}>
        <h3 className="text-sm font-bold text-white">Who can use the private website ({members.length})</h3>
        <p className="text-xs text-slate-400">Sellers in the VIP list or with a private price. To remove someone, take them out of the VIP list or delete their private prices (VIP Prices tab).</p>
        <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-800">{members.map((m) => <div key={m.username} className="flex justify-between border-t border-slate-800 px-3 py-1.5 text-xs first:border-0"><span className="text-slate-200">{m.username}</span><span className="text-slate-500">{m.why}</span></div>)}</div>
      </div>
    </div>
  );
}
