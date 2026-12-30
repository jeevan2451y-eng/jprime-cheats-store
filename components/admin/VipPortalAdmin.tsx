"use client";

import { useEffect, useState } from "react";

/** Owner: private VIP website controls (link, "use the private website" switch, manual VIP account). */
export default function VipPortalAdmin() {
  const [host, setHost] = useState("");
  const [enforce, setEnforce] = useState(false);
  const [u, setU] = useState(""); const [p, setP] = useState("");
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);

  async function call(body?: object) {
    setBusy(true); setMsg("");
    try {
      const j = await (await fetch("/api/admin/vip-portal", body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" })).json();
      if (!j.success) setMsg(j.error || "Failed."); else { if (j.host) setHost(j.host); if (typeof j.enforce === "boolean") setEnforce(j.enforce); if (j.username) { setMsg(`VIP account "${j.username}" created. Send them: https://${j.host}`); setU(""); setP(""); } }
    } catch { setMsg("Network error."); }
    setBusy(false);
  }
  useEffect(() => { call(); }, []);
  if (!host) return null;
  return (
    <div className="mb-4 rounded-2xl border border-violet-500/30 bg-violet-500/5 p-4 space-y-3">
      <div>
        <h3 className="text-sm font-bold text-white">Private VIP website</h3>
        <p className="text-xs text-slate-400">Link: <b className="text-violet-300">https://{host}</b>. Same accounts, wallet and prices. Only VIP / private-price sellers and admins can sign in there, and nobody can sign up.</p>
      </div>
      <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 cursor-pointer">
        <span className="text-xs text-slate-200">VIP sellers must use the private website (main website shows &quot;use {host}&quot;)</span>
        <input type="checkbox" checked={enforce} disabled={busy} onChange={(e) => call({ action: "enforce", on: e.target.checked })} className="h-5 w-5 shrink-0" />
      </label>
      <p className="text-[11px] text-amber-300/80">Turn this ON only after you opened https://{host} and signed in once to test it.</p>
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <input value={u} onChange={(e) => setU(e.target.value)} placeholder="New VIP username" className="rounded border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
        <input value={p} onChange={(e) => setP(e.target.value)} placeholder="Password (8+ characters)" className="rounded border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
        <button type="button" disabled={busy || !u || !p} onClick={() => call({ action: "create", username: u.trim(), password: p })} className="rounded bg-violet-600 px-4 py-2 text-xs font-bold text-white disabled:opacity-40 cursor-pointer">Create VIP account</button>
      </div>
      {msg && <p className="text-xs text-slate-200 break-words">{msg}</p>}
    </div>
  );
}
