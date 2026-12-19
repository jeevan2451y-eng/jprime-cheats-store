"use client";

import { useEffect, useState } from "react";

type Item = { key: string; product: string; duration: string; pid: number };
const pad = (n: number) => String(n).padStart(3, "0");

/** Edit the Product IDs that resellers use in the API (001, 002 ...). */
export default function ApiProductIds() {
  const [items, setItems] = useState<Item[]>([]);
  const [next, setNext] = useState(0);
  const [edit, setEdit] = useState<Record<string, string>>({});
  const [nextBox, setNextBox] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");

  async function call(body?: object) {
    setBusy(true); setMsg("");
    try {
      const j = await (await fetch("/api/admin/api-ids", body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { cache: "no-store" })).json();
      if (j.success) { setItems(j.items); setNext(j.next); setNextBox(String(j.next)); setEdit({}); if (body) setMsg("Saved."); } else setMsg(j.error || "Could not save.");
    } catch { setMsg("Network error."); }
    setBusy(false);
  }
  useEffect(() => { call(); }, []);
  const list = items.filter((i) => `${i.product} ${i.duration}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <details className="rounded-2xl border border-cyan-500/30 bg-cyan-500/5 p-4">
      <summary className="cursor-pointer text-sm font-bold text-white">API Product IDs (001, 002 ...) — edit what resellers use</summary>
      <div className="mt-3 space-y-3">
        <p className="text-xs text-slate-400">Resellers send this number as <b>product_id</b>. &quot;001&quot; and &quot;1&quot; are the same. If you change an ID, tell your resellers first: their old ID stops working.</p>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-300">Next new product gets ID</span>
          <input value={nextBox} onChange={(e) => setNextBox(e.target.value.replace(/\D/g, ""))} className="w-24 rounded border border-slate-700 bg-slate-950 px-2 py-1.5 text-white" inputMode="numeric" />
          <button type="button" disabled={busy || String(next) === nextBox} onClick={() => call({ action: "next", next: Number(nextBox) })} className="rounded bg-indigo-600 px-3 py-1.5 font-bold text-white disabled:opacity-40 cursor-pointer">Save</button>
          <button type="button" disabled={busy} onClick={() => { if (confirm("Renumber ALL products as 001, 002, 003 ...? Old IDs stop working. Tell resellers first.")) call({ action: "renumber" }); }} className="ml-auto rounded border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 font-bold text-amber-300 cursor-pointer">Renumber all 001, 002 ...</button>
        </div>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search product" className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white" />
        {msg && <p className="text-xs text-slate-200">{msg}</p>}
        <div className="max-h-[60vh] overflow-y-auto space-y-1.5">
          {list.map((i) => {
            const v = edit[i.key] ?? String(i.pid);
            const dirty = edit[i.key] !== undefined && Number(v) !== i.pid;
            return (
              <div key={i.key} className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-2">
                <span className="w-12 shrink-0 font-mono text-xs text-cyan-300">{pad(i.pid)}</span>
                <span className="min-w-0 flex-1 truncate text-xs text-slate-200">{i.product} · {i.duration}</span>
                <input value={v} onChange={(e) => setEdit({ ...edit, [i.key]: e.target.value.replace(/\D/g, "").slice(0, 6) })} inputMode="numeric" className="w-20 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white" />
                <button type="button" disabled={busy || !dirty} onClick={() => call({ action: "set", key: i.key, pid: Number(v) })} className="rounded bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white disabled:opacity-30 cursor-pointer">Save</button>
              </div>
            );
          })}
        </div>
      </div>
    </details>
  );
}
