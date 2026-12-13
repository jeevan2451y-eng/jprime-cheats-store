"use client";

import { useState } from "react";

const field = "bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-indigo-500";

/** Look up a customer's Guild Glory credits and add / remove credits (e.g. a credit that was ALSO refunded to the wallet). */
export default function GuildCreditsTool() {
  const [username, setUsername] = useState("");
  const [amount, setAmount] = useState("1");
  const [credits, setCredits] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function run(action: "view" | "add" | "remove") {
    if (action === "remove" && !window.confirm(`Remove ${amount} credit(s) from ${username}?`)) return;
    setBusy(true); setMsg(null);
    try {
      const j = await (await fetch("/api/admin/guild-credits", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, action, amount: Number(amount) }) })).json();
      if (j.success) { setCredits(j.credits); if (action !== "view") setMsg({ ok: true, text: "Done." }); } else setMsg({ ok: false, text: j.error || "Failed." });
    } catch { setMsg({ ok: false, text: "Network error." }); }
    setBusy(false);
  }
  return (
    <div className="mt-8 max-w-xl space-y-3 rounded-xl border border-slate-800 p-4">
      <h3 className="text-sm font-bold text-white">Guild Glory credits of a customer</h3>
      <div className="flex flex-wrap gap-2">
        <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="username" className={`${field} flex-1 min-w-[140px]`} />
        <button disabled={busy || !username.trim()} onClick={() => run("view")} className="rounded-lg bg-slate-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-40">Check</button>
      </div>
      {credits !== null && <div className="text-sm text-slate-200">Credits now: <b>{credits}</b></div>}
      <div className="flex flex-wrap gap-2">
        <input value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ""))} className={`${field} w-20`} />
        <button disabled={busy || !username.trim()} onClick={() => run("remove")} className="rounded-lg bg-red-600 px-3 py-2 text-sm font-bold text-white disabled:opacity-40">Remove credits</button>
        <button disabled={busy || !username.trim()} onClick={() => run("add")} className="rounded-lg bg-emerald-600 px-3 py-2 text-sm font-bold text-white disabled:opacity-40">Add credits</button>
      </div>
      {msg && <div className={`text-xs ${msg.ok ? "text-emerald-300" : "text-red-300"}`}>{msg.text}</div>}
    </div>
  );
}
