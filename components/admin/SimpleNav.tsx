"use client";

import { Menu, X } from "lucide-react";

type Tab = { id: string; label: string; icon: any; count?: number };
const GROUPS: { title: string; ids: string[] }[] = [
  { title: "Main menu", ids: ["overview", "guide", "subscription", "inventory", "purchases", "deposits", "users"] },
  { title: "Selling", ids: ["products", "pricing", "status", "vip", "api", "substores"] },
  { title: "Bot & payments", ids: ["shopbot", "gateway", "telegram"] },
  { title: "Store", ids: ["branding", "domain", "coadmins", "guildapi", "sarif"] },
];

/** Simple admin menu: one clean slide-out list instead of many tabs. */
export default function SimpleNav({ tabs, active, onSelect, open, setOpen, name }: { tabs: Tab[]; active: string; onSelect: (id: string) => void; open: boolean; setOpen: (v: boolean) => void; name: string }) {
  const used = new Set<string>();
  const groups = GROUPS.map((g) => ({ title: g.title, items: g.ids.map((id) => tabs.find((t) => t.id === id)).filter(Boolean) as Tab[] })).filter((g) => g.items.length);
  groups.forEach((g) => g.items.forEach((t) => used.add(t.id)));
  const rest = tabs.filter((t) => !used.has(t.id));
  if (rest.length) groups.push({ title: "More", items: rest });
  const cur = tabs.find((t) => t.id === active)?.label ?? "Menu";
  return (
    <>
      <div className="border-b border-violet-500/20 bg-gradient-to-r from-[#12051f] to-[#0A0E14]">
        <div className="max-w-7xl mx-auto px-4 md:px-8 py-2.5 flex items-center justify-between">
          <span className="text-sm font-bold text-white">{cur}</span>
          <button type="button" onClick={() => setOpen(true)} aria-label="Open menu" className="h-9 w-9 flex items-center justify-center rounded-xl border border-violet-500/30 bg-violet-500/10 text-violet-200 cursor-pointer"><Menu className="h-4 w-4" /></button>
        </div>
      </div>
      {open && (
        <div className="fixed inset-0 z-[60]">
          <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <aside className="absolute right-0 top-0 h-full w-[300px] max-w-[85vw] overflow-y-auto border-l border-violet-500/30 bg-gradient-to-b from-[#1a0b2e] to-[#0b0614] p-3 shadow-2xl">
            <div className="flex items-center justify-between px-1 pb-3">
              <div className="min-w-0"><div className="truncate text-sm font-bold text-white">{name}</div><div className="text-[10px] uppercase tracking-widest text-violet-300/70">Admin panel</div></div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="h-9 w-9 flex items-center justify-center rounded-xl bg-white/5 text-slate-200 cursor-pointer"><X className="h-4 w-4" /></button>
            </div>
            {groups.map((g) => (
              <div key={g.title} className="mb-3">
                <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-widest text-slate-500">{g.title}</div>
                {g.items.map((t) => {
                  const Icon = t.icon; const on = active === t.id;
                  return (
                    <button key={t.id} type="button" onClick={() => { onSelect(t.id); setOpen(false); window.scrollTo({ top: 0 }); }}
                      className={`mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold cursor-pointer ${on ? "bg-gradient-to-r from-violet-600 to-indigo-500 text-white" : "text-slate-200 hover:bg-white/5"}`}>
                      <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${on ? "bg-white/20" : "bg-white/5"}`}><Icon className="h-4 w-4" /></span>
                      <span className="flex-1 min-w-0 truncate">{t.label}</span>
                      {t.count !== undefined && <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px]">{t.count}</span>}
                    </button>
                  );
                })}
              </div>
            ))}
          </aside>
        </div>
      )}
    </>
  );
}
