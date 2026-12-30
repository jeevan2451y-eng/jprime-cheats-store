"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Bot, Check, Copy, Crown, History, Home, KeyRound, LayoutGrid, Loader2, LogOut, Menu, Plug, RefreshCw, Receipt, Wallet, X, Zap, BarChart3, Lock } from "lucide-react";
import { WalletModal } from "@/components/wallet-modal";
import { ResellerApiPanel } from "@/components/reseller-api-panel";
import { ChangePasswordButton } from "@/components/change-password";
import KeyResetPage from "@/app/key-reset/page";

type Me = { username: string; role: string; vip?: boolean };
type Item = { product_id: number; product: string; duration: string; category: string; price: number; status: string; stock: number | null; in_stock: boolean };
type Tab = "home" | "buy" | "stats" | "history" | "ledger" | "add" | "reset" | "api" | "account";

const TABS: { id: Tab; label: string; icon: any }[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "buy", label: "Buy Keys", icon: Zap },
  { id: "stats", label: "Statistics", icon: BarChart3 },
  { id: "history", label: "Key History", icon: History },
  { id: "ledger", label: "Transactions", icon: Receipt },
  { id: "add", label: "Add Money", icon: Wallet },
  { id: "reset", label: "Reset Keys", icon: RefreshCw },
  { id: "api", label: "API Access", icon: Plug },
  { id: "account", label: "Account", icon: Lock },
];
const FX = { on: false, rate: 85 };
const inr = (n: number) => FX.on ? `$${(Number(n || 0) / FX.rate).toFixed(2)}` : `₹${(Math.round(Number(n || 0) * 100) / 100).toLocaleString("en-IN")}`;
const when = (s: any) => { const d = new Date(s); return isNaN(+d) ? "" : d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }); };

function CopyBtn({ text }: { text: string }) {
  const [ok, setOk] = useState(false);
  return <button type="button" onClick={async () => { try { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1300); } catch {} }} className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-[11px] font-bold text-slate-100 cursor-pointer">{ok ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}{ok ? "Copied" : "Copy"}</button>;
}
const Card = ({ children, className = "" }: { children: any; className?: string }) => <div className={`rounded-2xl border border-white/10 bg-[#0d0f1a] p-4 ${className}`}>{children}</div>;

function Login({ onDone, note }: { onDone: () => void; note?: string }) {
  const [u, setU] = useState(""); const [p, setP] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState(note || "");
  async function go(e: React.FormEvent) {
    e.preventDefault(); if (busy) return; setBusy(true); setErr("");
    try {
      const r = await fetch("/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username: u.trim(), password: p }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.success) { setErr(j.error || "Sign in failed."); setBusy(false); return; }
      try { localStorage.setItem("jprime:lastActivityAt", String(Date.now())); localStorage.setItem("user", JSON.stringify({ username: j.user.username, email: j.user.email, role: j.user.role })); } catch {}
      onDone();
    } catch { setErr("Network error. Try again."); setBusy(false); }
  }
  return (
    <div className="min-h-screen flex items-center justify-center px-4 bg-[#05060d] bg-[radial-gradient(ellipse_at_top,#1e1245_0%,transparent_60%)]">
      <form onSubmit={go} className="w-full max-w-sm rounded-3xl border border-white/10 bg-[#0d0f1a]/90 p-6 space-y-4 shadow-2xl">
        <div className="text-center space-y-1">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center"><Crown className="h-6 w-6 text-white" /></div>
          <h1 className="text-lg font-extrabold tracking-wide text-white">VIP SELLER PANEL</h1>
          <p className="text-xs text-slate-400">Private access. Accounts are created by the owner.</p>
        </div>
        <input value={u} onChange={(e) => setU(e.target.value)} autoComplete="username" placeholder="Username" className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-3 text-sm text-white outline-none focus:border-violet-500" />
        <input value={p} onChange={(e) => setP(e.target.value)} type="password" autoComplete="current-password" placeholder="Password" className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-3 text-sm text-white outline-none focus:border-violet-500" />
        {err && <p className="text-xs text-rose-300">{err}</p>}
        <button disabled={busy || !u || !p} className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 py-3 text-sm font-bold text-white disabled:opacity-50 cursor-pointer">{busy ? "Signing in..." : "Sign in"}</button>
      </form>
    </div>
  );
}

export default function VipPortal() {
  const [me, setMe] = useState<Me | null | undefined>(undefined);
  const [tab, setTab] = useState<Tab>("home");
  const [menu, setMenu] = useState(false);
  const [balance, setBalance] = useState(0);
  const [purchases, setPurchases] = useState<any[]>([]);
  const [txs, setTxs] = useState<any[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [walletOpen, setWalletOpen] = useState(false);
  const [, setFx] = useState(0);

  const loadMe = useCallback(async () => {
    try { const j = await (await fetch("/api/auth/me", { cache: "no-store" })).json(); setMe(j?.success ? j.user : null); } catch { setMe(null); }
  }, []);
  useEffect(() => { loadMe(); }, [loadMe]);

  const allowed = !!me && (String(me.role).toLowerCase() !== "user" && (String(me.role).toLowerCase() !== "reseller" || me.vip === true || true));
  const loadData = useCallback(async () => {
    const get = (u: string) => fetch(u, { cache: "no-store" }).then((r) => r.json()).catch(() => ({}));
    const [w, p, t, pn, cf] = await Promise.all([get("/api/get-wallet"), get("/api/get-purchases"), get("/api/wallet-history"), get("/api/reseller/panel"), get("/api/vip/config")]);
    if (cf.success) { FX.on = cf.usdOn === true; FX.rate = Number(cf.rate) > 0 ? Number(cf.rate) : 85; setFx((n) => n + 1); }
    if (w.success) setBalance(Number(w.balance) || 0);
    setPurchases(Array.isArray(p.purchases) ? p.purchases : []);
    setTxs(Array.isArray(t.transactions) ? t.transactions : []);
    setItems(Array.isArray(pn.items) ? pn.items : []);
  }, []);
  useEffect(() => { if (me && allowed) loadData(); }, [me, allowed, loadData]);

  async function logout() { try { await fetch("/api/auth/logout", { method: "POST" }); localStorage.removeItem("user"); } catch {} window.location.href = "/"; }

  if (me === undefined) return <div className="min-h-screen bg-[#05060d] flex items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-violet-400" /></div>;
  if (!me) return <Login onDone={loadMe} />;
  if (String(me.role).toLowerCase() === "user") return <Login onDone={loadMe} note="This private portal is only for VIP sellers." />;

  const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
  const since = (days: number) => Date.now() - days * 86400000;
  const cnt = (from: number) => purchases.filter((x) => +new Date(x.created_at) >= from).length;
  const spent = purchases.reduce((a, x) => a + (Number(x.price ?? x.amount) || 0), 0);
  const crown = String(me.role).toLowerCase() === "reseller" ? (me.vip ? "VIP SELLER" : "PRIVATE SELLER") : "ADMIN";

  return (
    <div className="min-h-screen bg-[#05060d] text-slate-100">
      <header className="sticky top-0 z-30 border-b border-violet-500/20 bg-gradient-to-r from-[#1a0b3d] to-[#0b0d1c]">
        <div className="mx-auto max-w-5xl flex items-center gap-3 px-4 py-2.5">
          <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center"><Crown className="h-5 w-5 text-white" /></div>
          <span className="text-sm font-extrabold">VIP Seller</span>
          <button type="button" onClick={() => setWalletOpen(true)} className="ml-auto rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-300 cursor-pointer">{inr(balance)}</button>
          <button type="button" onClick={() => setMenu(true)} aria-label="Menu" className="h-9 w-9 flex items-center justify-center rounded-xl border border-white/10 bg-white/5 cursor-pointer"><Menu className="h-4 w-4" /></button>
        </div>
        <nav className="mx-auto max-w-5xl flex gap-1.5 overflow-x-auto px-4 pb-2.5 no-scrollbar">
          {TABS.map((t) => { const I = t.icon; return <button key={t.id} type="button" onClick={() => setTab(t.id)} className={`shrink-0 flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold cursor-pointer ${tab === t.id ? "bg-gradient-to-r from-violet-600 to-indigo-500 text-white" : "text-slate-300 hover:bg-white/5"}`}><I className="h-3.5 w-3.5" />{t.label}</button>; })}
        </nav>
      </header>

      {menu && (
        <div className="fixed inset-0 z-50">
          <div className="absolute inset-0 bg-black/60" onClick={() => setMenu(false)} />
          <aside className="absolute right-0 top-0 h-full w-[290px] max-w-[85vw] overflow-y-auto border-l border-violet-500/30 bg-gradient-to-b from-[#1a0b3d] to-[#080612] p-3">
            <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/5 p-3 mb-3">
              <div className="h-9 w-9 rounded-xl bg-violet-600/40 flex items-center justify-center"><Crown className="h-4 w-4" /></div>
              <div className="min-w-0 flex-1"><div className="truncate text-sm font-bold">{me.username}</div><div className="text-xs text-emerald-300">{inr(balance)}</div></div>
              <button onClick={() => setMenu(false)} className="h-8 w-8 rounded-lg bg-white/5 flex items-center justify-center cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            {TABS.map((t) => { const I = t.icon; return <button key={t.id} onClick={() => { setTab(t.id); setMenu(false); window.scrollTo({ top: 0 }); }} className={`mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold cursor-pointer ${tab === t.id ? "bg-gradient-to-r from-violet-600 to-indigo-500" : "hover:bg-white/5 text-slate-200"}`}><I className="h-4 w-4" />{t.label}</button>; })}
            <button onClick={logout} className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 py-2.5 text-sm font-bold text-rose-300 cursor-pointer"><LogOut className="h-4 w-4" />Logout</button>
          </aside>
        </div>
      )}

      <main className="mx-auto max-w-3xl px-4 py-5 space-y-4">
        {tab === "home" && (<>
          <Card className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="h-11 w-11 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center"><Crown className="h-5 w-5" /></div>
              <div className="min-w-0"><div className="text-[10px] tracking-widest text-slate-400">WELCOME</div><div className="truncate text-xl font-extrabold">{me.username}</div></div>
              <span className="ml-auto rounded-md border border-violet-400/40 bg-violet-500/10 px-2 py-1 text-[10px] font-bold text-violet-200">{crown}</span>
            </div>
            <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-3 py-3"><span className="text-xs text-slate-400">AVAILABLE BALANCE</span><span className="text-2xl font-extrabold text-emerald-400">{inr(balance)}</span></div>
            <div className="flex gap-2"><button onClick={() => setTab("buy")} className="flex-1 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 py-2.5 text-sm font-bold cursor-pointer">Buy Keys</button><button onClick={() => setWalletOpen(true)} className="flex-1 rounded-xl border border-white/15 bg-white/5 py-2.5 text-sm font-bold cursor-pointer">Add Balance</button></div>
          </Card>
          <div className="grid grid-cols-2 gap-3">
            {[["TODAY", cnt(+dayStart)], ["THIS WEEK", cnt(since(7))], ["THIS MONTH", cnt(since(30))], ["ALL TIME", purchases.length]].map(([l, v]) => <Card key={String(l)}><div className="text-[10px] tracking-widest text-slate-400">{l}</div><div className="text-2xl font-extrabold">{v}</div><div className="text-[11px] text-slate-500">keys bought</div></Card>)}
          </div>
          <Card><div className="mb-2 text-xs font-bold tracking-widest text-slate-300">RECENT KEYS</div>
            {purchases.slice(0, 5).map((x, i) => <div key={i} className="flex items-center gap-2 border-t border-white/5 py-2 first:border-0"><div className="min-w-0 flex-1"><div className="truncate font-mono text-xs">{x.key_code}</div><div className="text-[11px] text-slate-500">{x.product_name} · {x.duration}</div></div><CopyBtn text={String(x.key_code)} /></div>)}
            {!purchases.length && <p className="text-xs text-slate-500">No keys yet.</p>}
          </Card>
        </>)}

        {tab === "buy" && <BuyKeys items={items} balance={balance} onBought={loadData} />}

        {tab === "stats" && (<>
          <div className="grid grid-cols-3 gap-3">{[["Keys", purchases.length], ["Spent", inr(spent)], ["Balance", inr(balance)]].map(([l, v]) => <Card key={String(l)} className="text-center"><div className="text-lg font-extrabold">{v}</div><div className="text-[11px] text-slate-400">{l}</div></Card>)}</div>
          <Card><div className="mb-2 text-xs font-bold tracking-widest text-slate-300">PRODUCTS</div>
            {Object.entries(purchases.reduce((m: Record<string, number>, x) => { const k = `${x.product_name} · ${x.duration}`; m[k] = (m[k] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]).map(([k, v]) => <div key={k} className="flex justify-between border-t border-white/5 py-2 text-xs first:border-0"><span className="truncate pr-2">{k}</span><b>{v}</b></div>)}
          </Card></>)}

        {tab === "history" && <History2 rows={purchases} />}

        {tab === "ledger" && (
          <Card><div className="mb-2 text-xs font-bold tracking-widest text-slate-300">TRANSACTIONS</div>
            {txs.map((t, i) => { const a = Number(t.amount ?? 0); return <div key={i} className="flex items-center gap-3 border-t border-white/5 py-2.5 first:border-0"><div className="min-w-0 flex-1"><div className="text-xs font-semibold capitalize">{String(t.type || "").replace(/_/g, " ")}</div><div className="truncate text-[11px] text-slate-500">{t.description}</div><div className="text-[10px] text-slate-600">{when(t.created_at)}</div></div><b className={a >= 0 && !/purchase|debit/.test(String(t.type)) ? "text-emerald-400" : "text-rose-400"}>{/purchase|debit/.test(String(t.type)) ? "-" : "+"}{inr(Math.abs(a))}</b></div>; })}
            {!txs.length && <p className="text-xs text-slate-500">No transactions yet.</p>}
          </Card>)}

        {tab === "add" && <Card className="text-center space-y-3"><p className="text-sm text-slate-300">Add money to your wallet (UPI, auto-credited).{FX.on ? ` Rate: ₹${FX.rate} = $1. You pay in rupees, your balance shows in dollars.` : ""}</p><button onClick={() => setWalletOpen(true)} className="rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-6 py-3 text-sm font-bold cursor-pointer">Open Add Money</button></Card>}
        {tab === "reset" && <div className="rounded-2xl overflow-hidden"><KeyResetPage /></div>}
        {tab === "api" && <ResellerApiPanel />}
        {tab === "account" && (
          <Card className="space-y-3"><div className="text-xs font-bold tracking-widest text-slate-300">ACCOUNT &amp; SECURITY</div>
            <div className="text-sm">Signed in as <b>{me.username}</b> ({crown})</div>
            <ChangePasswordButton label className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-bold" />
            <button onClick={logout} className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm font-bold text-rose-300 cursor-pointer"><LogOut className="h-4 w-4" />Logout</button>
          </Card>)}
      </main>
      <WalletModal open={walletOpen} onOpenChange={setWalletOpen} balance={balance} onBalanceUpdate={(b) => { setBalance(b); loadData(); }} />
    </div>
  );
}

function History2({ rows }: { rows: any[] }) {
  const [q, setQ] = useState("");
  const list = rows.filter((x) => `${x.key_code} ${x.product_name} ${x.duration}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <Card className="space-y-3"><div className="text-xs font-bold tracking-widest text-slate-300">KEY HISTORY ({rows.length})</div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search keys..." className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm" />
      {list.map((x, i) => <div key={i} className="flex items-center gap-2 border-t border-white/5 pt-2.5"><div className="min-w-0 flex-1"><div className="truncate font-mono text-xs">{x.key_code}</div><div className="text-[11px] text-slate-500">{x.product_name} · {x.duration} · {when(x.created_at)}</div></div><CopyBtn text={String(x.key_code)} /></div>)}
    </Card>
  );
}

function BuyKeys({ items, balance, onBought }: { items: Item[]; balance: number; onBought: () => void }) {
  const [q, setQ] = useState(""); const [product, setProduct] = useState(""); const [dur, setDur] = useState(""); const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(""); const [keys, setKeys] = useState<string[]>([]);
  const names = useMemo(() => Array.from(new Set(items.map((i) => i.product))).filter((n) => n.toLowerCase().includes(q.toLowerCase())), [items, q]);
  const durs = items.filter((i) => i.product === product);
  const cur = durs.find((d) => d.duration === dur) || durs[0];
  useEffect(() => { if (durs.length && !durs.some((d) => d.duration === dur)) setDur(durs[0].duration); }, [product]); // eslint-disable-line
  const total = (cur?.price || 0) * qty;
  const ready = cur && cur.status === "ONLINE" && cur.in_stock !== false;
  async function buy() {
    if (!cur || busy) return; setBusy(true); setMsg(""); setKeys([]);
    const got: string[] = [];
    for (let i = 0; i < qty; i++) {
      try {
        const j = await (await fetch("/api/pay-via-wallet", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ product_name: cur.product, duration: cur.duration }) })).json();
        if (j.success && j.key) got.push(String(j.key)); else { setMsg(j.error || j.message || "Purchase failed."); break; }
      } catch { setMsg("Network error."); break; }
    }
    setKeys(got); if (got.length) setMsg(`${got.length} key${got.length > 1 ? "s" : ""} delivered.`);
    setBusy(false); onBought();
  }
  return (
    <Card className="space-y-3">
      <div className="flex items-center gap-2 text-sm font-extrabold"><Zap className="h-4 w-4 text-violet-400" />Key Generator<span className="ml-auto rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] text-violet-200">Instant delivery</span></div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products..." className="w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm" />
      <select value={product} onChange={(e) => setProduct(e.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0a0c16] px-3 py-3 text-sm">
        <option value="">Choose product...</option>{names.map((n) => <option key={n} value={n}>{n}</option>)}
      </select>
      {product && <select value={cur?.duration || ""} onChange={(e) => setDur(e.target.value)} className="w-full rounded-xl border border-white/10 bg-[#0a0c16] px-3 py-3 text-sm">{durs.map((d) => <option key={d.duration} value={d.duration}>{d.duration} — {inr(d.price)}</option>)}</select>}
      <div className="grid grid-cols-4 gap-2">{[1, 3, 5, 10].map((n) => <button key={n} onClick={() => setQty(n)} className={`rounded-xl border py-2 text-xs font-bold cursor-pointer ${qty === n ? "border-violet-400 bg-violet-600/30" : "border-white/10 bg-white/5"}`}>×{n}</button>)}</div>
      {cur && <div className="flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 text-xs"><span className={ready ? "text-emerald-300" : "text-amber-300"}>{ready ? (cur.stock != null ? `${cur.stock} in stock` : "Available") : cur.status !== "ONLINE" ? "Maintenance" : "Out of stock"}</span><span>Total <b className="text-emerald-400 text-base">{inr(total)}</b></span></div>}
      <button onClick={buy} disabled={!ready || busy || total > balance} className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 py-3 text-sm font-extrabold disabled:opacity-40 cursor-pointer">{busy ? "Generating..." : total > balance && cur ? "Not enough balance" : "GENERATE KEYS"}</button>
      {msg && <p className="text-xs text-slate-300">{msg}</p>}
      {keys.map((k, i) => <div key={i} className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-2.5"><span className="min-w-0 flex-1 truncate font-mono text-xs">{k}</span><CopyBtn text={k} /></div>)}
      {keys.length > 1 && <CopyBtn text={keys.join("\n")} />}
    </Card>
  );
}
