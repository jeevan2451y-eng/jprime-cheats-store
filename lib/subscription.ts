import { supabaseAdmin } from "@/lib/supabase-admin";
import { OWNER_TENANT_ID, clearTenantCache, type Tenant } from "@/lib/tenant";
import { DEFAULT_THEME } from "@/lib/theme";
import * as tenantAdmin from "@/lib/tenant-admin";
const { getTheme, clearThemeCache, checkSlug, platformRootDomain, slugProblem, submitApplication, approveApplication, setStoreStatus } = tenantAdmin;
const LOOK_KEYS: string[] = (tenantAdmin as any).LOOK_KEYS ?? ["bg", "surface", "surface2", "border", "text", "muted", "accent", "accent2", "font", "radius", "cardStyle"];
import { verifyPassword } from "@/lib/auth";
import { parseCustomDomain, requestCustomDomain, domainState } from "@/lib/domains";
import { getStoreOptions, setStoreDesign } from "@/lib/store-options";
import { DEFAULT_PLAN_PRICES, getPlanConfig, planViews, type PlanConfig } from "@/lib/plan-settings";

/**
 * Store subscriptions + self-service launch. Server only.
 * Prices live in the database function (005_SUBSCRIPTIONS.sql) so a browser can never change them;
 * the numbers below are for DISPLAY and are checked against the SQL by a test.
 */
export const TRIAL_DAYS = 3;
export const PLANS = {
  weekly: { label: "Weekly", price: 90, days: 7, note: "" },
  monthly: { label: "Monthly", price: 249, days: 30, note: "" },
  quarterly: { label: "3 Months", price: 695, days: 90, note: "Save 7%" },
} as const;
export type PlanKey = keyof typeof PLANS;

/** Which store sells the plan to this store: its parent co-admin (own-web mode) or the owner (main website). */
export async function parentOf(tenantId: string): Promise<string | null> {
  try {
    const r = await supabaseAdmin.from("tenants").select("parent_tenant_id").eq("id", tenantId).maybeSingle();
    const v = (r.data as any)?.parent_tenant_id;
    return !r.error && v ? String(v) : null;
  } catch { return null; }
}
export const sellerOf = async (tenantId: string) => (await parentOf(tenantId)) ?? OWNER_TENANT_ID;

export async function plansFor(sellerTenantId: string) {
  const cfg = await getPlanConfig(sellerTenantId);
  return { cfg, plans: planViews(cfg), trialDays: cfg.trialDays };
}

type Actor = { id: string | number | null; username: string };

export type SubState = {
  available: boolean;           // 005 applied
  expiresAt: string | null;     // null = never expires (old / owner-made stores)
  expired: boolean;
  daysLeft: number | null;
  trialUsed: boolean;
  payer: string | null;
  walletBalance: number | null; // the reseller's wallet on the store that sells the plan
  parentName: string | null;    // set when this is a sub-store: the co-admin store its plan is paid to
};

export async function subscriptionState(tenantId: string): Promise<SubState> {
  const none: SubState = { available: false, expiresAt: null, expired: false, daysLeft: null, trialUsed: false, payer: null, walletBalance: null, parentName: null };
  const r = await supabaseAdmin.from("tenants").select("plan_expires_at, trial_used, payer_username").eq("id", tenantId).maybeSingle();
  if (r.error || !r.data) return none;
  const row: any = r.data;
  const exp = row.plan_expires_at ? new Date(row.plan_expires_at) : null;
  const ms = exp ? exp.getTime() - Date.now() : null;
  let bal: number | null = null;
  const parent = await parentOf(tenantId);
  let parentName: string | null = null;
  if (parent) {
    const pr = await supabaseAdmin.from("tenants").select("brand_name").eq("id", parent).maybeSingle();
    parentName = String((pr.data as any)?.brand_name ?? "") || "your co-admin";
  }
  if (row.payer_username) {
    const b = await supabaseAdmin.rpc("jprime_t_wallet_get_balance", { p_tenant: parent ?? OWNER_TENANT_ID, p_username: row.payer_username });
    if (!b.error) bal = Number(b.data ?? 0);
  }
  return {
    available: true, expiresAt: exp ? exp.toISOString() : null, expired: ms !== null && ms < 0,
    daysLeft: ms === null ? null : Math.max(0, Math.ceil(ms / 86_400_000)), trialUsed: row.trial_used === true,
    payer: row.payer_username ?? null, walletBalance: bal, parentName,
  };
}

/**
 * The store admin links THEIR OWN main-store reseller account (username + password are checked) so the
 * plan and JPRIME API stock are paid from that wallet. Nothing is stored except the username.
 */
/** Proves a main-website (owner tenant) account by password. Never trusts a bare username. */
export async function verifyMainAccount(username: string, password: string, storeId: string = OWNER_TENANT_ID) {
  const u = String(username ?? "").trim();
  if (!u || !password || u.length > 64 || password.length > 200) return { ok: false as const, error: "Enter your main website username and password." };
  const r = await supabaseAdmin.from("users").select("id, role, password").eq("tenant_id", storeId).eq("username", u).maybeSingle();
  const row: any = r.data;
  if (r.error || !row || !verifyPassword(password, String(row.password ?? ""))) return { ok: false as const, error: storeId === OWNER_TENANT_ID ? "Wrong username or password for the main website (jprimecheats.store)." : "Wrong username or password for your co-admin's website." };
  if (["admin", "coadmin"].includes(String(row.role).toLowerCase())) return { ok: false as const, error: "Use your reseller account from the main website, not an admin account." };
  return { ok: true as const, username: u };
}

export async function linkWalletAccount(tenant: Tenant, username: string, password: string, actor: Actor) {
  if (tenant.kind !== "coadmin") return { ok: false as const, error: "Only co-admin stores link a wallet." };
  // Once linked, a store admin cannot switch it (only the platform owner can) - stops moving to a cheaper/other account.
  const cur = await supabaseAdmin.from("tenants").select("payer_username").eq("id", tenant.id).maybeSingle();
  if ((cur.data as any)?.payer_username) return { ok: false as const, error: "Your wallet account is already linked and locked. Contact the platform owner to change it." };
  const v = await verifyMainAccount(username, password, await sellerOf(tenant.id));
  if (!v.ok) return v;
  const u = v.username;
  const up = await supabaseAdmin.from("tenants").update({ payer_username: u, updated_at: new Date().toISOString() }).eq("id", tenant.id).eq("kind", "coadmin");
  if (up.error) return { ok: false as const, error: "Could not link right now. Try again." };
  await supabaseAdmin.from("audit_log").insert({ tenant_id: tenant.id, actor_user_id: String(actor.id ?? ""), actor_username: actor.username, action: "store.payer_self_link", target: u });
  clearTenantCache();
  return { ok: true as const };
}

export async function subscribe(tenant: Tenant, plan: string, actor: Actor) {
  if (!(plan in PLANS)) return { ok: false as const, error: "Choose a plan." };
  if (tenant.kind !== "coadmin") return { ok: false as const, error: "Only co-admin stores have a plan." };
  const parent = await parentOf(tenant.id);
  const { cfg, plans } = await plansFor(parent ?? OWNER_TENANT_ID);
  const view = plans[plan as PlanKey];
  let res: { data: any; error: any } = await supabaseAdmin.rpc("jprime_tenant_subscribe_v2", { p_tenant: tenant.id, p_plan: plan, p_actor: actor.username, p_price: view.price, p_days: view.days });
  // SQL 009 not run yet: only the original fixed prices on the main website can still be charged (never a wrong price).
  if (res.error && /jprime_tenant_subscribe_v2|schema cache|does not exist/i.test(String(res.error.message ?? ""))) {
    if (parent || cfg.prices[plan as PlanKey] !== DEFAULT_PLAN_PRICES[plan as PlanKey]) {
      return { ok: false as const, error: "Plan prices need the latest database update (SQL 009). Contact the platform owner." };
    }
    res = await supabaseAdmin.rpc("jprime_tenant_subscribe", { p_tenant: tenant.id, p_plan: plan, p_actor: actor.username });
  }
  clearTenantCache();
  if (res.error) return { ok: false as const, error: "Could not take payment right now. Try again." };
  const d: any = res.data;
  if (!d?.ok) {
    const msg = d?.reason === "insufficient"
      ? `Not enough wallet balance. You need Rs ${view.price} and have Rs ${Number(d.balance ?? 0)}. Add money to your wallet ${parent ? "on your co-admin's website" : "on the main website"} and try again.`
      : d?.reason === "no_payer" ? "This store has no payment wallet linked. Contact the platform owner."
      : d?.reason === "not_active" ? "This store is not active. Contact the platform owner."
      : "Payment failed.";
    return { ok: false as const, error: msg };
  }
  return { ok: true as const, expiresAt: String(d.expires_at), balance: Number(d.balance ?? 0) };
}

/* ------------------------------ self-service launch ------------------------------ */

export type LaunchOptions = {
  selfService: boolean;      // 005 applied AND a free-address root domain exists
  root: string | null;
  customDomain: boolean;     // 004 applied
  trialDays: number;
  plans: typeof PLANS;
};

export async function launchOptions(sellerTenantId: string = OWNER_TENANT_ID): Promise<LaunchOptions> {
  // a co-admin with its own domain: its resellers get name.thatdomain
  const own = sellerTenantId !== OWNER_TENANT_ID ? (await getStoreOptions(sellerTenantId)).subRoot : "";
  const root = own || platformRootDomain();
  const { plans, trialDays } = await plansFor(sellerTenantId);
  const sub = await supabaseAdmin.from("tenants").select("plan_expires_at").limit(1);
  const dom = await supabaseAdmin.from("tenants").select("custom_domain_allowed").limit(1);
  return { selfService: !!root && !sub.error, root, customDomain: !dom.error, trialDays, plans: plans as unknown as typeof PLANS };
}

export type LaunchInput = {
  brandName: string; slug: string; telegramUsername: string; contactEmail: string; contactPhone: string;
  coadminUsername: string; coadminPassword: string; domainChoice: "free" | "custom"; customDomain?: string;
  mainUsername?: string; mainPassword?: string;   // needed when launching from a co-admin store
  plan?: string;                                  // required (and paid now) when the free trial is OFF
};

/**
 * A reseller launches their own store with NO owner approval. Reuses the same validated application +
 * approve code path (so every rule and the one-store-per-reseller limit stays in one place).
 * If anything after creation fails, the new store is suspended (never left free forever).
 */
export async function launchStore(
  applicant: { id: string | number | null; tenantId: string; role: string; username: string }, tenant: Tenant, input: LaunchInput,
): Promise<{ ok: true; url: string; expiresAt: string; custom: any } | { ok: false; error: string; status: number }> {
  // From a co-admin store: only if the owner allowed it.
  //  - mode "main": the payer must be a PROVEN main-website account (username + password checked).
  //  - mode "own":  the reseller is already logged in on this co-admin store; they pay THIS store's wallet and the new
  //                 store becomes a sub-store of it (parent_tenant_id), at this co-admin's own prices and trial.
  let payer = applicant.username;
  let parentId: string | null = null;
  if (tenant.kind === "coadmin") {
    const so = await getStoreOptions(tenant.id);
    if (!so.resellerLaunch) return { ok: false, error: "Launching a website is not available here.", status: 403 };
    if (so.launchMode === "own") {
      parentId = tenant.id;
    } else {
      const v = await verifyMainAccount(String(input.mainUsername ?? ""), String(input.mainPassword ?? ""));
      if (!v.ok) return { ok: false, error: v.error, status: 400 };
      payer = v.username;
    }
  }
  const opts = await launchOptions(parentId ?? OWNER_TENANT_ID);
  if (!opts.selfService) return { ok: false, error: "Instant launch is not open yet. Please try again later.", status: 503 };
  const wantCustom = input.domainChoice === "custom";
  let customHost = "";
  if (wantCustom) {
    if (!opts.customDomain) return { ok: false, error: "Using your own domain is not available yet. Pick the free address.", status: 400 };
    const p = parseCustomDomain(input.customDomain);
    if ("error" in p) return { ok: false, error: p.error, status: 400 };
    customHost = p.host;
  }

  // Free trial OFF: the plan is paid NOW from the wallet. No payment = no store and no link.
  const planKey = String(input.plan ?? "");
  if (opts.trialDays <= 0) {
    const pv: any = (opts.plans as any)[planKey];
    if (!pv) return { ok: false, error: "Choose a plan to launch your website.", status: 400 };
    const b = await supabaseAdmin.rpc("jprime_t_wallet_get_balance", { p_tenant: parentId ?? OWNER_TENANT_ID, p_username: payer });
    const bal = b.error ? null : Number(b.data ?? 0);
    if (bal === null) return { ok: false, error: "Could not check your wallet. Try again.", status: 503 };
    if (bal < Number(pv.price)) return { ok: false, error: `Not enough wallet balance. This plan costs Rs ${pv.price} and you have Rs ${bal}. Add money to your wallet first, then launch.`, status: 402 };
  }

  const sub = await submitApplication(applicant, tenant, {
    brandName: input.brandName, slug: input.slug, telegramUsername: input.telegramUsername, inventoryMode: "own_api",
    contactEmail: input.contactEmail, contactPhone: input.contactPhone, coadminUsername: input.coadminUsername, coadminPassword: input.coadminPassword,
  });
  if (!sub.ok) return sub;

  const app = await supabaseAdmin.from("tenant_applications").select("id").eq("applicant_user_id", String(applicant.id))
    .eq("applicant_tenant_id", tenant.id).eq("status", "pending").order("created_at", { ascending: false }).limit(1);
  const appId = (app.data as any[])?.[0]?.id;
  if (app.error || !appId) return { ok: false, error: "Could not create your store. Please try again.", status: 500 };

  const actor = { id: "self-service", username: applicant.username };
  const made: any = await approveApplication(appId, actor, parentId && opts.root !== platformRootDomain() ? opts.root : null);
  if (!made?.ok || !made.tenant_id) return { ok: false, error: made?.reason === "slug_taken" ? "That name was just taken. Pick another." : "Could not create your store. Please try again.", status: 409 };

  if (parentId) {
    const link = await supabaseAdmin.from("tenants").update({ parent_tenant_id: parentId }).eq("id", made.tenant_id).eq("kind", "coadmin");
    if (link.error) {
      await setStoreStatus(made.tenant_id, "suspended", "self-service launch: sub-store link failed (run SQL 009)", actor);
      return { ok: false, error: "Sub-stores are not switched on yet. Contact the platform owner.", status: 503 };
    }
  }
  if (parentId) await inheritPrivateLook(parentId, made.tenant_id);
  // Free trial OFF (0 days): the store starts already expired with its payer set, so it must pay a plan first.
  const trial: { error: any; data: any } = opts.trialDays > 0
    ? await supabaseAdmin.rpc("jprime_tenant_start_trial", { p_tenant: made.tenant_id, p_payer: payer, p_days: opts.trialDays })
    : await (async () => {
        const nowIso = new Date().toISOString();
        const u = await supabaseAdmin.from("tenants").update({ payer_username: payer, plan_expires_at: nowIso }).eq("id", made.tenant_id).eq("kind", "coadmin");
        return { error: u.error, data: { ok: !u.error, expires_at: nowIso } };
      })();
  if (trial.error || !(trial.data as any)?.ok) {
    await setStoreStatus(made.tenant_id, "suspended", "self-service launch: trial setup failed", actor);
    return { ok: false, error: "Your store was created but could not be switched on. Contact support.", status: 500 };
  }

  let paidUntil: string | null = null;
  if (opts.trialDays <= 0) {
    const nt: Tenant = { id: made.tenant_id, slug: input.slug, kind: "coadmin", status: "active", brandName: input.brandName, inventoryMode: "own_api", sharedStockAllowed: false, telegramUsername: input.telegramUsername.replace(/^@/, "") } as Tenant;
    const paid = await subscribe(nt, planKey, actor);
    if (!paid.ok) {
      await setStoreStatus(made.tenant_id, "suspended", "self-service launch: plan payment failed", actor);
      return { ok: false, error: paid.error, status: 402 };
    }
    paidUntil = paid.expiresAt;
  }

  let custom: any = null;
  if (wantCustom) {
    // the owner's "allowed" switch is turned on by the reseller's own choice at launch
    await supabaseAdmin.from("tenants").update({ custom_domain_allowed: true }).eq("id", made.tenant_id).eq("kind", "coadmin");
    const t: Tenant = { id: made.tenant_id, slug: input.slug, kind: "coadmin", status: "active", brandName: input.brandName, inventoryMode: "own_api", sharedStockAllowed: false, telegramUsername: input.telegramUsername.replace(/^@/, ""), planExpiresAt: null, subscriptionExpired: false, banned: false };
    const r = await requestCustomDomain(t, actor, customHost);
    custom = r.ok ? (await domainState(made.tenant_id)).custom : { error: r.error };
  }
  return { ok: true, url: `https://${made.host}`, expiresAt: paidUntil ?? String((trial.data as any).expires_at), custom };
}

/** A sub-store starts with the SAME design and colours as the co-admin store it was launched from (logo, name and texts stay its own); it can still change them in its Branding tab. */
async function inheritPrivateLook(parentId: string, childId: string) {
  try {
    const parent = await getStoreOptions(parentId);
    await setStoreDesign(childId, parent.design);
    const pt = await getTheme(parentId);
    if (!pt) return;
    const cur: any = (await getTheme(childId)) ?? { ...DEFAULT_THEME };
    for (const k of LOOK_KEYS) cur[k] = (pt as any)[k];
    await supabaseAdmin.from("tenant_settings").upsert({ tenant_id: childId, theme: cur, updated_at: new Date().toISOString() }, { onConflict: "tenant_id" });
    clearThemeCache(childId);
  } catch { /* the store is created either way */ }
}

/* ------------------------------ sub-stores (own-web co-admins) ------------------------------ */

export type SubStore = { id: string; brandName: string; slug: string; host: string | null; status: string; expiresAt: string | null; expired: boolean; daysLeft: number | null; payer: string | null; createdAt: string | null };

/** Stores launched by resellers of THIS store. Only ever the verified current store's own children. */
export async function listSubStores(parentId: string): Promise<SubStore[]> {
  const root = (await getStoreOptions(parentId)).subRoot || platformRootDomain();
  const r = await supabaseAdmin.from("tenants").select("id, brand_name, slug, status, plan_expires_at, payer_username, created_at, banned").eq("parent_tenant_id", parentId).order("created_at", { ascending: false }).limit(200);
  if (r.error) return [];
  return ((r.data as any[]) ?? []).map((t) => {
    const exp = t.plan_expires_at ? new Date(t.plan_expires_at).getTime() : null;
    const ms = exp === null ? null : exp - Date.now();
    return {
      id: String(t.id), brandName: String(t.brand_name ?? ""), slug: String(t.slug ?? ""), host: root ? `${t.slug}.${root}` : null,
      status: t.banned === true ? "banned" : ms !== null && ms < 0 ? "expired" : String(t.status ?? ""),
      expiresAt: exp === null ? null : new Date(exp).toISOString(), expired: ms !== null && ms < 0,
      daysLeft: ms === null ? null : Math.max(0, Math.ceil(ms / 86_400_000)), payer: t.payer_username ? String(t.payer_username) : null,
      createdAt: t.created_at ? String(t.created_at) : null,
    };
  });
}
