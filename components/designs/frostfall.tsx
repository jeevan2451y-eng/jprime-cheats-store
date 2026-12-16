"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Gift, Headphones, ShieldCheck, User, Wallet, Zap } from "lucide-react";
import { AuthButtons } from "@/components/auth-buttons";
import { KeyResetLink } from "@/components/key-reset-link";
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

function Tree({ s = 1 }: { s?: number }) {
  return (
    <svg width={90 * s} height={140 * s} viewBox="0 0 90 140" aria-hidden>
      <polygon points="45,4 14,52 76,52" fill="#1f6b3a" /><polygon points="45,28 8,86 82,86" fill="#23803f" /><polygon points="45,56 2,122 88,122" fill="#2a9348" />
      <rect x="39" y="122" width="12" height="16" fill="#7c4a1e" />
      <path d="M8,52 Q45,40 76,52 L68,58 Q45,48 16,58Z M4,86 Q45,70 80,86 L72,94 Q45,80 12,94Z" fill="#fff" opacity=".9" />
      <circle cx="30" cy="70" r="4" fill="#e11d2e" /><circle cx="60" cy="100" r="4" fill="#facc15" /><circle cx="28" cy="108" r="4" fill="#e11d2e" />
    </svg>
  );
}
function Snowman({ s = 1 }: { s?: number }) {
  return (
    <svg width={120 * s} height={190 * s} viewBox="0 0 120 190" aria-hidden>
      <circle cx="60" cy="140" r="42" fill="#fff" stroke="#d6dde6" strokeWidth="2" />
      <circle cx="60" cy="86" r="30" fill="#fff" stroke="#d6dde6" strokeWidth="2" />
      <circle cx="60" cy="44" r="22" fill="#fff" stroke="#d6dde6" strokeWidth="2" />
      <rect x="34" y="16" width="52" height="8" rx="2" fill="#111827" /><rect x="42" y="-4" width="36" height="22" rx="2" fill="#111827" /><rect x="42" y="10" width="36" height="5" fill="#e11d2e" />
      <circle cx="52" cy="42" r="2.6" fill="#111827" /><circle cx="68" cy="42" r="2.6" fill="#111827" /><polygon points="60,48 80,52 60,55" fill="#f97316" />
      <path d="M40,62 Q60,74 80,62 L82,72 Q60,84 38,72Z" fill="#e11d2e" />
      <circle cx="60" cy="96" r="3" fill="#111827" /><circle cx="60" cy="112" r="3" fill="#111827" /><circle cx="60" cy="128" r="3" fill="#111827" />
      <path d="M32,86 L6,66 M88,86 L114,68" stroke="#7c4a1e" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}
function GiftBox({ s = 1 }: { s?: number }) {
  return (
    <svg width={110 * s} height={110 * s} viewBox="0 0 110 110" aria-hidden>
      <rect x="10" y="44" width="90" height="58" rx="4" fill="#e11d2e" /><rect x="6" y="32" width="98" height="18" rx="4" fill="#be123c" />
      <rect x="49" y="32" width="12" height="70" fill="#facc15" />
      <path d="M55,32 C30,2 14,24 55,32 C96,24 80,2 55,32Z" fill="#facc15" />
    </svg>
  );
}
function Santa({ s = 1 }: { s?: number }) {
  return (
    <svg width={170 * s} height={240 * s} viewBox="0 0 170 240" aria-hidden>
      <ellipse cx="85" cy="232" rx="62" ry="7" fill="#000" opacity=".1" />
      <ellipse cx="58" cy="224" rx="24" ry="11" fill="#1f2937" /><ellipse cx="112" cy="224" rx="24" ry="11" fill="#1f2937" />
      <rect x="44" y="176" width="28" height="46" rx="12" fill="#c81d2b" /><rect x="98" y="176" width="28" height="46" rx="12" fill="#c81d2b" />
      <path d="M22,182 C8,112 36,78 85,78 C134,78 162,112 148,182 Z" fill="#e11d2e" />
      <path d="M18,176 Q85,196 152,176 L156,194 Q85,216 14,194Z" fill="#fff" />
      <rect x="77" y="92" width="16" height="92" rx="5" fill="#fff" />
      <path d="M26,144 Q85,160 144,144 L145,160 Q85,176 25,160Z" fill="#1f2937" /><rect x="71" y="145" width="28" height="22" rx="4" fill="#facc15" /><rect x="77" y="151" width="16" height="10" rx="2" fill="#1f2937" />
      <path d="M38,104 C10,92 6,60 22,44" stroke="#e11d2e" strokeWidth="24" strokeLinecap="round" fill="none" /><circle cx="22" cy="40" r="13" fill="#fff" />
      <path d="M132,106 C158,118 160,146 146,166" stroke="#e11d2e" strokeWidth="24" strokeLinecap="round" fill="none" /><circle cx="146" cy="170" r="13" fill="#fff" />
      <path d="M130,164 C120,128 168,126 166,166 C166,200 134,204 130,164Z" fill="#92400e" /><path d="M134,138 Q148,128 162,138" stroke="#e11d2e" strokeWidth="6" fill="none" /><circle cx="148" cy="146" r="4" fill="#facc15" />
      <circle cx="85" cy="58" r="32" fill="#fcd9bd" />
      <circle cx="66" cy="68" r="7" fill="#f9a8a0" opacity=".75" /><circle cx="104" cy="68" r="7" fill="#f9a8a0" opacity=".75" />
      <path d="M52,66 C44,108 66,126 85,126 C104,126 126,108 118,66 C110,92 98,96 85,96 C72,96 60,92 52,66Z" fill="#fff" />
      <path d="M62,80 C62,70 80,70 85,80 C90,70 108,70 108,80 C108,92 90,92 85,86 C80,92 62,92 62,80Z" fill="#fff" stroke="#e5e7eb" strokeWidth="1.5" />
      <path d="M66,52 Q73,46 80,52 M90,52 Q97,46 104,52" stroke="#1f2937" strokeWidth="3.2" strokeLinecap="round" fill="none" />
      <circle cx="85" cy="68" r="7" fill="#f4978e" />
      <path d="M62,46 Q85,36 108,46" stroke="#fff" strokeWidth="9" strokeLinecap="round" fill="none" />
      <path d="M50,48 C48,14 70,2 92,6 C112,10 120,30 118,48Z" fill="#e11d2e" />
      <path d="M92,6 C118,0 140,14 134,42" stroke="#e11d2e" strokeWidth="14" strokeLinecap="round" fill="none" /><circle cx="134" cy="46" r="10" fill="#fff" />
      <rect x="46" y="40" width="76" height="16" rx="8" fill="#fff" />
    </svg>
  );
}
function Gifts({ s = 1 }: { s?: number }) {
  return (
    <svg width={150 * s} height={90 * s} viewBox="0 0 150 90" aria-hidden>
      <rect x="4" y="46" width="52" height="42" rx="3" fill="#16a34a" /><rect x="26" y="46" width="8" height="42" fill="#fde047" /><rect x="2" y="40" width="56" height="10" rx="3" fill="#15803d" />
      <rect x="60" y="30" width="46" height="58" rx="3" fill="#e11d2e" /><rect x="79" y="30" width="8" height="58" fill="#fde047" /><rect x="58" y="24" width="50" height="10" rx="3" fill="#be123c" /><path d="M83,24 C66,2 56,18 83,24 C110,18 100,2 83,24Z" fill="#fde047" />
      <rect x="108" y="56" width="38" height="32" rx="3" fill="#2563eb" /><rect x="123" y="56" width="8" height="32" fill="#fff" /><rect x="106" y="50" width="42" height="9" rx="3" fill="#1d4ed8" />
    </svg>
  );
}
function House() {
  return (
    <svg width="130" height="110" viewBox="0 0 130 110" aria-hidden>
      <rect x="10" y="40" width="110" height="64" fill="#b45309" /><polygon points="0,42 65,0 130,42" fill="#fff" stroke="#d6dde6" strokeWidth="2" />
      <rect x="52" y="62" width="26" height="42" fill="#451a03" /><rect x="20" y="56" width="22" height="20" fill="#fde68a" /><rect x="88" y="56" width="22" height="20" fill="#fde68a" />
    </svg>
  );
}

/** FROSTFALL (private, owner's main website only): light white + red Christmas store. Snowy hero with trees, house and snowman, script headings, red countdown circles, key-reset button above the category tabs, alternating white/grey bands, red offer band. */
export function Frostfall(p: DesignProps) {
  const c = useCopy(); const w = useWallet(); const left = useXmasCountdown();
  const q = left ?? 0;
  const parts: [number, string][] = [[Math.floor(q / 864e5), "Days"], [Math.floor(q / 36e5) % 24, "Hours"], [Math.floor(q / 6e4) % 60, "Minutes"], [Math.floor(q / 1e3) % 60, "Seconds"]];
  const navBtn = (id: string) => <button key={id} onClick={() => { p.onCategory(id); p.onScroll(); }} className={`dz-fr-nav cursor-pointer rounded px-3.5 py-1.5 ${id === p.active ? "bg-[var(--store-primary)] text-white" : "text-[var(--store-fg)] hover:text-[var(--store-primary)]"}`}>{catName(id)}</button>;
  return (
    <Frame w={w} tight>
      <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Great+Vibes&family=Poppins:wght@400;600;700&display=swap" />
      <header className="relative z-20 mx-auto w-full max-w-7xl px-4 pt-4 sm:px-8">
        <div className="flex flex-col items-center gap-3 md:flex-row md:justify-between">
          <Brand name={c.name} size={40} textClass="dz-fr-script text-3xl !font-normal text-[var(--store-primary)]" />
          <nav className="hidden items-center gap-1.5 md:flex">{p.categoryIds.map(navBtn)}</nav>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button onClick={() => w.setOpen(true)} className="flex items-center gap-1.5 rounded bg-[var(--store-primary)] px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-white cursor-pointer"><Wallet className="h-3.5 w-3.5" />{w.text}</button>
            <button onClick={p.onProfile} aria-label="Profile" className="grid h-9 w-9 place-items-center rounded-full border border-[var(--store-line)] cursor-pointer"><User className="h-4 w-4" /></button>
            <AuthButtons className="justify-center" />
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden bg-gradient-to-b from-[#e8eef5] to-white">
        <div className="pointer-events-none absolute bottom-0 left-0 hidden items-end gap-1 sm:flex"><Tree s={1.2} /><Tree s={0.8} /></div>
        <div className="pointer-events-none absolute bottom-0 right-0 hidden items-end gap-2 sm:flex"><House /><Tree s={1} /></div>
        <div className="pointer-events-none absolute bottom-0 right-[9%] z-10 hidden items-end gap-1 md:flex"><Gifts s={0.8} /><Santa s={1.15} /></div>
        <div className="pointer-events-none absolute bottom-0 left-[8%] z-10 hidden items-end md:flex"><Snowman s={1.1} /><Gifts s={0.7} /></div>
        <div className="relative z-10 mx-auto w-full max-w-4xl px-4 pb-24 pt-10 text-center sm:px-8 md:pb-28 md:pt-14">
          <p className="text-[11px] font-semibold uppercase tracking-[0.4em] text-[var(--store-accent)]">{c.tag || "Instant delivery"}</p>
          <h1 className="dz-fr-script mt-2 leading-[1.05] text-[var(--store-primary)]" style={{ fontSize: "clamp(3rem, 11vw, 6.5rem)" }}>Merry Christmas</h1>
          <p className="text-xl font-semibold text-[var(--store-fg)] sm:text-2xl">Celebrate &amp; Wish</p>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[var(--store-fg)]/70">{c.sub}</p>
          <p className="mt-6 text-sm font-semibold text-[var(--store-fg)]">Christmas is coming!</p>
          <div className="mt-3 flex justify-center gap-3 sm:gap-5">
            {parts.map(([n, l]) => (
              <div key={l} className="flex h-[70px] w-[70px] flex-col items-center justify-center rounded-full bg-[var(--store-primary)] text-white shadow-lg sm:h-24 sm:w-24">
                <span className="text-xl font-extrabold tabular-nums sm:text-3xl">{left === null ? "--" : String(n).padStart(2, "0")}</span>
                <span className="text-[9px] uppercase tracking-wider sm:text-[10px]">{l}</span>
              </div>
            ))}
          </div>
          <button onClick={p.onScroll} className="mt-7 inline-flex items-center gap-2 rounded bg-[var(--store-primary)] px-7 py-3 text-[11px] font-bold uppercase tracking-[0.18em] text-white cursor-pointer">{c.cta}<ArrowRight className="h-4 w-4" /></button>
        </div>
        <svg className="absolute inset-x-0 bottom-0 z-0 w-full" viewBox="0 0 1200 80" preserveAspectRatio="none" aria-hidden><path d="M0,40 Q200,0 420,36 T820,30 T1200,34 L1200,80 L0,80Z" fill="#fff" /></svg>
      </section>

      <section ref={p.productsRef} className="mx-auto w-full max-w-7xl scroll-mt-4 px-4 pb-12 pt-8 sm:px-8">
        <h2 className="dz-fr-script text-center text-4xl text-[var(--store-primary)] sm:text-5xl">Best Deals</h2>
        <div className="mt-4"><KeyResetLink /></div>
        <nav aria-label="Categories" className="mb-8 flex flex-wrap justify-center gap-2">
          {p.categoryIds.map((id) => { const I = catIcon(id); const on = id === p.active; return (
            <button key={id} onClick={() => p.onCategory(id)} className={`dz-fr-label inline-flex items-center gap-2 rounded px-6 py-2.5 text-[11px] cursor-pointer ${on ? "" : "!bg-[var(--store-surface)] !text-[var(--store-fg)] border border-[var(--store-line)]"}`}><I className="h-3.5 w-3.5" />{catName(id)}</button>
          ); })}
        </nav>
        <ProductGrid p={p} cols={Math.min(p.columns, 3)} />
      </section>

      <section className="bg-[var(--store-surface)] px-4 py-12 sm:px-8">
        <div className="mx-auto flex max-w-5xl flex-col items-center gap-8 md:flex-row md:justify-between">
          <div className="max-w-md">
            <h3 className="dz-fr-script text-3xl text-[var(--store-primary)]">Instant Delivery</h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--store-fg)]/70">Your key arrives in seconds after payment. Safe wallet and UPI checkout, with friendly support all day, even on Christmas.</p>
            <ul className="mt-4 space-y-2 text-sm font-semibold text-[var(--store-fg)]">
              {[[Zap, "Instant key delivery"], [ShieldCheck, "Safe payments"], [Headphones, "24/7 support"]].map(([I, t]: any) => <li key={t} className="flex items-center gap-2"><span className="grid h-7 w-7 place-items-center rounded-full bg-[var(--store-primary)] text-white"><I className="h-3.5 w-3.5" /></span>{t}</li>)}
            </ul>
          </div>
          <div className="flex items-end gap-4"><Santa s={0.9} /><Gifts s={1} /><Snowman s={0.9} /></div>
        </div>
        {c.stats && (
          <ul className="mx-auto mt-10 flex max-w-5xl flex-wrap justify-center gap-x-10 gap-y-4">
            {STATS.map((s) => <li key={s.label} className="text-center"><b className="block text-xl font-bold text-[var(--store-primary)]">{s.value}</b><span className="text-[10px] uppercase tracking-[0.22em] text-[var(--store-fg)]/55">{s.label}</span></li>)}
          </ul>
        )}
      </section>

      <div className="bg-[var(--store-primary)] px-4 py-6 text-center text-white"><span className="inline-flex items-center gap-2 text-sm font-semibold"><Gift className="h-4 w-4" />Christmas offer sale is on. Grab your gift today!</span></div>
    </Frame>
  );
}
