"use client";

import { useEffect, useMemo, useState } from "react";
import { Crown, Eraser, Loader2, Percent, Search, Trash2, UserMinus, Users, Wand2 } from "lucide-react";

type Tier = { duration: string; reseller: number };
type Prod = { name: string; tiers: Tier[] };
const num = (v: unknown) => { const n = parseFloat(String(v ?? "").replace(",", ".").replace(/[^0-9.]/g, "")); return Number.isFinite(n) ? n : 0; };
const money = (n: number) => String(Math.round((n + Number.EPSILON) * 100) / 100);
const dec = (v: string) => v.replace(",", ".").replace(/[^0-9.]/g, "");

async function call(path: string, body?: unknown) {
  const res = await fetch(path, body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || j?.success === false) throw new Error(j?.error || "Request failed.");
  return j;
}

/** VIP hub: who is VIP, one-click VIP prices for every product, and a summary. Exact prices per product are in the Pricing tab; one seller's special prices are in the section below. */
export default function VipRoleManager({ resellers }: { resellers: { username: string; email?: string }[] }) {
  const [users, setUsers] = useState<string[]>([]);
  const [prices, setPrices] = useState<Record<string, number>>({});
  const [products, setProducts] = useState<Prod[]>([]);
  const [q, setQ] = useState("");
  const [only, setOnly] = useState<"all" | "vip" | "normal">("all");
  const [privUsers, setPrivUsers] = useState<string[]>([]);
  const [prod, setProd] = useState("");
  const [privDraft, setPrivDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [rec, setRec] = useState<any[] | null>(null);
  const [recOn, setRecOn] = useState<Record<string, boolean>>({});
  const [promoteText, setPromoteText] = useState("");
  const [added, setAdded] = useState<string[]>([]);
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [gone, setGone] = useState<Record<string, boolean>>({}); // resellers just turned into normal users
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    call("/api/admin/vip-role").then((j) => { setUsers(j.users || []); setPrices(j.prices || {}); setPrivUsers(j.privateUsers || []); }).catch((e) => setMsg({ ok: false, text: e.message }));
    call("/api/admin/catalog").then((j) => {
      setProducts((j.products || []).map((r: any) => ({ name: String(r?.data?.name || r?.name || ""), tiers: Array.isArray(r?.data?.prices) ? r.data.prices.map((t: any) => ({ duration: String(t?.duration || ""), reseller: num(t?.resellerPrice) })) : [] })).filter((p: Prod) => p.name && p.tiers.length));
      return call("/api/admin/price-book").then((pb) => {
        const live = new Map<string, number>();
        for (const r of Array.isArray(pb?.rows) ? pb.rows : []) if (r.reseller != null && Number(r.reseller) > 0) live.set(`${String(r.product_name).trim()}::${String(r.duration).trim()}`, Number(r.reseller));
        setProducts((cur) => cur.map((p) => ({ ...p, tiers: p.tiers.map((t) => ({ ...t, reseller: live.get(`${p.name.trim()}::${t.duration.trim()}`) ?? t.reseller })) })));
      });
    }).catch(() => {});
  }, []);

  const members = useMemo(() => new Set(users), [users]);
  const totalTiers = products.reduce((a, p) => a + p.tiers.filter((t) => t.reseller > 0).length, 0);
  const setCount = Object.keys(prices).length;
  const pickedNames = Object.keys(picked).filter((n) => picked[n] && !gone[n]);
  const allSellers = [...resellers, ...added.filter((n) => !resellers.some((r) => r.username === n)).map((n) => ({ username: n }))] as typeof resellers;
  const list = allSellers.filter((r) => !gone[r.username] && (only === "all" || (only === "vip") === members.has(r.username)) && (!q.trim() || r.username.toLowerCase().includes(q.trim().toLowerCase())));

  async function scanRecover() {
    setBusy(true); setMsg(null);
    try {
      const j = await call("/api/admin/vip-role", { action: "recover_scan" });
      setRec(j.list || []); setRecOn(Object.fromEntries((j.list || []).map((x: any) => [x.username, true])));
      setMsg({ ok: true, text: `Found ${(j.list || []).length} likely old sellers (from ${j.scanned} purchases).` });
    } catch (e: any) { setMsg({ ok: false, text: e.message || "Failed." }); }
    setBusy(false);
  }
  async function applyRecover() {
    const items = (rec || []).filter((x) => recOn[x.username]);
    if (!items.length) return;
    if (!confirm(`Restore ${items.length} seller(s)?`)) return;
    setBusy(true); setMsg(null);
    try {
      const j = await call("/api/admin/vip-role", { action: "recover_apply", items });
      setMsg({ ok: true, text: `Restored ${j.resellers} resellers, ${j.vip} VIP, ${j.privates} private prices. Refresh the page.` });
      setRec(null);
    } catch (e: any) { setMsg({ ok: false, text: e.message || "Failed." }); }
    setBusy(false);
  }
  async function promote() {
    const names = promoteText.split(/[\s,]+/).map((n) => n.trim()).filter(Boolean);
    if (!names.length) return;
    await act({ action: "promote", usernames: names }, `${names.length} user(s) are now VIP sellers. Set their private price in step 2.`);
    setAdded((a) => Array.from(new Set([...a, ...names])));
    setPromoteText("");
  }

  async function act(body: unknown, ok: string) {
    setBusy(true); setMsg(null);
    try { const j = await call("/api/admin/vip-role", body); setUsers(j.users || []); setPrices(j.prices || {}); setPrivUsers(j.privateUsers || []); setMsg({ ok: true, text: ok }); }
    catch (e: any) { setMsg({ ok: false, text: e?.message || "Failed." }); }
    finally { setBusy(false); }
  }

  async function bulk(kind: "remove" | "clear_private" | "to_user", text: string, done: string) {
    if (!pickedNames.length || !confirm(text)) return;
    const names = [...pickedNames];
    setBusy(true); setMsg(null);
    try {
      const j = await call("/api/admin/vip-role", { action: kind, usernames: names });
      setUsers(j.users || []); setPrices(j.prices || {}); setPrivUsers(j.privateUsers || []);
      if (kind === "to_user") setGone((g) => ({ ...g, ...Object.fromEntries(names.map((n) => [n, true])) }));
      setPicked({}); setMsg({ ok: true, text: done });
    } catch (e: any) { setMsg({ ok: false, text: e?.message || "Failed." }); }
    finally { setBusy(false); }
  }

  const selProd = products.find((p) => p.name === prod) || null;
  const draftFilled = selProd ? selProd.tiers.filter((t) => (privDraft[t.duration] ?? "").trim() !== "") : [];
  const liveResellers = allSellers.filter((r) => !gone[r.username]);
  const vipResellers = liveResellers.filter((r) => members.has(r.username));
  const privSet = new Set(privUsers);
  const vipWithPrivate = vipResellers.filter((r) => privSet.has(r.username)).length;

  const card = "rounded-2xl border border-amber-500/25 bg-amber-500/[0.04] p-4 sm:p-5";
  const input = "rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm text-slate-100 outline-none focus:border-amber-500";
  return (
    <div className="mb-6 space-y-4">
      <div className="grid grid-cols-3 gap-3">
        {[[Users, "Normal resellers", String(liveResellers.length - vipResellers.length)], [Crown, "VIP resellers", String(vipResellers.length)], [Wand2, "VIP with private price", String(vipWithPrivate)]].map(([Icon, label, val]: any) => (
          <div key={label} className={card + " !p-3 text-center"}><Icon className="mx-auto h-4 w-4 text-amber-300" /><p className="mt-1 text-xl font-extrabold text-white">{val}</p><p className="text-[10px] uppercase tracking-wider text-slate-400">{label}</p></div>
        ))}
      </div>

      <div className={card}>
        <h3 className="flex items-center gap-2 text-base font-bold text-amber-300"><Users className="h-5 w-5" />1 · Choose VIP sellers</h3>
        <div className="mt-3 rounded-lg border border-sky-500/30 bg-sky-500/5 p-3 text-xs text-slate-200">
          <div className="font-bold text-sky-200">Recover old resellers / VIP / private prices</div>
          <div className="mt-1 text-slate-400">Reads the last 5 months of purchases: who paid less than the normal price was a seller. It is a best guess, so check the list before you restore.</div>
          <button disabled={busy} onClick={scanRecover} className="mt-2 rounded-lg bg-sky-600 px-3 py-1.5 font-bold text-white disabled:opacity-40">Find old sellers</button>
          {rec && (
            <div className="mt-2 space-y-1">
              <div className="max-h-72 space-y-1 overflow-y-auto">
                {rec.map((x) => (
                  <label key={x.username} className="flex items-start gap-2 rounded border border-slate-800 p-1.5">
                    <input type="checkbox" checked={!!recOn[x.username]} onChange={(e) => setRecOn({ ...recOn, [x.username]: e.target.checked })} />
                    <span><b>{x.username}</b> · {x.vip ? "👑 VIP" : "Reseller"}{x.privates.length ? ` · ${x.privates.length} private price(s)` : ""}<br /><span className="text-slate-500">{x.evidence}</span></span>
                  </label>
                ))}
              </div>
              <button disabled={busy} onClick={applyRecover} className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white disabled:opacity-40">Restore ticked</button>
            </div>
          )}
        </div>
        <p className="mt-1 text-xs text-slate-400">Tap a seller to make them VIP or take it away. VIP sellers see &quot;VIP Seller&quot; in their profile and pay the VIP price.</p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <div className="relative min-w-[160px] flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search seller…" className={`${input} w-full pl-9`} /></div>
          {(["all", "vip", "normal"] as const).map((m) => <button key={m} onClick={() => setOnly(m)} className={`rounded-full border px-3 py-1.5 text-xs font-bold cursor-pointer ${only === m ? "border-amber-400 bg-amber-400 text-black" : "border-slate-700 text-slate-300"}`}>{m === "all" ? "All" : m === "vip" ? "VIP only" : "Not VIP"}</button>)}
        </div>
        <div className="mt-3 max-h-64 space-y-1.5 overflow-y-auto pr-1">
          {list.length === 0 && <p className="py-4 text-center text-xs text-slate-500">No sellers found.</p>}
          {list.map((r) => { const vip = members.has(r.username); return (
            <div key={r.username} className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2 ${picked[r.username] ? "border-amber-400/60 bg-amber-400/5" : "border-slate-800 bg-slate-950/50"}`}>
              <input type="checkbox" checked={!!picked[r.username]} onChange={(e) => setPicked((p) => ({ ...p, [r.username]: e.target.checked }))} className="h-4 w-4 shrink-0 accent-amber-400 cursor-pointer" aria-label={`Select ${r.username}`} />
              <span className="min-w-0 flex-1"><b className="block truncate text-sm text-slate-100">{r.username}</b>{r.email && <span className="block truncate text-[11px] text-slate-500">{r.email}</span>}</span>
              <button disabled={busy} onClick={() => act({ action: vip ? "remove" : "add", usernames: [r.username] }, vip ? `${r.username} is no longer VIP.` : `${r.username} is now VIP.`)} className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold cursor-pointer ${vip ? "bg-amber-400 text-black" : "border border-slate-600 text-slate-300 hover:border-amber-400"}`}><Crown className="h-3.5 w-3.5" />{vip ? "VIP" : "Make VIP"}</button>
            </div>
          ); })}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-slate-700/70 bg-black/20 p-2.5">
          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer"><input type="checkbox" className="h-4 w-4 accent-amber-400" checked={list.length > 0 && list.every((r) => picked[r.username])} onChange={(e) => setPicked(e.target.checked ? Object.fromEntries(list.map((r) => [r.username, true])) : {})} />Select all shown</label>
          <span className="text-xs font-bold text-amber-300">{pickedNames.length} selected</span>
          <button disabled={busy || !pickedNames.length} onClick={() => bulk("remove", `Remove VIP from ${pickedNames.length} seller(s)? They stay resellers and pay the normal reseller price.`, "VIP removed. They are normal resellers again.")} className="flex items-center gap-1.5 rounded-lg border border-amber-400/50 px-3 py-1.5 text-xs font-bold text-amber-300 cursor-pointer disabled:opacity-40"><Crown className="h-3.5 w-3.5" />VIP → Reseller</button>
          <button disabled={busy || !pickedNames.length} onClick={() => bulk("clear_private", `Delete the private prices of ${pickedNames.length} seller(s)? They go back to the VIP / reseller price.`, "Private prices deleted for the selected sellers.")} className="flex items-center gap-1.5 rounded-lg border border-slate-600 px-3 py-1.5 text-xs font-bold text-slate-200 cursor-pointer disabled:opacity-40"><Eraser className="h-3.5 w-3.5" />Delete private prices</button>
          <button disabled={busy || !pickedNames.length} onClick={() => bulk("to_user", `Make ${pickedNames.length} seller(s) NORMAL USERS? They lose reseller + VIP prices and their private prices are deleted. Their wallet and history stay.`, "Selected sellers are now normal users.")} className="flex items-center gap-1.5 rounded-lg border border-rose-500/50 px-3 py-1.5 text-xs font-bold text-rose-300 cursor-pointer disabled:opacity-40"><UserMinus className="h-3.5 w-3.5" />Reseller → User</button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button disabled={busy} onClick={() => { if (confirm(`Make all ${resellers.length} resellers VIP?`)) act({ action: "add", usernames: "ALL" }, "All resellers are now VIP."); }} className="rounded-lg border border-amber-400/50 px-3 py-2 text-xs font-bold text-amber-300 cursor-pointer disabled:opacity-50">Make ALL VIP</button>
          <button disabled={busy || !users.length} onClick={() => { if (confirm("Remove VIP from everyone? (VIP prices stay saved.)")) act({ action: "remove", usernames: users }, "VIP removed from everyone."); }} className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-bold text-slate-300 cursor-pointer disabled:opacity-50">Remove ALL VIP</button>
          <button disabled={busy} onClick={() => { if (confirm("Delete the private prices of EVERY seller with one click? Everyone goes back to the VIP / reseller price. This cannot be undone.")) act({ action: "clear_private", usernames: "ALL" }, "All private prices of all sellers deleted."); }} className="flex items-center gap-1.5 rounded-lg border border-rose-500/40 px-3 py-2 text-xs font-bold text-rose-300 cursor-pointer disabled:opacity-50"><Eraser className="h-3.5 w-3.5" />Delete ALL private prices (every seller)</button>
        </div>
      </div>

      <div className={card}>
        <h3 className="flex items-center gap-2 text-base font-bold text-amber-300"><Wand2 className="h-5 w-5" />2 · Private price for the ticked sellers</h3>
        <p className="mt-1 text-xs text-slate-400">Tick sellers above ({pickedNames.length} ticked), choose a product, then give them a private price or remove it.</p>
        <select value={prod} onChange={(e) => { setProd(e.target.value); setPrivDraft({}); }} className={`${input} mt-3 w-full`}>
          <option value="">Choose product…</option>
          {products.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
        </select>
        {selProd && (
          <div className="mt-3 space-y-2">
            {selProd.tiers.map((t) => (
              <div key={t.duration} className="flex items-center gap-3 rounded-lg border border-slate-800 bg-slate-950/50 px-3 py-2">
                <span className="min-w-0 flex-1 truncate text-sm text-slate-200">{t.duration}</span>
                <span className="text-[11px] text-slate-500">reseller ₹{money(t.reseller)}</span>
                <input value={privDraft[t.duration] ?? ""} onChange={(e) => setPrivDraft((d) => ({ ...d, [t.duration]: dec(e.target.value) }))} inputMode="decimal" placeholder="private ₹" className={`${input} w-24 text-right`} />
              </div>
            ))}
          </div>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button disabled={busy || !pickedNames.length || !selProd || !draftFilled.length} onClick={() => { if (confirm(`Give ${pickedNames.length} seller(s) a private price on ${prod}?`)) act({ action: "assign_private", usernames: pickedNames, product: prod, prices: Object.fromEntries(draftFilled.map((t) => [t.duration, privDraft[t.duration]])) }, "Private prices assigned to the ticked sellers."); }} className="flex items-center gap-2 rounded-lg bg-amber-400 px-4 py-2 text-sm font-bold text-black cursor-pointer disabled:opacity-40">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crown className="h-4 w-4" />}Assign to {pickedNames.length} seller(s)</button>
          <button disabled={busy || !pickedNames.length || !selProd} onClick={() => { if (confirm(`Remove the private prices of ${prod} from ${pickedNames.length} seller(s)? Other products stay.`)) act({ action: "clear_private", usernames: pickedNames, products: [prod] }, "Private prices removed for that product."); }} className="flex items-center gap-1.5 rounded-lg border border-rose-500/40 px-3 py-2 text-xs font-bold text-rose-300 cursor-pointer disabled:opacity-40"><Eraser className="h-4 w-4" />Remove this product from ticked sellers</button>
          <button disabled={busy || !selProd} onClick={() => { if (confirm(`Remove the private prices of ${prod} from EVERY seller?`)) act({ action: "clear_private", usernames: "ALL", products: [prod] }, "Private prices of that product removed from all sellers."); }} className="rounded-lg border border-slate-600 px-3 py-2 text-xs font-bold text-slate-300 cursor-pointer disabled:opacity-40">Remove this product from ALL sellers</button>
        </div>
        <p className="mt-2 text-[11px] text-slate-500">VIP prices for every product are set in the Pricing tab (VIP column). To remove ALL private prices of the ticked sellers (every product), use the Delete private prices button in step 1.</p>
      </div>

      <p className="px-1 text-xs text-slate-400">3 · A special price for ONE seller (lower than VIP, from a DM)? Use the section below: it always wins over the VIP price.</p>
      {msg && <p className={`rounded-lg border px-3 py-2 text-sm ${msg.ok ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" : "border-rose-500/30 bg-rose-500/10 text-rose-300"}`}>{msg.text}</p>}
    </div>
  );
}
