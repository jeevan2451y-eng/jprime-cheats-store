"use client";

/**
 * Festival Mode: site-wide celebration (colours + falling animation + top lights + welcome pop-up).
 * Pure client-side decoration. It never reads or writes any account/payment data.
 */
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { installFetchCache } from "@/lib/fetch-cache";

type S = {
  name: string; emoji: string; c1: string; c2: string; glow: string; lights: string[];
  glyphs: string[]; kind: "snow" | "rise" | "fall"; title: string; sub: string; badge: string;
};
export const SEASON_INFO: Record<string, S> = {
  christmas: { name: "Christmas", emoji: "🎄", c1: "#dc2626", c2: "#16a34a", glow: "#ef4444", lights: ["#ef4444", "#22c55e", "#facc15", "#38bdf8"], glyphs: ["❄", "❅", "❆", "•"], kind: "snow", title: "Merry Christmas!", sub: "Enjoy the ultimate Christmas offer sale, going on now.", badge: "🎄 Merry Christmas" },
  diwali: { name: "Diwali", emoji: "🪔", c1: "#f59e0b", c2: "#ea580c", glow: "#fbbf24", lights: ["#fbbf24", "#f97316", "#ef4444", "#fde047"], glyphs: ["✦", "✧", "•", "🪔"], kind: "rise", title: "Happy Diwali!", sub: "Light up your game with our festival offers.", badge: "🪔 Happy Diwali" },
  offer: { name: "Special Offer", emoji: "🔥", c1: "#e11d48", c2: "#f97316", glow: "#fb7185", lights: ["#fb7185", "#fbbf24", "#f97316"], glyphs: ["%", "★", "•", "🏷"], kind: "fall", title: "Special Offer Sale!", sub: "Limited time deals on every product. Grab them now.", badge: "🔥 Special Offer" },
  newyear: { name: "New Year", emoji: "🎆", c1: "#6366f1", c2: "#d946ef", glow: "#a78bfa", lights: ["#818cf8", "#e879f9", "#facc15", "#22d3ee"], glyphs: ["✦", "★", "•", "✺"], kind: "fall", title: "Happy New Year!", sub: "New year, new wins. Enjoy our celebration offers.", badge: "🎆 Happy New Year" },
  pongal: { name: "Pongal", emoji: "🌾", c1: "#eab308", c2: "#16a34a", glow: "#facc15", lights: ["#facc15", "#84cc16", "#f97316"], glyphs: ["✿", "❀", "•", "🌾"], kind: "fall", title: "Happy Pongal!", sub: "Pongalo Pongal! Celebrate with our festival offers.", badge: "🌾 Happy Pongal" },
};

const mix = (c: string, p: number, w: string) => `color-mix(in srgb, ${c} ${p}%, ${w})`;
const scale = (n: string, v: string) =>
  `--color-${n}-200:${mix(v, 35, "#fff")};--color-${n}-300:${mix(v, 55, "#fff")};--color-${n}-400:${mix(v, 78, "#fff")};--color-${n}-500:${v};--color-${n}-600:${mix(v, 86, "#000")};--color-${n}-700:${mix(v, 68, "#000")};`;

function seasonCss(s: S) {
  return `html[data-season]{${scale("violet", s.c1)}${scale("fuchsia", s.c2)}}
html[data-season] body::before{content:"";position:fixed;inset:0;z-index:0;pointer-events:none;background:radial-gradient(60% 40% at 10% 0%,${mix(s.c1, 22, "transparent")},transparent 70%),radial-gradient(50% 40% at 95% 10%,${mix(s.c2, 18, "transparent")},transparent 70%)}
.sfx-lights{position:fixed;top:0;left:0;right:0;height:14px;z-index:70;pointer-events:none;display:flex;justify-content:space-between;overflow:hidden}
.sfx-lights i{width:8px;height:8px;border-radius:50%;margin-top:3px;animation:sfxb 1.6s ease-in-out infinite;box-shadow:0 0 8px 2px currentColor;background:currentColor}
@keyframes sfxb{0%,100%{opacity:.35;transform:scale(.8)}50%{opacity:1;transform:scale(1.15)}}
.sfx-badge{position:fixed;left:12px;bottom:12px;z-index:60;padding:6px 12px;border-radius:999px;font-size:12px;font-weight:600;color:#fff;background:linear-gradient(90deg,${s.c1},${s.c2});box-shadow:0 6px 22px -6px ${s.glow};pointer-events:none;animation:sfxf 3s ease-in-out infinite}
@keyframes sfxf{0%,100%{transform:translateY(0)}50%{transform:translateY(-4px)}}
.sfx-wrap{position:fixed;inset:0;z-index:100;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.6);backdrop-filter:blur(4px);animation:sfxi .35s ease both;cursor:pointer}
.sfx-card{position:relative;max-width:min(92vw,420px);padding:34px 26px;border-radius:26px;text-align:center;color:#fff;background:linear-gradient(160deg,${mix(s.c1, 55, "#0b0b14")},${mix(s.c2, 40, "#0b0b14")});border:1px solid ${mix(s.glow, 60, "transparent")};box-shadow:0 0 70px -10px ${s.glow};animation:sfxp .7s cubic-bezier(.2,1.4,.4,1) both}
.sfx-emo{font-size:64px;line-height:1;animation:sfxs 2s ease-in-out infinite}
.sfx-card h2{margin:12px 0 4px;font-size:26px;font-weight:800;letter-spacing:.2px}
.sfx-card p{margin:6px 0;font-size:14px;opacity:.92}
.sfx-card small{display:block;margin-top:14px;font-size:11px;opacity:.6}
.sfx-card::after{content:"";position:absolute;inset:-2px;border-radius:28px;background:conic-gradient(from 0deg,transparent,${s.glow},transparent 40%);z-index:-1;animation:sfxr 4s linear infinite;filter:blur(10px);opacity:.6}
@keyframes sfxi{from{opacity:0}to{opacity:1}}
@keyframes sfxp{from{opacity:0;transform:scale(.6) translateY(30px)}to{opacity:1;transform:none}}
@keyframes sfxs{0%,100%{transform:rotate(-8deg) scale(1)}50%{transform:rotate(8deg) scale(1.12)}}
@keyframes sfxr{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.sfx-lights i,.sfx-badge,.sfx-emo,.sfx-card::after{animation:none}}`;
}

export function SeasonFX({ season, store }: { season: string; store: string }) {
  const s = SEASON_INFO[season];
  const path = usePathname();
  const origDesign = useRef<string | null>(null);
  // the admin panel is always dark: switch the store design off there so light designs never make it unreadable
  useEffect(() => { installFetchCache(); }, []);
  useEffect(() => {
    const el = document.documentElement;
    if (origDesign.current === null) origDesign.current = el.getAttribute("data-design") || "classic";
    if ((path || "").startsWith("/admin")) el.setAttribute("data-design", "classic");
    else el.setAttribute("data-design", origDesign.current);
  }, [path]);
  const cv = useRef<HTMLCanvasElement>(null);
  const [welcome, setWelcome] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    let u: string | null = null;
    try { u = sessionStorage.getItem("jp_welcome"); sessionStorage.removeItem("jp_welcome"); } catch {}
    if (s && u !== null) setWelcome(u);
  }, [s]);

  useEffect(() => {
    if (!s) return;
    document.documentElement.setAttribute("data-season", season);
    return () => document.documentElement.removeAttribute("data-season");
  }, [s, season]);

  useEffect(() => {
    if (!welcome && welcome !== "") return;
    const t = setTimeout(() => setWelcome(null), 6500);
    return () => clearTimeout(t);
  }, [welcome]);

  useEffect(() => {
    if (!s || !cv.current) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const c = cv.current, g = c.getContext("2d");
    if (!g) return;
    const small = window.innerWidth < 640;
    const N = small ? 26 : 48;
    let w = 0, h = 0, raf = 0, on = true;
    const size = () => { w = c.width = window.innerWidth; h = c.height = window.innerHeight; };
    size();
    const mk = (init: boolean) => ({
      x: Math.random() * w, y: init ? Math.random() * h : (s.kind === "rise" ? h + 10 : -12),
      r: 6 + Math.random() * 10, v: 0.5 + Math.random() * 1.1, d: Math.random() * Math.PI * 2,
      g: s.glyphs[Math.floor(Math.random() * s.glyphs.length)], col: s.kind === "snow" ? "#ffffff" : s.lights[Math.floor(Math.random() * s.lights.length)],
    });
    const ps = Array.from({ length: N }, () => mk(true));
    const loop = () => {
      if (!on) return;
      g.clearRect(0, 0, w, h);
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i];
        p.d += 0.02; p.x += Math.sin(p.d) * 0.6;
        p.y += s.kind === "rise" ? -p.v : p.v;
        g.globalAlpha = 0.85; g.fillStyle = p.col; g.font = `${p.r}px sans-serif`;
        if (p.g === "•") { g.beginPath(); g.arc(p.x, p.y, p.r / 4, 0, 7); g.fill(); } else g.fillText(p.g, p.x, p.y);
        if (p.y > h + 14 || p.y < -20) ps[i] = mk(false);
      }
      raf = requestAnimationFrame(loop);
    };
    const vis = () => { on = !document.hidden; if (on) { cancelAnimationFrame(raf); raf = requestAnimationFrame(loop); } };
    document.addEventListener("visibilitychange", vis);
    window.addEventListener("resize", size);
    raf = requestAnimationFrame(loop);
    return () => { on = false; cancelAnimationFrame(raf); document.removeEventListener("visibilitychange", vis); window.removeEventListener("resize", size); };
  }, [s]);

  if (!s || !mounted) return null;
  const bulbs = Array.from({ length: 40 });
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: seasonCss(s) }} />
      <canvas ref={cv} aria-hidden style={{ position: "fixed", inset: 0, zIndex: 45, pointerEvents: "none" }} />
      <div className="sfx-lights" aria-hidden>
        {bulbs.map((_, i) => <i key={i} style={{ color: s.lights[i % s.lights.length], animationDelay: `${(i % 7) * 0.22}s` }} />)}
      </div>
      <div className="sfx-badge" aria-hidden>{s.badge}</div>
      {welcome !== null && (
        <div className="sfx-wrap" role="dialog" aria-label="Welcome" onClick={() => setWelcome(null)}>
          <div className="sfx-card">
            <div className="sfx-emo">{s.emoji}</div>
            <h2>{s.title}</h2>
            <p>Welcome to <b>{store}</b>{welcome ? `, ${welcome}` : ""}!</p>
            <p>{s.sub}</p>
            <small>Tap anywhere to continue</small>
          </div>
        </div>
      )}
    </>
  );
}
