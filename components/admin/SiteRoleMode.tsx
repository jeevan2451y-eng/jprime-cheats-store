"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";

type S = { mode: "" | "reseller" | "vip"; newToo: boolean; count: number };

/** Website: make everyone reseller / VIP seller (virtual, real roles never change). */
export default function SiteRoleMode() {
  const [s, setS] = useState<S | null>(null);
  const [newToo, setNewToo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    (async () => {
      try { const j = await (await fetch("/api/admin/site-mode", { cache: "no-store" })).json(); if (j.success) { setS(j); setNewToo(j.newToo === true); } } catch {}
    })();
  }, []);

  async function call(body: object, ok: string) {
    if (busy) return;
    setBusy(true); setMsg("");
    try {
      const j = await (await fetch("/api/admin/site-mode", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json();
      if (j.success) { setS(j); setNewToo(j.newToo === true); setMsg(ok); } else setMsg(j.error || "Could not save.");
    } catch { setMsg("Network error."); }
    setBusy(false);
  }
  if (!s) return null;
  const label = s.mode === "vip" ? "VIP seller" : "reseller";
  return (
    <div className="rounded-2xl border border-fuchsia-500/30 bg-fuchsia-500/5 p-4 space-y-3">
      <div>
        <h3 className="text-sm font-bold text-white">Website roles for everyone</h3>
        <p className="text-xs text-slate-400">Temporary. Real, paid and admin-given roles are never changed, so &quot;Back to normal&quot; restores everybody.</p>
      </div>
      <div className="text-xs font-semibold text-slate-200">
        Now: {s.mode ? <span className="text-emerald-300">everyone is {label} {s.newToo ? "(new users too)" : `(${s.count} current users only)`}</span> : <span className="text-slate-400">normal</span>}
      </div>
      <label className="flex items-center justify-between gap-3 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 cursor-pointer">
        <span className="text-xs text-slate-200 min-w-0">Auto-upgrade new users too (after they sign up)</span>
        <input type="checkbox" checked={newToo} onChange={(e) => { setNewToo(e.target.checked); if (s.mode) call({ action: "set", mode: s.mode, newToo: e.target.checked }, "Saved."); }} className="h-5 w-5 shrink-0" />
      </label>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button type="button" disabled={busy} onClick={() => call({ action: "set", mode: "reseller", newToo }, "Everyone is reseller now.")} className={`rounded-lg px-3 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-50 ${s.mode === "reseller" ? "bg-emerald-600 text-white" : "bg-slate-800 text-slate-100 border border-slate-600"}`}>Make everyone reseller</button>
        <button type="button" disabled={busy} onClick={() => call({ action: "set", mode: "vip", newToo }, "Everyone is VIP seller now.")} className={`rounded-lg px-3 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-50 ${s.mode === "vip" ? "bg-emerald-600 text-white" : "bg-slate-800 text-slate-100 border border-slate-600"}`}>Make everyone VIP seller</button>
      </div>
      <button type="button" disabled={busy || !s.mode} onClick={() => call({ action: "off" }, "Back to normal. Everyone has their real role again.")} className="w-full rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2.5 text-xs font-bold text-amber-300 cursor-pointer disabled:opacity-40">{busy ? <Loader2 className="inline h-4 w-4 animate-spin" /> : "Back to normal"}</button>
      {msg && <p className="text-xs text-slate-300">{msg}</p>}
    </div>
  );
}
