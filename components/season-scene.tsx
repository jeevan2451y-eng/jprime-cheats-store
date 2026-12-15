"use client";

/** Festival scene on the home page: snowy village + live countdown (Christmas / New Year / Pongal). */
import { useEffect, useState } from "react";
import { useBrand } from "./brand-provider";
import { SEASON_INFO } from "./season-fx";

const TARGET: Record<string, [number, number]> = { christmas: [11, 25], newyear: [0, 1], pongal: [0, 14] };
const WORDS: Record<string, string> = { christmas: "Christmas is Coming!", newyear: "New Year is Coming!", pongal: "Pongal is Coming!" };

function next(m: number, d: number) {
  const n = new Date();
  let t = new Date(n.getFullYear(), m, d, 0, 0, 0);
  if (t.getTime() + 864e5 < n.getTime()) t = new Date(n.getFullYear() + 1, m, d, 0, 0, 0);
  return t.getTime();
}

export function SeasonScene({ onShop }: { onShop?: () => void }) {
  const season = (useBrand() as { season?: string }).season || "none";
  const s = SEASON_INFO[season];
  const [left, setLeft] = useState<number | null>(null);
  const tg = TARGET[season];
  useEffect(() => {
    if (!tg) return;
    const t = next(tg[0], tg[1]);
    const tick = () => setLeft(Math.max(0, t - Date.now()));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [tg]);
  if (!s) return null;
  const q = left ?? 0;
  const parts: [number, string][] = [[Math.floor(q / 864e5), "Days"], [Math.floor(q / 36e5) % 24, "Hours"], [Math.floor(q / 6e4) % 60, "Minutes"], [Math.floor(q / 1e3) % 60, "Seconds"]];
  const isXmas = season === "christmas";
  return (
    <section className="relative mx-auto my-6 w-[calc(100%-2rem)] max-w-6xl overflow-hidden rounded-3xl border border-white/10" style={{ background: "linear-gradient(180deg,#0b1d4a 0%,#13336f 55%,#1d4a8a 100%)" }}>
      <div className="absolute inset-x-0 top-0 h-3" style={{ background: "repeating-linear-gradient(90deg,#fff 0 14px,transparent 14px 22px)", opacity: 0.85, maskImage: "linear-gradient(#000,transparent)" }} aria-hidden />
      <div className="relative z-10 px-5 pt-10 pb-40 text-center text-white sm:pb-44">
        <p className="text-[11px] uppercase tracking-[0.3em] text-white/70">{s.name} celebration</p>
        <h2 className="mt-2 text-3xl font-extrabold sm:text-5xl" style={{ fontFamily: "Georgia,'Times New Roman',serif" }}>{TARGET[season] ? WORDS[season] : s.title}</h2>
        <p className="mx-auto mt-2 max-w-xl text-sm text-white/80">{s.sub}</p>
        {TARGET[season] && left !== null && (
          <div className="mt-6 flex justify-center gap-3 sm:gap-5">
            {parts.map(([n, l]) => (
              <div key={l} className="flex h-[74px] w-[74px] flex-col items-center justify-center rounded-full border-2 border-white/60 bg-white/10 backdrop-blur sm:h-24 sm:w-24">
                <span className="text-xl font-extrabold tabular-nums sm:text-3xl">{String(n).padStart(2, "0")}</span>
                <span className="text-[10px] uppercase tracking-wider text-white/70">{l}</span>
              </div>
            ))}
          </div>
        )}
        {onShop && <button onClick={onShop} className="mt-6 rounded-full px-6 py-2.5 text-sm font-bold text-white shadow-lg transition hover:scale-105" style={{ background: `linear-gradient(90deg,${s.c1},${s.c2})` }}>{s.emoji} Shop festival deals</button>}
      </div>
      <svg className="absolute inset-x-0 bottom-0 w-full" viewBox="0 0 1200 190" preserveAspectRatio="xMidYMax slice" aria-hidden>
        <polygon points="0,150 160,60 300,140 470,40 640,140 820,70 1000,145 1200,80 1200,190 0,190" fill="#cfe3ff" opacity=".35" />
        <path d="M0,160 Q220,110 460,150 T900,140 T1200,150 L1200,190 L0,190Z" fill="#eaf3ff" />
        <path d="M0,178 Q300,150 600,175 T1200,170 L1200,190 L0,190Z" fill="#fff" />
        {isXmas && (
          <g>
            <g transform="translate(150,60)">
              <polygon points="60,0 15,70 40,70 5,120 35,120 0,160 120,160 85,120 115,120 80,70 105,70" fill="#15803d" />
              <rect x="52" y="160" width="16" height="14" fill="#78350f" />
              <polygon points="60,-10 64,0 75,0 66,6 70,16 60,10 50,16 54,6 45,0 56,0" fill="#facc15" />
              <circle cx="45" cy="60" r="5" fill="#ef4444" /><circle cx="75" cy="90" r="5" fill="#38bdf8" /><circle cx="40" cy="120" r="5" fill="#facc15" /><circle cx="82" cy="140" r="5" fill="#ef4444" />
            </g>
            <g transform="translate(900,92)">
              <rect x="0" y="30" width="130" height="68" fill="#92400e" /><rect x="0" y="30" width="130" height="8" fill="#78350f" />
              <polygon points="-12,32 65,-14 142,32" fill="#f8fafc" /><rect x="52" y="52" width="26" height="46" fill="#451a03" />
              <rect x="12" y="50" width="26" height="22" fill="#fde68a" /><rect x="92" y="50" width="26" height="22" fill="#fde68a" />
            </g>
          </g>
        )}
      </svg>
    </section>
  );
}
