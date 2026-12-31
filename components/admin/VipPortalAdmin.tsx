"use client";

import { useEffect, useMemo, useState } from "react";
import { Crown, Globe, Users, Wallet, SlidersHorizontal, UserPlus, ShieldCheck, ShieldOff, Search } from "lucide-react";

type Member = { username: string; why: string; blocked: boolean; pvt: number };
type Sub = "overview" | "access" | "money" | "controls" | "accounts";
const post = (body: object) => fetch("/api/admin/vip-portal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json());
const SUBS: { id: Sub; label: string; icon: any }[] = [
  { id: "overview", label: "Overview", icon: Globe }, { id: "access", label: "Who has access", icon: Users }, { id: "money", label: "Dollar & deposit", icon: Wallet },
  { id: "controls", label: "Controls", icon: SlidersHorizontal }, { id: "accounts", label: "Create account", icon: UserPlus },
];
const box = "rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-3";
const inp = "rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500";
const Switch = ({ label, hint, v, set, busy }: { label: string; hint?: string; v: boolean; set: (b: boolean) => void; busy?: boolean }) => (
  <label className="flex items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/70 px-3.5 py-3 cursor-pointer"><span><span className="block text-xs font-semibold text-slate-100">{label}</span>{hint && <span className="block text-[11px] text-slate-500">{hint}</span>}</span><input type="checkbox" checked={v} disabled={busy} onChange={(e) => set(e.target.checked)} className="h-5 w-5 shrink-0" /></label>
);

/** Owner: the whole private VIP website, in five clear sections. */
export default function VipPortalAdmin() {
  const [sub, setSub] = useState<Sub>("overview");
  const [host, setHost] = useState("");
  const [enforce, setEnforce] = useState(true); const [usdOn, setUsdOn] = useState(true); const [usdRes, setUsdRes] = useState(false);
  const [rate, setRate] = useState("85"); const [face, setFace] = useState("");
  const [allRes, setAllRes] = useState(false); const [subsOn, setSubsOn] = useState(true); const [pause, setPause] = useState(false);
  const [notice, setNotice] = useState(""); const [title, setTitle] = useState(""); const [logo, setLogo] = useState("");
  const [members, setMembers] = useState<Member[]>([]); const [resellers, setResellers] = useState(0);
  const [q, setQ] = useState(""); const [flt, setFlt] = useState<"all" | "vip" | "pvt">("all"); const [addU, setAddU] = useState("");
  const [u, setU] = useState(""); const [p, setP] = useState("");
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);

  async function load() {
    try {
      const j = await (await fetch("/api/admin/vip-portal?items=1", { cache: "no-store" })).json();
      if (!j.success) { setMsg(j.error || "Failed."); return; }
      setHost(j.host); setEnforce(j.enforce); setUsdOn(j.usdOn); setUsdRes(j.usdReseller === true); setRate(String(j.rate)); setFace(j.faceRate > 0 ? String(j.faceRate) : "");
      setAllRes(j.allResellers === true); setSubsOn(j.allowSubs !== false); setPause(j.pause === true); setNotice(j.notice || ""); setTitle(j.title || ""); setLogo(j.logo || "");
      setMembers(j.members || []); setResellers(j.resellers || 0);
    } catch { setMsg("Network error."); }
  }
  useEffect(() => { load(); }, []);
  async function run(body: object, ok?: (j: any) => void) {
    setBusy(true); setMsg("");
    try { const j = await post(body); if (!j.success) setMsg(j.error || "Failed."); else ok?.(j); } catch { setMsg("Network error."); }
    setBusy(false);
  }
  const r = Number(rate) > 0 ? Number(rate) : 85;
  const active = members.filter((m) => !m.blocked).length; const blockedN = members.length - active;
  const shown = useMemo(() => members.filter((m) => m.username.toLowerCase().includes(q.toLowerCase()) && (flt === "all" || (flt === "pvt" ? m.pvt > 0 : m.why.includes("VIP list")))), [members, q, flt]);
  const pvtSellers = members.filter((m) => m.pvt > 0).length;
  if (!host) return <p className="text-xs text-slate-500">{msg || "Loading..."}</p>;

  const stat = (l: string, v: string, tone = "text-white") => <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3 text-center"><div className={`text-xl font-bold tabular-nums ${tone}`}>{v}</div><div className="text-[10px] uppercase tracking-wider text-slate-500">{l}</div></div>;
  return (
    <div className="space-y-4">
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {SUBS.map((x) => { const I = x.icon; return <button key={x.id} onClick={() => { setSub(x.id); setMsg(""); }} className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer ${sub === x.id ? "border-violet-500 bg-violet-600 text-white" : "border-slate-800 bg-slate-900 text-slate-400"}`}><I className="h-3.5 w-3.5" />{x.label}</button>; })}
      </div>

      {sub === "overview" && <>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">{stat("Real resellers", String(resellers))}{stat("On private web", String(active), "text-violet-300")}{stat("Private-price sellers", String(pvtSellers), "text-amber-300")}{stat("Blocked", String(blockedN), blockedN ? "text-rose-300" : "text-white")}{stat("Rate ₹ = $1", String(r), "text-emerald-300")}</div>
        <div className={box}>
          <h3 className="flex items-center gap-2 text-sm font-bold text-white"><Crown className="h-4 w-4 text-violet-400" />Private VIP website</h3>
          <p className="text-xs text-slate-400">Link: <b className="text-violet-300">https://{host}</b>. Same accounts, wallet and ₹ prices as the main website. Nobody can sign up there. Only sellers listed under &quot;Who has access&quot; (and admins) can sign in.</p>
          <Switch label="After login on the main website, VIP sellers see a box with the private website link" hint="Switch OFF if the private website has a problem." v={enforce} busy={busy} set={(b) => run({ action: "enforce", on: b }, (j) => setEnforce(j.enforce))} />
          <div className="grid gap-2 text-[11px] text-slate-400 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-800 p-2.5">Dollars for VIP sellers: <b className={usdOn ? "text-emerald-300" : "text-slate-300"}>{usdOn ? "ON ($)" : "OFF (₹)"}</b></div>
            <div className="rounded-lg border border-slate-800 p-2.5">Dollars for normal resellers: <b className={usdRes ? "text-emerald-300" : "text-slate-300"}>{usdRes ? "ON ($)" : "OFF (₹)"}</b></div>
            <div className="rounded-lg border border-slate-800 p-2.5">Normal resellers also on private web: <b>{allRes ? "Yes" : "No"}</b></div>
            <div className="rounded-lg border border-slate-800 p-2.5">Buying: <b className={pause ? "text-amber-300" : "text-emerald-300"}>{pause ? "Paused" : "Open"}</b> · Sub-sellers: <b>{subsOn ? "On" : "Off"}</b></div>
          </div>
        </div>
      </>}

      {sub === "access" && <div className={box}>
        <h3 className="text-sm font-bold text-white">Who has access ({active})</h3>
        <p className="text-xs text-slate-400">Only real reseller accounts are listed. Access comes from the VIP list, a private price, or when you add someone here. <b>Block</b> removes access without changing prices or roles.</p>
        <div className="flex flex-wrap gap-2">
          <div className="relative min-w-[180px] flex-1"><Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-500" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search seller..." className={inp + " w-full pl-8"} /></div>
          <input value={addU} onChange={(e) => setAddU(e.target.value)} placeholder="Add a seller by username" className={inp + " w-52"} />
          <button disabled={busy || !addU.trim()} onClick={() => run({ action: "access", username: addU.trim(), mode: "allow" }, () => { setAddU(""); setMsg("Added."); load(); })} className="rounded-lg bg-violet-600 px-3 py-2 text-xs font-bold text-white disabled:opacity-40 cursor-pointer">Add access</button>
        </div>
        <div className="flex gap-1.5">{([["all", `All (${members.length})`], ["vip", "VIP list"], ["pvt", `Private price (${pvtSellers})`]] as const).map(([id, l]) => <button key={id} onClick={() => setFlt(id)} className={`rounded-lg border px-3 py-1.5 text-[11px] font-semibold cursor-pointer ${flt === id ? "border-amber-500 bg-amber-500/15 text-amber-200" : "border-slate-800 text-slate-400"}`}>{l}</button>)}</div>
        <div className="max-h-[480px] overflow-y-auto rounded-xl border border-slate-800">
          {shown.map((m) => <div key={m.username} className="flex items-center gap-3 border-t border-slate-800 px-3 py-2.5 first:border-0">
            <div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-slate-100">{m.username}</p><p className="text-[10px] text-slate-500">{m.why}</p></div>
            {m.pvt > 0 && <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">{m.pvt} private price{m.pvt === 1 ? "" : "s"}</span>}
            {m.blocked ? <span className="rounded bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-300">BLOCKED</span> : <span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-300">ACCESS</span>}
            {m.blocked
              ? <button disabled={busy} onClick={() => run({ action: "access", username: m.username, mode: "clear" }, load)} className="flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 cursor-pointer"><ShieldCheck className="h-3.5 w-3.5" />Unblock</button>
              : <button disabled={busy} onClick={() => run({ action: "access", username: m.username, mode: "block" }, load)} className="flex items-center gap-1 rounded-lg border border-rose-500/40 px-2.5 py-1.5 text-[11px] font-semibold text-rose-300 cursor-pointer"><ShieldOff className="h-3.5 w-3.5" />Block</button>}
          </div>)}
          {!shown.length && <p className="p-4 text-center text-xs text-slate-500">No sellers found.</p>}
        </div>
        {msg && <p className="text-xs text-slate-300">{msg}</p>}
      </div>}

      {sub === "money" && <div className={box}>
        <h3 className="text-sm font-bold text-white">Dollar &amp; deposit</h3>
        <p className="text-xs text-slate-400">You only set prices in rupees (₹), as always. The private website turns every ₹ amount into dollars automatically: dollars = ₹ ÷ rate. Example: a ₹15 key is ${(15 / r).toFixed(2)} at ₹{r} = $1. Rupee prices, balances and billing never change.</p>
        <Switch label="VIP sellers see dollars ($)" hint="OFF = they see rupees" v={usdOn} busy={busy} set={(b) => { setUsdOn(b); run({ action: "usd_cfg", on: b, rate, faceRate: face }); }} />
        <Switch label="Normal resellers see dollars ($)" hint="OFF = they see rupees" v={usdRes} set={setUsdRes} />
        <div className="flex flex-wrap items-center gap-2"><span className="text-xs text-slate-300">Rate: ₹</span><input value={rate} onChange={(e) => setRate(e.target.value.replace(/[^0-9.]/g, ""))} inputMode="decimal" className={inp + " w-24"} /><span className="text-xs text-slate-300">= $1</span></div>
        <div className="flex flex-wrap items-center gap-2"><span className="text-xs text-slate-300">Deposit page: &quot;Pay $1&quot; costs ₹</span><input value={face} onChange={(e) => setFace(e.target.value.replace(/[^0-9.]/g, ""))} placeholder={rate} inputMode="decimal" className={inp + " w-24"} /><span className="text-[11px] text-slate-500">(empty = same as rate)</span></div>
        {Number(face) > 0 && <p className="text-xs text-emerald-300">Deposit page shows: Pay $1 (₹{face}) → Get ${(Number(face) / r).toFixed(2)}{Number(face) > r ? ` (+${Math.round((Number(face) / r - 1) * 100)}%)` : ""}. For ₹100 = $4 set rate 25 and this to 100.</p>}
        <button disabled={busy} onClick={() => run({ action: "usd_cfg", on: usdOn, rate, faceRate: face }, () => run({ action: "settings", usdReseller: usdRes, title, logo, allResellers: allRes, allowSubs: subsOn, pause, notice }, () => { setMsg("Saved."); load(); }))} className="rounded-lg bg-violet-600 px-5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-40">Save</button>
        {msg && <p className="text-xs text-slate-300">{msg}</p>}
      </div>}

      {sub === "controls" && <div className={box}>
        <h3 className="text-sm font-bold text-white">Controls</h3>
        <Switch label="Normal resellers must also use the private website" hint="OFF = only VIP / private-price sellers and sellers you add" v={allRes} set={setAllRes} />
        <Switch label="VIP sellers can create sub-sellers" hint="Their price = own price + markup" v={subsOn} set={setSubsOn} />
        <Switch label="Pause buying on the private website" hint="Shows a message. The main website is not affected." v={pause} set={setPause} />
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} placeholder="Browser tab title" className={inp + " w-full"} />
        <input value={logo} onChange={(e) => setLogo(e.target.value)} placeholder="Tab logo: https:// image link (square png, optional)" className={inp + " w-full"} />
        <input value={notice} onChange={(e) => setNotice(e.target.value)} maxLength={300} placeholder="Notice shown on top of the private website (optional)" className={inp + " w-full"} />
        <button disabled={busy} onClick={() => run({ action: "settings", usdReseller: usdRes, title, logo, allResellers: allRes, allowSubs: subsOn, pause, notice }, () => { setMsg("Saved."); load(); })} className="rounded-lg bg-violet-600 px-5 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-40">Save controls</button>
        {msg && <p className="text-xs text-slate-300">{msg}</p>}
      </div>}

      {sub === "accounts" && <div className={box}>
        <h3 className="text-sm font-bold text-white">Create VIP seller account</h3>
        <p className="text-xs text-slate-400">Only you can create these. Send the details to the seller in DM. They sign in at https://{host}. Change the password later from Users.</p>
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <input value={u} onChange={(e) => setU(e.target.value)} placeholder="Username" className={inp} />
          <input value={p} onChange={(e) => setP(e.target.value)} placeholder="Password (8+ characters)" className={inp} />
          <button disabled={busy || !u || !p} onClick={() => run({ action: "create", username: u.trim(), password: p }, (j) => { setMsg(`Done. Send this to the seller:\nWebsite: https://${j.host}\nUsername: ${j.username}\nPassword: ${p}`); setU(""); setP(""); load(); })} className="rounded-lg bg-violet-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-40 cursor-pointer">Create</button>
        </div>
        {msg && <pre className="whitespace-pre-wrap break-words font-sans text-xs text-slate-200">{msg}</pre>}
      </div>}
    </div>
  );
}
