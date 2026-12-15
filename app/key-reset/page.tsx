"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { KeyRound, Loader2 } from "lucide-react";

const field = "w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-3 text-sm text-white outline-none focus:border-violet-500";

export default function KeyResetPage() {
  const [items, setItems] = useState<{ id: string; label: string }[] | null>(null);
  const [id, setId] = useState("");
  const [key, setKey] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/key-reset", { cache: "no-store" }).then((r) => r.json()).then((j) => { const a = j.items ?? []; setItems(a); if (a[0]) setId(a[0].id); }).catch(() => setItems([]));
  }, []);

  async function go() {
    setBusy(true); setMsg(null);
    try {
      const j = await (await fetch("/api/key-reset", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ api_id: id, key }) })).json();
      setMsg(j.success ? { ok: true, text: j.message || "Key reset done." } : { ok: false, text: j.error || "Failed." });
      if (j.success) setKey("");
    } catch { setMsg({ ok: false, text: "Network error." }); }
    setBusy(false);
  }

  return (
    <main className="min-h-screen bg-slate-950 px-4 py-10">
      <div className="mx-auto max-w-md space-y-4 rounded-2xl border border-slate-800 bg-slate-900/60 p-5">
        <h1 className="flex items-center gap-2 text-xl font-bold text-white"><KeyRound className="h-5 w-5 text-violet-300" />Key reset</h1>
        {items === null ? <div className="flex justify-center py-6"><Loader2 className="h-6 w-6 animate-spin text-slate-400" /></div>
          : items.length === 0 ? <p className="text-sm text-slate-400">Key reset is not available right now.</p> : (
            <>
              <select value={id} onChange={(e) => setId(e.target.value)} className={field}>{items.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}</select>
              <input value={key} onChange={(e) => setKey(e.target.value)} placeholder="Enter your key" className={field} />
              <button disabled={busy || !key.trim()} onClick={go} className="w-full rounded-lg bg-violet-600 py-3 text-sm font-bold text-white disabled:opacity-40">{busy ? "Please wait..." : "Reset key"}</button>
            </>
          )}
        {msg && <div className={`rounded-lg border px-3 py-2 text-sm break-words ${msg.ok ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-red-500/30 bg-red-500/10 text-red-300"}`}>{msg.text}</div>}
        <Link href="/" className="block text-center text-xs text-slate-400 hover:text-white">&lsaquo; Back to store</Link>
      </div>
    </main>
  );
}
