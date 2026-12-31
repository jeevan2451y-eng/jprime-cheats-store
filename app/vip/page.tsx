"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Check, Copy, Crown, History, Home, Loader2, LogOut, Menu, Plug, RefreshCw, Receipt, Wallet, X, Zap, BarChart3, Lock, Trophy, Users, Store, Megaphone, ShieldCheck } from "lucide-react";
import LaunchPage from "@/app/launch/page";
import { WalletModal } from "@/components/wallet-modal";
import { ResellerApiPanel } from "@/components/reseller-api-panel";
import { ChangePasswordButton } from "@/components/change-password";
import KeyResetPage from "@/app/key-reset/page";

type Me = { username: string; role: string; vip?: boolean };
type Item = { product_id: number; product: string; duration: string; category: string; price: number; status: string; stock: number | null; in_stock: boolean };
type Tab = "home" | "buy" | "add" | "stats" | "top" | "history" | "ledger" | "reset" | "api" | "subs" | "web" | "account";

const TABS: { id: Tab; label: string; icon: any }[] = [
  { id: "home", label: "Home", icon: Home },
  { id: "buy", label: "Buy Keys", icon: Zap },
  { id: "add", label: "Deposit", icon: Wallet },
  { id: "subs", label: "Sub-sellers", icon: Users },
  { id: "web", label: "My Web / Bot", icon: Store },
  { id: "stats", label: "Statistics", icon: BarChart3 },
  { id: "top", label: "Top 10", icon: Trophy },
  { id: "history", label: "Key History", icon: History },
  { id: "ledger", label: "Transactions", icon: Receipt },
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
const Card = ({ children, className = "" }: { children: any; className?: string }) => <div className={`relative rounded-2xl border border-white/10 bg-[#0b0d18] p-4 shadow-[0_0_30px_-18px_rgba(139,92,246,.6)] ${className}`}>{children}</div>;
function Mark({ name }: { name: string }) {
  return <div aria-hidden className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-2xl"><div className="absolute -inset-10 flex -rotate-12 flex-wrap content-start gap-x-10 gap-y-9 opacity-[0.07]">{Array.from({ length: 60 }).map((_, i) => <span key={i} className="whitespace-nowrap text-sm font-black tracking-widest text-white">{name.toUpperCase()}</span>)}</div></div>;
}
const Title = ({ icon: I, children, right }: { icon: any; children: any; right?: any }) => <div className="relative z-10 flex items-center gap-2.5 pb-3 mb-3 border-b border-white/10"><div className="h-9 w-9 rounded-xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-violet-600/30"><I className="h-4 w-4 text-white" /></div><h2 className="text-sm font-extrabold tracking-wide text-white">{children}</h2><div className="ml-auto">{right}</div></div>;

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
    <div className="relative min-h-screen overflow-hidden flex items-center justify-center px-4 bg-[#05060d]">
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[420px] w-[620px] -translate-x-1/2 rounded-full bg-violet-600/30 blur-[120px]" />
      <div className="pointer-events-none absolute bottom-0 right-0 h-[300px] w-[300px] rounded-full bg-indigo-600/20 blur-[100px]" />
      <form onSubmit={go} className="relative w-full max-w-sm rounded-3xl border border-violet-500/20 bg-[#0b0d18]/90 p-7 space-y-4 shadow-[0_0_60px_-20px_rgba(139,92,246,.7)] backdrop-blur">
        <div className="text-center space-y-2">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-violet-600/40"><Crown className="h-7 w-7 text-white" /></div>
          <h1 className="text-xl font-black tracking-[0.2em] text-white">VIP SELLER PANEL</h1>
          <p className="text-xs text-slate-400">Private access for approved sellers</p>
        </div>
        <div className="flex justify-center gap-2 text-[10px] font-bold text-violet-200"><span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-2.5 py-1">Instant keys</span><span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-2.5 py-1">Dollar wallet</span><span className="rounded-full border border-violet-500/30 bg-violet-500/10 px-2.5 py-1">API</span></div>
        <input value={u} onChange={(e) => setU(e.target.value)} autoComplete="username" placeholder="Username" className="w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-sm text-white outline-none focus:border-violet-500" />
        <input value={p} onChange={(e) => setP(e.target.value)} type="password" autoComplete="current-password" placeholder="Password" className="w-full rounded-xl border border-white/10 bg-black/40 px-4 py-3 text-sm text-white outline-none focus:border-violet-500" />
        {err && <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{err}</p>}
        <button disabled={busy || !u || !p} className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 py-3 text-sm font-extrabold tracking-wide text-white shadow-lg shadow-violet-600/30 disabled:opacity-50 cursor-pointer">{busy ? "SIGNING IN..." : "SIGN IN"}</button>
        <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500"><ShieldCheck className="h-3.5 w-3.5" />Accounts are created by the owner only</p>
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
  const [preset, setPreset] = useState("");
  const [, setFx] = useState(0);
  const [cfg, setCfg] = useState<{ notice: string; pause: boolean; allowSubs: boolean }>({ notice: "", pause: false, allowSubs: true });

  const loadMe = useCallback(async () => {
    try { const j = await (await fetch("/api/auth/me", { cache: "no-store" })).json(); setMe(j?.success ? j.user : null); } catch { setMe(null); }
  }, []);
  useEffect(() => { loadMe(); }, [loadMe]);

  const allowed = !!me && (String(me.role).toLowerCase() !== "user" && (String(me.role).toLowerCase() !== "reseller" || me.vip === true || true));
  const loadData = useCallback(async () => {
    const get = (u: string) => fetch(u, { cache: "no-store" }).then((r) => r.json()).catch(() => ({}));
    const [w, p, t, pn, cf] = await Promise.all([get("/api/get-wallet"), get("/api/get-purchases"), get("/api/wallet-history"), get("/api/reseller/panel"), get("/api/vip/config")]);
    if (cf.success) { FX.on = cf.usdOn === true; FX.rate = Number(cf.rate) > 0 ? Number(cf.rate) : 85; setCfg({ notice: String(cf.notice || ""), pause: cf.pause === true, allowSubs: cf.allowSubs !== false }); setFx((n) => n + 1); }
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
          <button type="button" onClick={() => setTab("add")} className="ml-auto rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 text-xs font-bold text-emerald-300 cursor-pointer">{inr(balance)}</button>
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
        {cfg.notice && <div className="flex items-start gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-100"><Megaphone className="h-4 w-4 shrink-0 mt-0.5" /><span>{cfg.notice}</span></div>}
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

        {tab === "buy" && <BuyKeys items={items} balance={balance} onBought={loadData} paused={cfg.pause} name={me.username} />}
        {tab === "subs" && <Subs allowed={cfg.allowSubs} balance={balance} onChanged={loadData} />}
        {tab === "web" && <MyWeb />}
        {tab === "top" && <Top />}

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

        {tab === "add" && <Deposit name={me.username} txs={txs} onPay={(v) => { setPreset(v); setWalletOpen(true); }} />}
        {tab === "reset" && <div className="rounded-2xl overflow-hidden"><KeyResetPage /></div>}
        {tab === "api" && <ResellerApiPanel />}
        {tab === "account" && (
          <Card className="space-y-3"><div className="text-xs font-bold tracking-widest text-slate-300">ACCOUNT &amp; SECURITY</div>
            <div className="text-sm">Signed in as <b>{me.username}</b> ({crown})</div>
            <ChangePasswordButton label className="rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-sm font-bold" />
            <button onClick={logout} className="flex items-center gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-2.5 text-sm font-bold text-rose-300 cursor-pointer"><LogOut className="h-4 w-4" />Logout</button>
          </Card>)}
      </main>
      <WalletModal presetAmount={preset} open={walletOpen} onOpenChange={(o) => { setWalletOpen(o); if (!o) setPreset(""); }} balance={balance} onBalanceUpdate={(b) => { setBalance(b); loadData(); }} />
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

function BuyKeys({ items, balance, onBought, paused, name }: { items: Item[]; balance: number; onBought: () => void; paused: boolean; name: string }) {
  const [q, setQ] = useState(""); const [product, setProduct] = useState(""); const [dur, setDur] = useState(""); const [qty, setQty] = useState(1);
  const [busy, setBusy] = useState(false); const [msg, setMsg] = useState(""); const [keys, setKeys] = useState<string[]>([]);
  const names = useMemo(() => Array.from(new Set(items.map((i) => i.product))).filter((n) => n.toLowerCase().includes(q.toLowerCase())), [items, q]);
  const durs = items.filter((i) => i.product === product);
  const cur = durs.find((d) => d.duration === dur) || durs[0];
  useEffect(() => { if (durs.length && !durs.some((d) => d.duration === dur)) setDur(durs[0].duration); }, [product]); // eslint-disable-line
  const total = (cur?.price || 0) * qty;
  const ready = !paused && cur && cur.status === "ONLINE" && cur.in_stock !== false;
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
    <Card className="space-y-3 !border-violet-500/30 !bg-gradient-to-b from-[#1b0b40] to-[#0b0d18]">
      <Mark name={name} />
      <Title icon={Zap} right={<span className="rounded-full border border-violet-400/30 bg-violet-500/15 px-2 py-0.5 text-[10px] text-violet-200">Instant Key Delivery</span>}>Key Generator</Title>
      {paused && <p className="relative z-10 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">Buying is paused for a short time. Please try again later.</p>}
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search products..." className="relative z-10 w-full rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-sm" />
      <select value={product} onChange={(e) => setProduct(e.target.value)} className="relative z-10 w-full rounded-xl border border-white/10 bg-[#0a0c16] px-3 py-3 text-sm">
        <option value="">Choose product...</option>{names.map((n) => <option key={n} value={n}>{n}</option>)}
      </select>
      {product && <select value={cur?.duration || ""} onChange={(e) => setDur(e.target.value)} className="relative z-10 w-full rounded-xl border border-white/10 bg-[#0a0c16] px-3 py-3 text-sm">{durs.map((d) => <option key={d.duration} value={d.duration}>{d.duration} — {inr(d.price)}</option>)}</select>}
      <div className="relative z-10 grid grid-cols-4 gap-2">{[1, 3, 5, 10].map((n) => <button key={n} onClick={() => setQty(n)} className={`rounded-xl border py-2 text-xs font-bold cursor-pointer ${qty === n ? "border-violet-400 bg-violet-600/30" : "border-white/10 bg-white/5"}`}>×{n}</button>)}</div>
      {cur && <div className="relative z-10 flex items-center justify-between rounded-xl border border-white/10 bg-black/30 px-3 py-2.5 text-xs"><span className={ready ? "text-emerald-300" : "text-amber-300"}>{ready ? (cur.stock != null ? `${cur.stock} in stock` : "Available") : cur.status !== "ONLINE" ? "Maintenance" : "Out of stock"}</span><span>Total <b className="text-emerald-400 text-base">{inr(total)}</b></span></div>}
      <button onClick={buy} disabled={!ready || busy || total > balance} className="relative z-10 w-full rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 py-3 text-sm font-extrabold disabled:opacity-40 cursor-pointer">{busy ? "Generating..." : total > balance && cur ? "Not enough balance" : "GENERATE KEYS"}</button>
      {msg && <p className="text-xs text-slate-300">{msg}</p>}
      {keys.map((k, i) => <div key={i} className="relative z-10 flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-2.5"><span className="min-w-0 flex-1 truncate font-mono text-xs">{k}</span><CopyBtn text={k} /></div>)}
      {keys.length > 1 && <CopyBtn text={keys.join("\n")} />}
    </Card>
  );
}


const fxRate = () => FX.rate;
function Deposit({ name, txs, onPay }: { name: string; txs: any[]; onPay: (inr: string) => void }) {
  const tiles = FX.on ? [1, 5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((d) => ({ pay: Math.ceil(d * fxRate()), get: d })) : [100, 200, 500, 1000, 2000, 5000].map((v) => ({ pay: v, get: v }));
  const [sel, setSel] = useState(tiles[0]);
  const deps = txs.filter((t) => String(t.type) === "deposit").slice(0, 10);
  return (
    <div className="grid gap-4 md:grid-cols-[1.2fr_1fr]">
      <Card className="space-y-3">
        <Mark name={name} />
        <div className="relative z-10 rounded-lg border border-dashed border-violet-500/40 bg-violet-500/10 px-3 py-1.5 text-center text-[11px] text-violet-200">Private offer for <b>{name}</b> · do not share</div>
        <div className="relative z-10 text-[11px] font-bold tracking-widest text-slate-400">SELECT AMOUNT</div>
        <div className="relative z-10 grid grid-cols-2 gap-2.5">
          {tiles.map((t) => <button key={t.pay} onClick={() => setSel(t)} className={`rounded-xl border p-2.5 text-left cursor-pointer ${sel.pay === t.pay ? "border-violet-400 bg-violet-600/20" : "border-white/10 bg-black/30"}`}><div className="flex justify-between text-[9px] text-slate-500"><span>PAY</span><span>GET</span></div><div className="flex justify-between text-sm font-extrabold"><span>₹{t.pay}</span><span className="text-emerald-400">{FX.on ? `$${t.get}` : `₹${t.get}`}</span></div></button>)}
        </div>
        <div className="relative z-10 text-[11px] font-bold tracking-widest text-slate-400">PAYMENT METHOD</div>
        <div className="relative z-10 rounded-xl border border-violet-400/50 bg-violet-600/10 p-3 text-sm"><b>UPI</b> <span className="text-[11px] text-slate-400">India · instant</span></div>
        <div className="relative z-10 rounded-xl border border-white/10 bg-black/30 p-3 text-sm space-y-1.5"><div className="flex justify-between"><span className="text-slate-400">You Pay</span><b>₹{sel.pay}.00</b></div><div className="flex justify-between"><span className="text-slate-400">You Get</span><b className="text-emerald-400">{FX.on ? `$${sel.get}` : `₹${sel.get}`}</b></div></div>
        <button onClick={() => onPay(String(sel.pay))} className="relative z-10 w-full rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 py-3 text-sm font-extrabold cursor-pointer"><Lock className="inline h-4 w-4 mr-1.5 -mt-0.5" />PROCEED TO PAYMENT</button>
      </Card>
      <Card><Title icon={History}>Recent Deposits</Title>
        {deps.map((t, i) => <div key={i} className="mb-2 rounded-xl border-l-2 border-emerald-500 border border-white/10 bg-black/30 p-3"><div className="flex items-center justify-between text-sm font-bold"><span>UPI</span><span className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] text-emerald-300">Completed</span></div><div className="flex justify-between text-xs"><span className="text-slate-400">₹{Number(t.amount).toFixed(2)}</span><b className="text-emerald-400">+{inr(Number(t.amount))}</b></div><div className="text-[10px] text-slate-600">{when(t.created_at)}</div></div>)}
        {!deps.length && <p className="text-xs text-slate-500">No deposits yet.</p>}
      </Card>
    </div>
  );
}

function Top() {
  const [rows, setRows] = useState<any[] | null>(null);
  useEffect(() => { fetch("/api/vip/top", { cache: "no-store" }).then((r) => r.json()).then((j) => setRows(j.top || [])).catch(() => setRows([])); }, []);
  return <Card><Title icon={Trophy}>Top 10 VIP Sellers · 30 days</Title>
    {rows === null && <Loader2 className="h-5 w-5 animate-spin text-violet-400" />}
    {rows?.map((r, i) => <div key={i} className={`mb-2 flex items-center gap-3 rounded-xl border p-3 ${r.me ? "border-violet-400 bg-violet-600/20" : "border-white/10 bg-black/30"}`}><span className="w-7 text-center text-lg font-black text-amber-300">{i + 1}</span><span className="flex-1 text-sm font-bold">{r.name}{r.me ? " (you)" : ""}</span><b className="text-emerald-400">{r.keys} keys</b></div>)}
    {rows && !rows.length && <p className="text-xs text-slate-500">No data yet.</p>}
  </Card>;
}

function MyWeb() {
  const [st, setSt] = useState<any>(undefined);
  useEffect(() => { fetch("/api/vip/mystore", { cache: "no-store" }).then((r) => r.json()).then((j) => setSt(j.store ?? null)).catch(() => setSt(null)); }, []);
  if (st === undefined) return <Loader2 className="h-5 w-5 animate-spin text-violet-400" />;
  if (!st) return <div className="space-y-3"><Card><Title icon={Store}>Launch my website + Telegram bot</Title><p className="text-xs text-slate-300">You do not have your own store yet. Fill the form below to launch it. After launch you control it like a co-admin: prices, products, payments, branding and your Telegram bot.</p></Card><div className="rounded-2xl overflow-hidden"><LaunchPage /></div></div>;
  return <Card className="space-y-3"><Title icon={Store}>My website + Telegram bot</Title>
    <p className="text-sm"><b>{st.brandName}</b> · <span className="text-emerald-400">{st.status}</span></p>
    {st.url && <a href={st.url} target="_blank" rel="noreferrer" className="block rounded-xl border border-white/10 bg-black/30 p-3 text-sm text-violet-300 break-all">Open my website: {st.url}</a>}
    {st.adminUrl && <a href={st.adminUrl} target="_blank" rel="noreferrer" className="block rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 p-3 text-center text-sm font-extrabold">OPEN MY CO-ADMIN PANEL</a>}
    <p className="text-xs text-slate-400">Sign in there with your co-admin username and password. Products, prices, payments, branding and the Telegram bot are in that panel.</p></Card>;
}

function Subs({ allowed, balance, onChanged }: { allowed: boolean; balance: number; onChanged: () => void }) {
  const [list, setList] = useState<any[]>([]); const [msg, setMsg] = useState(""); const [busy, setBusy] = useState(false);
  const [f, setF] = useState({ username: "", password: "", markup: "10" }); const [amt, setAmt] = useState<Record<string, string>>({}); const [mk, setMk] = useState<Record<string, string>>({});
  const load = useCallback(() => fetch("/api/vip/subs", { cache: "no-store" }).then((r) => r.json()).then((j) => j.success && setList(j.subs || [])).catch(() => {}), []);
  useEffect(() => { load(); }, [load]);
  async function act(body: object, ok = "Done.") { setBusy(true); setMsg(""); try { const j = await (await fetch("/api/vip/subs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).json(); setMsg(j.success ? ok : j.error || "Failed."); if (j.success) { load(); onChanged(); } } catch { setMsg("Network error."); } setBusy(false); }
  if (!allowed) return <Card><Title icon={Users}>Sub-sellers</Title><p className="text-xs text-slate-400">Sub-sellers are not enabled right now.</p></Card>;
  const inp = "rounded-xl border border-white/10 bg-black/40 px-3 py-2.5 text-xs text-white";
  return <div className="space-y-4">
    <Card className="space-y-3"><Title icon={Users}>Create sub-seller</Title>
      <p className="text-xs text-slate-400">Their price = your price + markup %. They sign in here and buy with money you send them. You earn the markup.</p>
      <div className="grid gap-2 sm:grid-cols-3"><input className={inp} placeholder="Username" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} /><input className={inp} placeholder="Password (8+)" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /><input className={inp} placeholder="Markup %" inputMode="decimal" value={f.markup} onChange={(e) => setF({ ...f, markup: e.target.value.replace(/[^0-9.]/g, "") })} /></div>
      <button disabled={busy || !f.username || !f.password} onClick={() => act({ action: "create", ...f }, `Created. Send them: this website, username ${f.username}, password ${f.password}`)} className="rounded-xl bg-gradient-to-r from-violet-600 to-indigo-500 px-5 py-2.5 text-xs font-extrabold disabled:opacity-40 cursor-pointer">CREATE</button>
      {msg && <p className="text-xs text-slate-200 break-words">{msg}</p>}
    </Card>
    {list.map((s) => <Card key={s.username} className="space-y-2.5">
      <div className="flex items-center justify-between"><b className="text-sm">{s.username}</b><span className="text-xs text-emerald-400">Balance {inr(s.balance)}</span></div>
      <div className="flex flex-wrap gap-2 text-xs">
        <input className={inp + " w-24"} placeholder={`₹ amount`} inputMode="decimal" value={amt[s.username] || ""} onChange={(e) => setAmt({ ...amt, [s.username]: e.target.value.replace(/[^0-9.]/g, "") })} />
        <button disabled={busy || !amt[s.username]} onClick={() => act({ action: "transfer", username: s.username, amount: amt[s.username] }, "Money sent.")} className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 font-bold text-emerald-300 cursor-pointer disabled:opacity-40">Send ₹ from my balance</button>
      </div>
      <div className="flex flex-wrap gap-2 text-xs">
        <input className={inp + " w-24"} placeholder={`${s.markup}%`} inputMode="decimal" value={mk[s.username] || ""} onChange={(e) => setMk({ ...mk, [s.username]: e.target.value.replace(/[^0-9.]/g, "") })} />
        <button disabled={busy || !mk[s.username]} onClick={() => act({ action: "markup", username: s.username, markup: mk[s.username] }, "Prices updated.")} className="rounded-xl border border-white/15 bg-white/5 px-3 font-bold cursor-pointer disabled:opacity-40">Set markup %</button>
        <button disabled={busy} onClick={() => act({ action: "refresh", username: s.username }, "Prices synced with yours.")} className="rounded-xl border border-white/15 bg-white/5 px-3 font-bold cursor-pointer">Sync prices</button>
        <button disabled={busy} onClick={() => { const pw = window.prompt("New password (8+ characters)"); if (pw) act({ action: "password", username: s.username, password: pw }, "Password changed."); }} className="rounded-xl border border-white/15 bg-white/5 px-3 font-bold cursor-pointer">Password</button>
        <button disabled={busy} onClick={() => { if (window.confirm(`Remove ${s.username} from your sub-sellers? Their login stays.`)) act({ action: "remove", username: s.username }, "Removed."); }} className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 font-bold text-rose-300 cursor-pointer">Remove</button>
      </div>
      <p className="text-[11px] text-slate-500">Current markup {s.markup}%. If your own prices change, tap Sync prices.</p>
    </Card>)}
  </div>;
}
