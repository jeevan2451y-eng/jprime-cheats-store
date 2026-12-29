"use client";

import { useMemo, useState } from "react";
import { Trash2 } from "lucide-react";

type K = { id: number; product_name: string; duration: string; key_code: string };

/** Stock keys list with tick boxes: delete many at once, a whole product + duration, or just the duplicates. */
export default function StockList({ keys, total, onDeleteOne, onChanged }: { keys: K[]; total: number; onDeleteOne: (id: number) => void; onChanged: () => void }) {
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [group, setGroup] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const groups = useMemo(() => {
    const m = new Map<string, number>();
    for (const k of keys) { const g = `${k.product_name}\u0001${k.duration}`; m.set(g, (m.get(g) || 0) + 1); }
    return Array.from(m.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [keys]);
  const shownIds = keys.map((k) => k.id);

  function pickGroup(g: string) {
    setGroup(g);
    if (!g) return;
    const ids = keys.filter((k) => `${k.product_name}\u0001${k.duration}` === g).map((k) => k.id);
    setSel(new Set(ids));
    setMsg(`${ids.length} keys ticked.`);
  }
  function pickDuplicates() {
    const seen = new Set<string>(); const dup: number[] = [];
    for (const k of [...keys].sort((a, b) => a.id - b.id)) {
      const c = String(k.key_code).trim();
      if (seen.has(c)) dup.push(k.id); else seen.add(c);
    }
    setSel(new Set(dup)); setGroup("");
    setMsg(dup.length ? `${dup.length} duplicate keys ticked (the first copy of each is kept).` : "No duplicate keys found.");
  }
  function toggle(id: number) { setSel((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; }); }

  async function del() {
    const ids = Array.from(sel);
    if (!ids.length || busy) return;
    if (!confirm(`Delete ${ids.length} unused stock keys? This cannot be undone.`)) return;
    setBusy(true); setMsg("");
    try {
      let done = 0;
      for (let i = 0; i < ids.length; i += 500) {
        const r = await fetch("/api/admin/data", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "delete_stock_bulk", ids: ids.slice(i, i + 500) }), cache: "no-store" });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || j?.success === false) throw new Error(j?.error || "Could not delete.");
        done += Number(j.deleted ?? 0);
      }
      setMsg(`Deleted ${done} keys.`); setSel(new Set()); setGroup("");
      onChanged();
    } catch (e: any) { setMsg(e?.message || "Could not delete."); }
    setBusy(false);
  }
  async function copySel() {
    const text = keys.filter((k) => sel.has(k.id)).map((k) => k.key_code).join("\n");
    try { await navigator.clipboard.writeText(text); setMsg(`${sel.size} keys copied.`); } catch { setMsg("Copy not allowed here."); }
  }

  return (
    <div>
      <div className="mb-3 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <select value={group} onChange={(e) => pickGroup(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-xs text-slate-100">
            <option value="">Tick all of one product + duration...</option>
            {groups.map(([g, n]) => { const [p, d] = g.split("\u0001"); return <option key={g} value={g}>{p} · {d} ({n})</option>; })}
          </select>
          <button type="button" onClick={() => { setSel(new Set(shownIds)); setMsg(`${shownIds.length} keys ticked.`); }} className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100 cursor-pointer">Tick all shown</button>
          <button type="button" onClick={pickDuplicates} className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-100 cursor-pointer">Find duplicates</button>
          <button type="button" onClick={() => { setSel(new Set()); setGroup(""); setMsg(""); }} disabled={!sel.size} className="rounded-lg border border-slate-700 px-3 py-2 text-xs text-slate-300 disabled:opacity-40 cursor-pointer">Clear</button>
        </div>
        {sel.size > 0 && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2">
            <span className="text-xs font-bold text-rose-200">{sel.size} ticked</span>
            <button type="button" onClick={copySel} className="ml-auto rounded-lg border border-slate-600 px-3 py-1.5 text-xs font-semibold text-slate-100 cursor-pointer">Copy keys</button>
            <button type="button" onClick={del} disabled={busy} className="rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50 cursor-pointer">{busy ? "Deleting..." : `Delete ${sel.size} keys`}</button>
          </div>
        )}
        {msg && <p className="text-[11px] text-slate-300">{msg}</p>}
      </div>
      <div className="max-h-[420px] overflow-y-auto custom-scrollbar space-y-2.5">
        {total === 0 ? <p className="text-xs text-slate-500 py-6 text-center">No keys in stock.</p>
          : keys.length === 0 ? <p className="text-xs text-slate-500 py-6 text-center">No keys match your search.</p>
          : keys.map((key, index) => (
            <div key={key.id || index} className={`flex items-center gap-3 border rounded-xl px-4 py-3 ${sel.has(key.id) ? "border-rose-500/50 bg-rose-500/5" : "border-slate-800 bg-slate-950/50"}`}>
              <input type="checkbox" checked={sel.has(key.id)} onChange={() => toggle(key.id)} className="h-4 w-4 shrink-0 cursor-pointer" aria-label="Tick key" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-white truncate">{key.product_name}</p>
                <p className="text-[11px] text-slate-500">{key.duration}</p>
                <p className="text-[11px] text-slate-400 font-mono mt-1 truncate">{key.key_code}</p>
              </div>
              <button onClick={() => onDeleteOne(key.id)} className="text-slate-500 hover:text-rose-400 p-1.5 rounded-lg hover:bg-rose-500/10 transition-colors shrink-0 cursor-pointer"><Trash2 className="h-4 w-4" /></button>
            </div>
          ))}
      </div>
    </div>
  );
}
