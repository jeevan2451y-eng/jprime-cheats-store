"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Gift, Headphones, ShieldCheck, User, Wallet, Zap } from "lucide-react";
import { AuthButtons } from "@/components/auth-buttons";
import { Brand, Frame } from "./parts";
import { type DesignProps, ProductGrid, STATS, catIcon, catName, useCopy, useWallet } from "./shared";

function useXmasCountdown() {
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const n = new Date();
    let t = new Date(n.getFullYear(), 11, 25).getTime();
    if (t + 864e5 < n.getTime()) t = new Date(n.getFullYear() + 1, 11, 25).getTime();
    const tick = () => setLeft(Math.max(0, t - Date.now()));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);
  return left;
}

/** FROSTFALL (private, owner's main website only): Christmas night village. Centered-logo split header, snowy scene hero with countdown, red ribbon "Best Deals" tabs, gift feature cards, red help band. */
export function Frostfall(p: DesignProps) {
  const c = useCopy(); const w = useWallet(); const left = useXmasCountdown();
  const q = left ?? 0;
  const parts: [number, string][] = [[Math.floor(q / 864e5), "Days"], [Math.floor(q / 36e5) % 24, "Hours"], [Math.floor(q / 6e4) % 60, "Minutes"], [Math.floor(q / 1e3) % 60, "Seconds"]];
  const half = Math.ceil(p.categoryIds.length / 2);
  const navBtn = (id: string) => <button key={id} onClick={() => { p.onCategory(id); p.onScroll(); }} className={`dz-fr-nav cursor-pointer ${id === p.active ? "text-white" : "text-white/60 hover:text-white"}`}>{catName(id)}</button>;
  return (
    <Frame w={w} tight>
      <div className="dz-fr-snow" aria-hidden />
      <header className="relative z-20 mx-auto w-full max-w-7xl px-4 pt-4 sm:px-8">
        <div className="flex items-center justify-between gap-3">
          <nav className="hidden flex-1 items-center gap-7 md:flex">{p.categoryIds.slice(0, half).map(navBtn)}</nav>
          <div className="mx-auto md:mx-0"><Brand name={c.name} textClass="dz-fr-script text-xl" /></div>
          <div className="flex flex-1 items-center justify-end gap-2.5">
            <nav className="mr-3 hidden items-center gap-7 md:flex">{p.categoryIds.slice(half).map(navBtn)}</nav>
            <button onClick={() => w.setOpen(true)} className="flex items-center gap-1.5 rounded-full bg-[var(--store-primary)] px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-white shadow-[0_8px_26px_-8px_var(--store-primary)] cursor-pointer"><Wallet className="h-3.5 w-3.5" />{w.text}</button>
            <button onClick={p.onProfile} aria-label="Profile" className="grid h-9 w-9 place-items-center rounded-full border border-[var(--store-line)] cursor-pointer"><User className="h-4 w-4" /></button>
          </div>
        </div>
        <div className="mt-3 flex justify-end"><AuthButtons className="justify-end" /></div>
      </header>

      <section className="relative overflow-hidden">
        <div className="relative z-10 mx-auto w-full max-w-5xl px-4 pb-44 pt-8 text-center sm:px-8 md:pb-52 md:pt-12">
          <p className="text-[11px] font-semibold uppercase tracking-[0.4em] text-[var(--store-accent)]">{c.tag || "Instant delivery"}</p>
          <h1 className="dz-fr-script mt-3 leading-[1.05] text-white" style={{ fontSize: "clamp(2.8rem, 10vw, 6rem)" }}>Merry <span className="text-[var(--store-primary)]">Christmas</span></h1>
          <p className="dz-fr-script text-xl text-white/80 sm:text-2xl">Happy New Year</p>
          <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-white/65">{c.sub}</p>
          <div className="mt-7 flex justify-center gap-3 sm:gap-5">
            {parts.map(([n, l]) => (
              <div key={l} className="flex h-[70px] w-[70px] flex-col items-center justify-center rounded-full border-2 border-white/55 bg-white/10 backdrop-blur sm:h-24 sm:w-24">
                <span className="text-xl font-extrabold tabular-nums sm:text-3xl">{left === null ? "--" : String(n).padStart(2, "0")}</span>
                <span className="text-[9px] uppercase tracking-wider text-white/70 sm:text-[10px]">{l}</span>
              </div>
            ))}
          </div>
          <button onClick={p.onScroll} className="mt-7 inline-flex items-center gap-2 rounded-full bg-[var(--store-primary)] px-7 py-3 text-[11px] font-bold uppercase tracking-[0.18em] text-white shadow-[0_12px_34px_-10px_var(--store-primary)] cursor-pointer">{c.cta}<ArrowRight className="h-4 w-4" /></button>
        </div>
        <svg className="absolute inset-x-0 bottom-0 z-0 w-full" viewBox="0 0 1200 200" preserveAspectRatio="xMidYMax slice" aria-hidden>
          <polygon points="0,150 160,60 300,140 470,40 640,140 820,70 1000,145 1200,80 1200,200 0,200" fill="#9fc3ff" opacity=".22" />
          <path d="M0,165 Q220,115 460,155 T900,145 T1200,155 L1200,200 L0,200Z" fill="#e8f1ff" />
          <path d="M0,185 Q300,158 600,182 T1200,176 L1200,200 L0,200Z" fill="#fff" />
          <g transform="translate(110,70)"><polygon points="60,0 15,70 40,70 5,120 35,120 0,160 120,160 85,120 115,120 80,70 105,70" fill="#15803d" /><rect x="52" y="160" width="16" height="14" fill="#78350f" /><circle cx="45" cy="60" r="5" fill="#ef4444" /><circle cx="75" cy="92" r="5" fill="#38bdf8" /><circle cx="40" cy="122" r="5" fill="#facc15" /></g>
          <g transform="translate(930,100)"><rect y="30" width="130" height="70" fill="#92400e" /><polygon points="-12,32 65,-14 142,32" fill="#f8fafc" /><rect x="52" y="54" width="26" height="46" fill="#451a03" /><rect x="12" y="52" width="26" height="22" fill="#fde68a" /><rect x="92" y="52" width="26" height="22" fill="#fde68a" /></g>
        </svg>
      </section>

      <section ref={p.productsRef} className="mx-auto w-full max-w-7xl scroll-mt-4 px-4 pb-10 pt-10 sm:px-8">
        <h2 className="dz-fr-script text-center text-3xl text-white sm:text-4xl">Best <span className="text-[var(--store-primary)]">Deals</span></h2>
        <nav aria-label="Categories" className="my-6 flex flex-wrap justify-center gap-2">
          {p.categoryIds.map((id) => { const I = catIcon(id); const on = id === p.active; return (
            <button key={id} onClick={() => p.onCategory(id)} className={`dz-fr-ribbon inline-flex items-center gap-2 px-5 py-2 text-[11px] font-bold uppercase tracking-wider cursor-pointer ${on ? "bg-[var(--store-primary)] text-white" : "bg-white/10 text-white/75 hover:bg-white/15"}`}><I className="h-3.5 w-3.5" />{catName(id)}</button>
          ); })}
        </nav>
        <ProductGrid p={p} cols={Math.min(p.columns, 3)} />
      </section>

      <section className="mx-auto w-full max-w-5xl px-4 pb-12 sm:px-8">
        <div className="grid gap-4 sm:grid-cols-3">
          {[[Zap, "Instant delivery", "Your key arrives in seconds after payment."], [ShieldCheck, "Safe payment", "Wallet and UPI, protected end to end."], [Headphones, "24/7 support", "Chat with us any time, even on Christmas."]].map(([I, t, d]: any) => (
            <div key={t} className="rounded-2xl border border-[var(--store-line)] bg-white/5 p-5 text-center backdrop-blur"><span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-[var(--store-primary)] text-white"><I className="h-5 w-5" /></span><b className="mt-3 block text-white">{t}</b><span className="mt-1 block text-xs text-white/60">{d}</span></div>
          ))}
        </div>
        {c.stats && (
          <ul className="mt-8 flex flex-wrap justify-center gap-x-10 gap-y-4">
            {STATS.map((s) => <li key={s.label} className="text-center"><b className="block text-xl font-bold text-white">{s.value}</b><span className="text-[10px] uppercase tracking-[0.22em] text-white/50">{s.label}</span></li>)}
          </ul>
        )}
      </section>

      <div className="bg-[var(--store-primary)] px-4 py-5 text-center text-white"><span className="inline-flex items-center gap-2 text-sm font-semibold"><Gift className="h-4 w-4" />Christmas offer sale is on. Grab your gift today!</span></div>
    </Frame>
  );
}
