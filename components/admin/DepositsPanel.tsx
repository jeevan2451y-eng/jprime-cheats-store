"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, RefreshCw, Wallet } from "lucide-react";

type Dep = { id: string; username: string; amount: number; at: string | null; balance: number | null; gateway: string | null };
const inr = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
const isToday = (iso: string | null) => !!iso && new Date(iso).toDateString() === new Date().toDateString();

function useDeposits() {
  const [rows, setRows] = useState<Dep[] | null>(null);
  const [totals, setTotals] = useState<{ today: number; week: number; month: number; weekCount: number; monthCount: number } | null>(null);
  const load = useCallback(async () => {
    try { const j = await (await fetch("/api/admin/deposits", { cache: "no-store" })).json(); setRows(j.success ? j.deposits : []); setTotals(j.success ? j.totals ?? null : null); } catch { setRows([]); }
  }, []);
  useEffect(() => { load(); }, [load]);
  return { rows, load, totals };
}

/** Small box for the Overview page: money added to wallets today. */
export function TodayDepositsCard() {
  const { rows, totals } = useDeposits();
  const today = useMemo(() => (rows ?? []).filter((d) => isToday(d.at)), [rows]);
  const total = today.reduce((s, d) => s + d.amount, 0);
  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4">
      <div className="flex items-center gap-2 text-xs text-slate-400"><Wallet className="h-4 w-4 text-sky-400" />Today's deposits</div>
      <p className="mt-2 text-2xl font-bold text-white">{rows ? inr(total) : "…"}</p>
      <p className="text-[11px] text-slate-500">{rows ? `${today.length} top-up${today.length === 1 ? "" : "s"} today` : ""}</p>
      {totals && (
        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-800 pt-3">
          <div><p className="text-[11px] text-slate-400">Last 7 days</p><p className="text-lg font-bold text-white">{inr(totals.week)}</p><p className="text-[10px] text-slate-500">{totals.weekCount} top-ups</p></div>
          <div><p className="text-[11px] text-slate-400">This month</p><p className="text-lg font-bold text-white">{inr(totals.month)}</p><p className="text-[10px] text-slate-500">{totals.monthCount} top-ups</p></div>
        </div>
      )}
    </div>
  );
}

/** Deposits tab: like Purchases, newest first, All / Today, with each user's current wallet balance. */
export default function DepositsPanel() {
  const { rows, load } = useDeposits();
  const [filter, setFilter] = useState<"all" | "today">("today");
  const [q, setQ] = useState("");
  const today = useMemo(() => (rows ?? []).filter((d) => isToday(d.at)), [rows]);
  const list = useMemo(() => {
    const base = filter === "today" ? today : rows ?? [];
    const s = q.trim().toLowerCase();
    return s ? base.filter((d) => d.username.toLowerCase().includes(s)) : base;
  }, [rows, today, filter, q]);
  const todayTotal = today.reduce((s, d) => s + d.amount, 0);

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-sm font-bold text-white"><Wallet className="h-4 w-4 text-sky-400" />Deposit Logs</h2>
        <div className="flex items-center gap-2">
          <div className="flex bg-slate-950 border border-slate-800 rounded-lg p-0.5">
            <button onClick={() => setFilter("all")} className={`text-[11px] font-semibold px-3 py-1.5 rounded-md cursor-pointer ${filter === "all" ? "bg-slate-800 text-white" : "text-slate-500"}`}>All ({rows?.length ?? 0})</button>
            <button onClick={() => setFilter("today")} className={`text-[11px] font-semibold px-3 py-1.5 rounded-md cursor-pointer ${filter === "today" ? "bg-emerald-600 text-white" : "text-slate-500"}`}>Today ({today.length})</button>
          </div>
          <button onClick={load} aria-label="Refresh" className="p-2 rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 cursor-pointer"><RefreshCw className="h-4 w-4" /></button>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3"><p className="text-[11px] text-slate-400">Today's total deposit</p><p className="text-lg font-bold text-emerald-300">{inr(todayTotal)}</p></div>
        <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3"><p className="text-[11px] text-slate-400">Today's top-ups</p><p className="text-lg font-bold text-white">{today.length}</p></div>
      </div>
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search username" className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-indigo-500" />
      <div className="max-h-[560px] overflow-y-auto custom-scrollbar space-y-2.5">
        {!rows ? <div className="py-8 flex justify-center"><Loader2 className="h-5 w-5 animate-spin text-slate-400" /></div>
          : list.length === 0 ? <p className="text-xs text-slate-500 py-8 text-center">No deposits to show.</p>
          : list.map((d, i) => (
            <div key={d.id || i} className="bg-slate-950/50 border border-slate-800 rounded-xl p-3.5 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-amber-300 truncate">@{d.username}</p>
                <p className="text-[11px] text-slate-500">{d.at ? new Date(d.at).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "Time not saved"}{d.gateway ? ` · ${d.gateway}` : ""}</p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-sm font-bold text-emerald-300">+{inr(d.amount)}</p>
                <p className="text-[11px] text-slate-400">Balance now {d.balance === null ? "-" : inr(d.balance)}</p>
              </div>
            </div>
          ))}
      </div>
    </div>
  );
}
