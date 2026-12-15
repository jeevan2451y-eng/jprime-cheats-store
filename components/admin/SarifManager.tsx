"use client";

import { useEffect, useState } from "react";
import { KeyRound, Loader2, RefreshCw } from "lucide-react";

const field = "w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-indigo-500";

/** OWNER ONLY: Sarif team seller - balance and key reset (reset / details / pause / resume). */
export default function SarifManager() {
  const [v, setV] = useState<any>(null);
  const [apiId, setApiId] = useState("");
  const [key, setKey] = useState("");
  const [password, setPassword] = useState("");
  const [pub, setPub] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function load() {
    try { const j = await (await fetch("/api/admin/sarif", { cache: "no-store" })).json(); if (j.success) { setV(j); setPub(Object.fromEntries((j.publicItems ?? []).map((x: any) => [x.id, x.label]))); if (!apiId && j.reset?.apis?.[0]) setApiId(j.reset.apis[0].id); } } catch {}
  }
  useEffect(() => { load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  async function run(action: string) {
    setBusy(true); setMsg(null);
    try {
      const j = await (await fetch("/api/admin/sarif", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ api_id: apiId, key, action, password: password || undefined }) })).json();
      const extra = j.data && action === "details" ? " " + JSON.stringify(j.data).slice(0, 400) : "";
      setMsg(j.success ? { ok: true, text: `${j.message || "Done"}${extra}${j.used != null ? ` (used ${j.used}/${j.limit})` : ""}` } : { ok: false, text: j.error || "Failed." });
      if (j.success) load();
    } catch { setMsg({ ok: false, text: "Network error." }); }
    setBusy(false);
  }

  async function savePublic() {
    setBusy(true); setMsg(null);
    const items = Object.entries(pub).map(([id, label]) => ({ id, label }));
    try {
      const j = await (await fetch("/api/admin/sarif", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "public_save", items }) })).json();
      setMsg(j.success ? { ok: true, text: "Saved. Customers see only ticked products." } : { ok: false, text: j.error || "Failed." });
    } catch { setMsg({ ok: false, text: "Network error." }); }
    setBusy(false);
  }

  if (!v) return <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>;
  if (!v.connected) return <div className="max-w-xl rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-3 text-sm text-amber-300">Sarif is not connected. In Vercel add <b>SARIF_API_TOKEN</b> (your ldk_... token), then redeploy.</div>;
  const apis: any[] = v.reset?.apis ?? [];
  const sel = apis.find((a) => a.id === apiId);
  const actions: string[] = sel?.actions?.length ? sel.actions : ["reset"];
  return (
    <div className="space-y-4 max-w-xl">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-lg font-bold text-white"><KeyRound className="h-5 w-5 text-emerald-300" />Sarif team</h2>
        <button onClick={load} className="text-slate-400 hover:text-white"><RefreshCw className="h-4 w-4" /></button>
      </div>
      <div className="rounded-lg border border-slate-700 bg-slate-900/60 px-3 py-2 text-sm text-slate-200">
        {v.balance ? <>Balance: <b>{v.balance.amount} {v.balance.currency}</b> ({v.balance.username})</> : <span className="text-red-300">{v.balanceError}</span>}
      </div>
      <p className="text-xs text-slate-400">To sell a Sarif product: Products &rarr; choose supplier <b>sarif team</b> and paste its Product ID.</p>
      <h3 className="text-sm font-bold text-white">Key reset</h3>
      {!v.reset ? <div className="text-xs text-red-300">{v.resetError}</div> : (
        <>
          <div className="text-xs text-slate-400">Today: used {v.reset.used_today} of {v.reset.limit} &middot; left {v.reset.left_today} &middot; ok {v.reset.success_today} &middot; failed {v.reset.failed_today}{v.reset.refills_at ? ` · refills ${v.reset.refills_at}` : ""}</div>
          <select value={apiId} onChange={(e) => setApiId(e.target.value)} className={field}>{apis.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
          <input value={key} onChange={(e) => setKey(e.target.value)} placeholder="Customer key" className={field} />
          {sel?.requires_password && <input value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Password (required for this product)" className={field} />}
          <div className="flex flex-wrap gap-2">
            {actions.map((a) => <button key={a} disabled={busy || !apiId || !key.trim()} onClick={() => run(a)} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-40 capitalize">{busy ? "…" : a}</button>)}
          </div>
        </>
      )}
      <h3 className="text-sm font-bold text-white">Public key reset (website + bot)</h3>
      <p className="text-xs text-slate-400">Tick the products customers can reset. Edit the name customers see (supplier name is never shown). Page: /key-reset</p>
      <div className="space-y-2">
        {apis.filter((a) => !a.requires_password).map((a) => (
          <div key={a.id} className="flex items-center gap-2">
            <input type="checkbox" checked={a.id in pub} onChange={(e) => setPub((p) => { const n = { ...p }; if (e.target.checked) n[a.id] = a.name; else delete n[a.id]; return n; })} className="h-4 w-4" />
            <input disabled={!(a.id in pub)} value={pub[a.id] ?? a.name} onChange={(e) => setPub((p) => ({ ...p, [a.id]: e.target.value }))} className={field} />
          </div>
        ))}
        <button disabled={busy} onClick={savePublic} className="rounded-lg bg-emerald-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-40">Save public reset</button>
      </div>
      {msg && <div className={`rounded-lg border px-3 py-2 text-xs break-words ${msg.ok ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-red-500/30 bg-red-500/10 text-red-300"}`}>{msg.text}</div>}
    </div>
  );
}
