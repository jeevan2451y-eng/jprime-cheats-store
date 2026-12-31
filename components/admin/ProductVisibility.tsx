"use client";

import { useEffect, useMemo, useState } from "react";
import { Eye, EyeOff, Search } from "lucide-react";

type Hide = { users?: boolean; resellers?: boolean; vipweb?: boolean; bot?: boolean };
const post = (b: object) => fetch("/api/admin/visibility", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) }).then((r) => r.json());

/** Choose where each product is sold. Red = hidden there. */
export default function ProductVisibility({ isOwner }: { isOwner: boolean }) {
  const [products, setProducts] = useState<{ name: string; category: string }[]>([]);
  const [vis, setVis] = useState<Record<string, Hide>>({});
  const [q, setQ] = useState(""); const [pick, setPick] = useState<string[]>([]); const [flt, setFlt] = useState<"all" | "hidden">("all");
  const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const CH: { k: keyof Hide; label: string }[] = [{ k: "users", label: "Users (main web)" }, { k: "resellers", label: "Resellers (main web)" }, ...(isOwner ? [{ k: "vipweb" as const, label: "Private VIP web" }] : []), { k: "bot", label: "Telegram bot" }];

  useEffect(() => { fetch("/api/admin/visibility", { cache: "no-store" }).then((r) => r.json()).then((j) => { if (j.success) { setProducts(j.products); setVis(j.vis || {}); } else setMsg(j.error || "Failed."); }).catch(() => setMsg("Network error.")); }, []);
  async function apply(names: string[], hide: Hide) {
    setBusy(true); setMsg("");
    try { const j = await post({ names, hide }); if (j.success) { setVis(j.vis || {}); setMsg("Saved."); } else setMsg(j.error || "Failed."); } catch { setMsg("Network error."); }
    setBusy(false);
  }
  const shown = useMemo(() => products.filter((p) => p.name.toLowerCase().includes(q.toLowerCase()) && (flt === "all" || CH.some((c) => vis[p.name]?.[c.k]))), [products, q, flt, vis]); // eslint-disable-line
  const hiddenCount = products.filter((p) => CH.some((c) => vis[p.name]?.[c.k])).length;
  const onlyVip = (n: string) => ({ names: [n], hide: { users: true, resellers: true, bot: true, vipweb: false } });

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-2">
        <h3 className="text-sm font-bold text-white">Where is each product sold?</h3>
        <p className="text-xs text-slate-400">Tap a place to hide the product there (it turns red). Tap again to show it. Hidden products cannot be bought there, even with a direct link. The product, its price and stock stay safe. Example: to sell a new product only on the private VIP website, hide it from Users, Resellers and Bot, or tap <b>Only VIP web</b>.</p>
        <p className="text-[11px] text-slate-500">Main website product page: the &quot;Users&quot; switch hides it from the public store page. Resellers can still be blocked from buying it. The reseller API shows a product unless it is hidden from both Resellers and the private VIP web.</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-[200px] flex-1"><Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-500" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search product..." className="w-full rounded-xl border border-slate-800 bg-slate-950 py-2.5 pl-9 pr-3 text-xs text-white" /></div>
        {(["all", "hidden"] as const).map((f) => <button key={f} onClick={() => setFlt(f)} className={`rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer ${flt === f ? "border-violet-500 bg-violet-600 text-white" : "border-slate-800 bg-slate-900 text-slate-400"}`}>{f === "all" ? `All (${products.length})` : `Hidden somewhere (${hiddenCount})`}</button>)}
      </div>

      {pick.length > 0 && (
        <div className="sticky top-[120px] z-20 flex flex-wrap items-center gap-2 rounded-xl border border-violet-500/40 bg-slate-950/95 p-3 backdrop-blur">
          <span className="text-xs font-bold text-violet-200">{pick.length} selected</span>
          <button disabled={busy} onClick={() => apply(pick, { users: true, resellers: true, bot: true, vipweb: false })} className="rounded-lg bg-violet-600 px-3 py-1.5 text-[11px] font-bold text-white cursor-pointer">Only VIP web</button>
          <button disabled={busy} onClick={() => apply(pick, { users: false, resellers: false, bot: false, vipweb: false })} className="rounded-lg border border-slate-700 px-3 py-1.5 text-[11px] font-bold text-slate-200 cursor-pointer">Show everywhere</button>
          <button onClick={() => setPick([])} className="ml-auto text-[11px] text-slate-400 cursor-pointer">Clear</button>
        </div>
      )}
      {msg && <p className="text-xs text-slate-300">{msg}</p>}

      <div className="grid gap-3 md:grid-cols-2">
        {shown.map((p) => {
          const h = vis[p.name] || {}; const on = pick.includes(p.name);
          return (
            <div key={p.name} className={`rounded-2xl border p-3.5 space-y-2.5 ${on ? "border-violet-500 bg-violet-500/5" : "border-slate-800 bg-slate-900/60"}`}>
              <div className="flex items-center gap-2.5">
                <input type="checkbox" checked={on} onChange={() => setPick((c) => (on ? c.filter((x) => x !== p.name) : [...c, p.name]))} className="h-4 w-4 shrink-0" />
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-white">{p.name}</p><p className="text-[10px] uppercase tracking-wide text-slate-500">{p.category}</p></div>
                <button disabled={busy} onClick={() => { const o = onlyVip(p.name); apply(o.names, o.hide); }} className="shrink-0 rounded-lg border border-violet-500/40 px-2.5 py-1.5 text-[10px] font-bold text-violet-200 cursor-pointer">Only VIP web</button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {CH.map((c) => { const hid = h[c.k] === true; return (
                  <button key={c.k} disabled={busy} onClick={() => apply([p.name], { [c.k]: !hid })} className={`flex items-center justify-between gap-1.5 rounded-xl border px-2.5 py-2 text-left text-[11px] font-semibold cursor-pointer ${hid ? "border-rose-500/50 bg-rose-500/10 text-rose-300" : "border-emerald-500/30 bg-emerald-500/5 text-emerald-300"}`}>
                    <span className="truncate">{c.label}</span>{hid ? <EyeOff className="h-3.5 w-3.5 shrink-0" /> : <Eye className="h-3.5 w-3.5 shrink-0" />}
                  </button>); })}
              </div>
            </div>
          );
        })}
      </div>
      {!shown.length && <p className="py-8 text-center text-xs text-slate-500">No products found.</p>}
    </div>
  );
}
