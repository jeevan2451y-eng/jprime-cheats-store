"use client";

import { useEffect, useState } from "react";
import { Bot, Loader2 } from "lucide-react";

const field =
  "w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-indigo-500 whitespace-pre-wrap";

function hasRawAsterisks(val: string) {
  return /\*[^*\n]+\*|\*\*[^*\n]+\*\*/.test(val);
}

/** Connect and control this store's Telegram shop bot. The owner also sees every launched bot. */
export default function ShopBotManager() {
  const [v, setV] = useState<any>(null);
  const [token, setToken] = useState("");
  const [welcome, setWelcome] = useState("");
  const [support, setSupport] = useState("");
  const [howto, setHowto] = useState("");
  const [channel, setChannel] = useState("");
  const [fileChannel, setFileChannel] = useState("");
  const [labels, setLabels] = useState<Record<string, string>>({});
  const [amt, setAmt] = useState("");
  const [website, setWebsite] = useState(true);
  const [maint, setMaint] = useState(false);
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [hideMaint, setHideMaint] = useState(false);
  const [askPhone, setAskPhone] = useState(true);
  const [groups, setGroups] = useState<any[] | null>(null);
  const [hid, setHid] = useState<Set<string>>(new Set());
  const [emo, setEmo] = useState<Record<string, string>>({});
  const [price, setPrice] = useState("");
  const [f, setF] = useState({
    shop: true,
    orders: true,
    topup: true,
    reset: false,
    reseller: false,
  });
  const [users, setUsers] = useState<any[] | null>(null);
  const [open, setOpen] = useState("");
  const [ledger, setLedger] = useState<any[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  function apply(j: any) {
    setV(j);
    setWelcome(j.welcome || "");
    setSupport(j.support || "");
    setHowto(j.howto || "");
    setChannel(j.channel || "");
    setFileChannel(j.fileChannel || "");
    setLabels(j.labels || {});
    setWebsite(j.website !== false);
    setMaint(j.maintenance === true);
    setTexts({ welcome: j.welcome || "", ...(j.texts || {}) });
    setAskPhone(j.askPhone !== false);
    setF(j.features);
    setPrice(String(j.upgradePrice ?? ""));
  }

  useEffect(() => {
    fetch("/api/admin/shop-bot", { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => j.success && apply(j))
      .catch(() => {});
  }, []);

  async function call(body: any, ok: string) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/shop-bot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const j = await res.json();
      if (j.success) {
        apply(j);
        setToken("");
        setMsg({ ok: true, text: ok });
      } else {
        setMsg({ ok: false, text: j.error || "Failed." });
      }
    } catch {
      setMsg({ ok: false, text: "Network error." });
    }
    setBusy(false);
  }

  async function loadUsers() {
    setUsers(null);
    try {
      const res = await fetch("/api/admin/shop-bot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "users" }),
      });
      const j = await res.json();
      setUsers(j.success ? j.users : []);
    } catch {
      setUsers([]);
    }
  }

  async function loadGroups() {
    setGroups(null);
    try {
      const res = await fetch("/api/admin/shop-bot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "products" }),
      });
      const j = await res.json();
      const g = j.success ? j.groups : [];
      setGroups(g);
      setHideMaint(j.hideMaint === true);
      setHid(
        new Set(
          g.flatMap((x: any) =>
            x.products.filter((p: any) => p.hidden).map((p: any) => p.name)
          )
        )
      );
      setEmo(
        Object.fromEntries(
          g.flatMap((x: any) =>
            x.products
              .filter((p: any) => p.emoji)
              .map((p: any) => [p.name, p.emoji])
          )
        )
      );
    } catch {
      setGroups([]);
    }
  }

  async function saveProducts() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/shop-bot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "products_save",
          hidden: [...hid],
          emoji: emo,
          hideMaint,
        }),
      });
      const j = await res.json();
      setMsg(
        j.success
          ? { ok: true, text: "Bot products saved." }
          : { ok: false, text: j.error || "Failed." }
      );
    } catch {
      setMsg({ ok: false, text: "Network error." });
    }
    setBusy(false);
  }

  async function userOp(body: any, u: string) {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/shop-bot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const j = await res.json();
      setMsg(
        j.success
          ? { ok: true, text: "Done." }
          : { ok: false, text: j.error || "Failed." }
      );
      if (j.success) {
        setAmt("");
        await loadUsers();
        setOpen("");
        await showLedger(u);
      }
    } catch {
      setMsg({ ok: false, text: "Network error." });
    }
    setBusy(false);
  }

  async function showLedger(u: string) {
    if (open === u) {
      setOpen("");
      return;
    }
    setOpen(u);
    setLedger(null);
    try {
      const res = await fetch("/api/admin/shop-bot", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "ledger", username: u }),
      });
      const j = await res.json();
      setLedger(j.success ? j.rows : []);
    } catch {
      setLedger([]);
    }
  }

  if (!v) {
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-6 w-6 animate-spin text-slate-400" />
      </div>
    );
  }

  const Check = ({
    k,
    label,
    hide,
  }: {
    k: keyof typeof f;
    label: string;
    hide?: boolean;
  }) =>
    hide ? null : (
      <label className="flex items-center gap-2 text-sm text-slate-200">
        <input
          type="checkbox"
          checked={f[k]}
          onChange={(e) => setF({ ...f, [k]: e.target.checked })}
        />
        {label}
      </label>
    );

  const anyAsterisk = Object.values(texts).some((val) =>
    hasRawAsterisks(val || "")
  );

  return (
    <div className="space-y-4 max-w-xl">
      <h2 className="flex items-center gap-2 text-lg font-bold text-white">
        <Bot className="h-5 w-5 text-sky-300" />
        Telegram shop bot
      </h2>
      <p className="text-xs text-slate-400">
        Customers sign in (or get an automatic account), browse your products,
        add balance with your payment gateway and buy, all inside Telegram. Same
        prices and stock as your website.
      </p>

      {v.connected ? (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
          Live:{" "}
          <a
            className="underline font-bold"
            href={`https://t.me/${v.botUsername}`}
            target="_blank"
            rel="noreferrer"
          >
            @{v.botUsername}
          </a>
        </div>
      ) : (
        <div className="space-y-2">
          <ol className="text-xs text-slate-300 list-decimal pl-5 space-y-1">
            <li>
              In Telegram open <b>@BotFather</b>, send <b>/newbot</b> and follow
              the steps.
            </li>
            <li>Copy the token it gives you and paste it below.</li>
          </ol>
          <input
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="123456789:AAH..."
            className={field}
            autoComplete="off"
          />
          <button
            disabled={busy || !token.trim()}
            onClick={() => call({ action: "connect", token }, "Bot is live.")}
            className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
          >
            {busy ? "…" : "Connect bot"}
          </button>
        </div>
      )}

      <div className="space-y-3 rounded-xl border border-slate-800 p-3">
        <div className="text-sm font-bold text-white">Bot control</div>
        <div className="space-y-3 rounded-lg border border-slate-800 p-2">
          <div className="text-xs text-slate-400">
            Bot texts. Each box already holds the ready-made text. Edit it, or
            press Reset to go back to the default. <code>{"{price}"}</code>{" "}
            <code>{"{balance}"}</code> <code>{"{section}"}</code> are filled in
            automatically.
          </div>
          {anyAsterisk && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-200">
              Asterisks like <code>**text**</code> or <code>*text*</code> show
              literally if your bot sends HTML or plain text. Use plain lines or
              HTML tags if supported.
            </div>
          )}
          {(
            [
              ["welcome", "Welcome text (first screen)"],
              ["sections", "Sections screen"],
              ["products", "Product list screen"],
              ["reseller", "Reseller screen (price shows only here)"],
              ["topup", "Add balance screen"],
              ["profile", "Profile title"],
            ] as [string, string][]
          ).map(([k, label]) => (
            <div key={k}>
              <div className="mb-1 flex items-center justify-between text-xs text-slate-300">
                <span>{label}</span>
                <button
                  type="button"
                  onClick={() =>
                    setTexts({ ...texts, [k]: v.defaults?.[k] ?? "" })
                  }
                  className="text-sky-300 underline"
                >
                  Reset to default
                </button>
              </div>
              <textarea
                value={texts[k] ?? ""}
                onChange={(e) => {
                  const nextVal = e.target.value;
                  setTexts({ ...texts, [k]: nextVal });
                  if (k === "welcome") setWelcome(nextVal);
                }}
                rows={k === "profile" ? 1 : k === "welcome" ? 7 : 5}
                maxLength={600}
                className={field}
              />
            </div>
          ))}
        </div>

        <input
          value={howto}
          onChange={(e) => setHowto(e.target.value)}
          placeholder="How to use link: YouTube or any https:// link (optional)"
          className={field}
        />
        <input
          value={support}
          onChange={(e) => setSupport(e.target.value)}
          placeholder="Support: @username or link (optional)"
          className={field}
        />
        <input
          value={channel}
          onChange={(e) => setChannel(e.target.value)}
          placeholder="Main channel: @username or link (optional)"
          className={field}
        />
        <input
          value={fileChannel}
          onChange={(e) => setFileChannel(e.target.value)}
          placeholder="File channel: @username or link (optional)"
          className={field}
        />

        <details className="rounded-lg border border-slate-800 p-2">
          <summary className="cursor-pointer text-sm text-slate-200">
            Button names (leave empty for the default)
          </summary>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {(
              [
                ["shop", "🛍 Store"],
                ["profile", "👤 Profile"],
                ["orders", "📦 My orders"],
                ["topup", "💳 Add balance"],
                ["reseller", "⭐ Become reseller"],
                ["support", "🆘 Support"],
                ["howto", "📘 How to use"],
                ["channel", "📢 Main channel"],
                ["files", "📁 File channel"],
                ["signin", "🔑 Sign in"],
                ["signout", "🚪 Sign out"],
                ["website", "🌐 Website"],
              ] as [string, string][]
            ).map(([k, d]) => (
              <input
                key={k}
                value={labels[k] || ""}
                maxLength={24}
                onChange={(e) => setLabels({ ...labels, [k]: e.target.value })}
                placeholder={d}
                className={field}
              />
            ))}
          </div>
        </details>

        <label className="flex items-start gap-2 text-sm text-slate-200 rounded-lg border border-slate-800 p-2">
          <input
            type="checkbox"
            className="mt-1"
            checked={website}
            onChange={(e) => setWebsite(e.target.checked)}
          />
          <span>
            <b>Connect with website</b>
            <br />
            <span className="text-xs text-slate-400">
              ON: customers sign in with their website account and the Website
              button shows. OFF: bot only. No sign in, no website link; every
              customer gets an account automatically from Telegram.
            </span>
          </span>
        </label>

        <label className="flex items-start gap-2 text-sm text-slate-200 rounded-lg border border-amber-500/30 bg-amber-500/5 p-2">
          <input
            type="checkbox"
            className="mt-1"
            checked={maint}
            onChange={(e) => setMaint(e.target.checked)}
          />
          <span>
            <b>Bot maintenance</b>
            <br />
            <span className="text-xs text-slate-400">
              ON: every customer sees "Bot under maintenance, please
              wait" with your support username. Your website is not
              affected.
            </span>
          </span>
        </label>

        <label className="flex items-center gap-2 text-sm text-slate-200">
          <input
            type="checkbox"
            checked={askPhone}
            onChange={(e) => setAskPhone(e.target.checked)}
          />
          Require customers to share their mobile number (verification)
        </label>

        <div className="space-y-1">
          <Check k="shop" label="Store (browse and buy)" />
          <Check k="orders" label="Purchase history (past keys)" />
          <Check
            k="topup"
            label="Add balance (your payment gateway, inside the bot)"
          />
          <Check k="reseller" label="Become reseller button" />
          <Check
            k="reset"
            label="Key reset (uses the main Sarif account, limited per customer)"
            hide={!v.isOwner}
          />
        </div>

        {f.reseller && (
          <div className="flex items-center gap-2 text-sm text-slate-200">
            Reseller upgrade price ₹
            <input
              value={price}
              onChange={(e) => setPrice(e.target.value.replace(/[^0-9]/g, ""))}
              className={`${field} w-28`}
            />
            <span className="text-xs text-slate-400">
              (same price as your website upgrade)
            </span>
          </div>
        )}

        <button
          disabled={busy}
          onClick={() =>
            call(
              {
                action: "save",
                welcome: texts.welcome ?? welcome,
                texts,
                support,
                howto,
                channel,
                fileChannel,
                labels,
                maintenance: maint,
                askPhone,
                website,
                features: f,
                upgradePrice: f.reseller ? price : undefined,
              },
              "Saved."
            )
          }
          className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
        >
          Save bot control
        </button>
      </div>

      {(v.connected || v.botUsername) && (
        <button
          disabled={busy}
          onClick={() =>
            confirm(
              "Delete this bot? It stops working and all bot settings are removed."
            ) && call({ action: "delete" }, "Bot deleted.")
          }
          className="rounded-lg border border-red-500/40 px-4 py-2 text-sm font-bold text-red-300"
        >
          Delete bot
        </button>
      )}

      {msg && (
        <div
          className={`rounded-lg border px-3 py-2 text-xs ${
            msg.ok
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
              : "border-red-500/30 bg-red-500/10 text-red-300"
          }`}
        >
          {msg.text}
        </div>
      )}

      <div className="space-y-2 rounded-xl border border-slate-800 p-3">
        <div className="flex items-center justify-between">
          <div className="text-sm font-bold text-white">Bot products</div>
          <button
            onClick={loadGroups}
            className="text-xs text-sky-300 underline"
          >
            {groups ? "Refresh" : "Load products"}
          </button>
        </div>
        <p className="text-xs text-slate-400">
          Hide a product from the bot only (your website keeps it). Emoji box:
          paste an emoji, or a Telegram custom emoji ID (numbers) to show it in
          front of the product button.
        </p>
        <label className="flex items-center gap-2 text-sm text-slate-200">
          <input
            type="checkbox"
            checked={hideMaint}
            onChange={(e) => setHideMaint(e.target.checked)}
          />
          Hide products under maintenance from the bot (one click)
        </label>
        {groups && groups.length === 0 && (
          <div className="text-xs text-slate-400">No products found.</div>
        )}
        {groups &&
          groups.map((g) => (
            <div key={g.category} className="space-y-1">
              <div className="mt-2 text-xs font-bold uppercase tracking-wide text-indigo-300">
                {g.label} ({g.products.length})
              </div>
              {g.products.map((p: any) => (
                <div
                  key={p.name}
                  className="rounded-lg border border-slate-800 p-2 text-xs text-slate-200"
                >
                  <div
                    className={`font-bold ${
                      hid.has(p.name) ? "text-slate-500 line-through" : ""
                    }`}
                  >
                    {p.status === "MAINTENANCE" ? "🔴 " : ""}
                    {p.name}
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      value={emo[p.name] || ""}
                      onChange={(e) =>
                        setEmo({ ...emo, [p.name]: e.target.value })
                      }
                      placeholder="emoji or emoji ID"
                      className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-white outline-none"
                    />
                    <label className="flex shrink-0 items-center gap-1">
                      <input
                        type="checkbox"
                        checked={hid.has(p.name)}
                        onChange={(e) => {
                          const n = new Set(hid);
                          e.target.checked
                            ? n.add(p.name)
                            : n.delete(p.name);
                          setHid(n);
                        }}
                      />
                      Hide
                    </label>
                  </div>
                </div>
              ))}
            </div>
          ))}
        {groups && groups.length > 0 && (
          <button
            disabled={busy}
            onClick={saveProducts}
            className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-bold text-white disabled:opacity-40"
          >
            Save bot products
          </button>
        )}
      </div>

      <div className="space-y-2 rounded-xl border border-slate-800 p-3">
        <div className="flex items-center justify-between">
          <div className="text-sm font-bold text-white">
            Bot users{users ? ` (${users.length})` : ""}
          </div>
          <button onClick={loadUsers} className="text-xs text-sky-300 underline">
            {users ? "Refresh" : "Load list"}
          </button>
        </div>
        {users && users.length === 0 && (
          <div className="text-xs text-slate-400">
            No customer has signed in to the bot yet.
          </div>
        )}
        {users && users.length > 0 && (
          <div className="divide-y divide-slate-800 text-xs text-slate-200">
            {users.map((u) => (
              <div key={u.chat} className="py-1.5">
                <button
                  onClick={() => showLedger(u.username)}
                  className="flex w-full items-center justify-between text-left"
                >
                  <span>
                    <b>{u.username}</b>{" "}
                    <span className="text-slate-500">
                      · {u.role}
                      {u.tg ? ` · @${u.tg}` : ""}
                      {u.phone ? ` · ${u.phone}` : ""}
                    </span>
                  </span>
                  <span className="font-bold text-emerald-300">
                    ₹{u.balance}
                  </span>
                </button>
                {open === u.username && (
                  <div className="mt-1 rounded-lg bg-slate-900 p-2">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <input
                        value={amt}
                        onChange={(e) =>
                          setAmt(e.target.value.replace(/[^0-9.]/g, ""))
                        }
                        placeholder="₹ amount"
                        className={`${field} w-28`}
                      />
                      <button
                        disabled={busy || !amt}
                        onClick={() =>
                          userOp(
                            {
                              action: "wallet",
                              op: "add",
                              username: u.username,
                              amount: amt,
                            },
                            u.username
                          )
                        }
                        className="rounded bg-emerald-600 px-2 py-1 font-bold text-white disabled:opacity-40"
                      >
                        Add
                      </button>
                      <button
                        disabled={busy || !amt}
                        onClick={() =>
                          userOp(
                            {
                              action: "wallet",
                              op: "remove",
                              username: u.username,
                              amount: amt,
                            },
                            u.username
                          )
                        }
                        className="rounded bg-red-600 px-2 py-1 font-bold text-white disabled:opacity-40"
                      >
                        Remove
                      </button>
                      {(u.role === "user" || u.role === "reseller") && (
                        <button
                          disabled={busy}
                          onClick={() =>
                            userOp(
                              {
                                action: "role",
                                username: u.username,
                                role: u.role === "user" ? "reseller" : "user",
                              },
                              u.username
                            )
                          }
                          className="rounded bg-indigo-600 px-2 py-1 font-bold text-white"
                        >
                          Make {u.role === "user" ? "reseller" : "customer"}
                        </button>
                      )}
                    </div>
                    {!ledger ? (
                      <Loader2 className="h-4 w-4 animate-spin text-slate-400" />
                    ) : ledger.length === 0 ? (
                      <div className="text-slate-400">No ledger entries.</div>
                    ) : (
                      ledger.map((r, i) => (
                        <div
                          key={i}
                          className="flex justify-between gap-2 border-b border-slate-800 py-1 last:border-0"
                        >
                          <span className="min-w-0 truncate">
                            {r.description || r.type}
                            <span className="block text-[10px] text-slate-500">
                              {r.created_at
                                ? new Date(r.created_at).toLocaleString("en-IN")
                                : ""}
                            </span>
                          </span>
                          <span className="shrink-0 text-right">
                            {/^(debit|purchase)/i.test(r.type) ? "-" : "+"}₹
                            {r.amount}
                            <span className="block text-[10px] text-slate-500">
                              bal ₹{r.balance_after}
                            </span>
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {v.isOwner && (
        <div className="space-y-2 rounded-xl border border-slate-800 p-3">
          <div className="text-sm font-bold text-white">
            All launched bots ({(v.bots ?? []).length})
          </div>
          {(v.bots ?? []).length === 0 ? (
            <div className="text-xs text-slate-400">No bot launched yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-slate-200">
                <thead>
                  <tr className="text-left text-slate-400">
                    <th className="py-1 pr-3">Bot</th>
                    <th className="pr-3">Store</th>
                    <th className="pr-3">Admin</th>
                    <th className="pr-3">Mode</th>
                    <th>State</th>
                  </tr>
                </thead>
                <tbody>
                  {(v.bots as any[]).map((b) => (
                    <tr key={b.tenantId} className="border-t border-slate-800">
                      <td className="py-1 pr-3">
                        <a
                          className="text-sky-300 underline"
                          href={`https://t.me/${b.bot}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          @{b.bot}
                        </a>
                      </td>
                      <td className="pr-3">
                        {b.store}
                        {b.parentStore ? (
                          <span className="text-slate-500">
                            {" "}
                            (under {b.parentStore})
                          </span>
                        ) : null}
                      </td>
                      <td className="pr-3">{b.admin}</td>
                      <td className="pr-3">
                        {b.website ? "with website" : "bot only"}
                      </td>
                      <td>
                        {b.live ? (
                          <span className="text-emerald-300">live</span>
                        ) : (
                          <span className="text-slate-500">off</span>
                        )}
                        {b.status && b.status !== "active" ? (
                          <span className="text-amber-300">
                            {" "}
                            · {b.status}
                          </span>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}