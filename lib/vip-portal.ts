import { readSetting, writeSetting, tdb } from "@/lib/tenant-db";
import { OWNER_TENANT_ID, normalizeHost } from "@/lib/tenant";
import { isVipUser, loadVipRole } from "@/lib/vip-role";

/**
 * Private website for VIP / private-price sellers (own sub-domain, same accounts and wallet).
 * Nothing about roles or prices changes: this only decides WHERE a VIP seller may sign in.
 */
export const DEFAULT_PORTAL_HOST = "viplicence.adminshop.store";
export const portalHost = () => normalizeHost(process.env.VIP_PORTAL_HOST || DEFAULT_PORTAL_HOST);
export const isPortalHost = (raw: string | null | undefined) => normalizeHost(raw) === portalHost();

const KEY = "vip_portal";
export type PortalCfg = { enforce: boolean; usdOn: boolean; rate: number; usdReseller: boolean; faceRate: number; title: string; logo: string; blocked: string[]; allowed: string[]; allResellers: boolean; allowSubs: boolean; pause: boolean; notice: string };
export const DEFAULT_RATE = 85;
const cache = new Map<string, { at: number; v: PortalCfg }>();

export async function loadPortalCfg(tenantId: string): Promise<PortalCfg> {
  const hit = cache.get(tenantId);
  if (hit && Date.now() - hit.at < 15_000) return hit.v;
  let v: PortalCfg = { enforce: true, usdOn: true, rate: DEFAULT_RATE, usdReseller: false, faceRate: 0, title: "VIP Seller Panel", logo: "", blocked: [], allowed: [], allResellers: false, allowSubs: true, pause: false, notice: "" };
  try {
    const x = (await readSetting(tenantId, KEY)).data?.value;
    if (x && typeof x === "object") { const r = Number(x.rate); v = { enforce: x.enforce !== false, usdOn: x.usdOn !== false, rate: Number.isFinite(r) && r > 0 ? r : DEFAULT_RATE, blocked: ((l: any) => (Array.isArray(l) ? l.map((u: any) => String(u)).filter(Boolean).slice(0, 2000) : []))(x.blocked), allowed: ((l: any) => (Array.isArray(l) ? l.map((u: any) => String(u)).filter(Boolean).slice(0, 2000) : []))(x.allowed), usdReseller: x.usdReseller === true, faceRate: Number(x.faceRate) > 0 ? Number(x.faceRate) : 0, title: String(x.title || "VIP Seller Panel").slice(0, 60), logo: /^https:\/\//.test(String(x.logo || "")) ? String(x.logo).slice(0, 400) : "", allResellers: x.allResellers === true, allowSubs: x.allowSubs !== false, pause: x.pause === true, notice: String(x.notice ?? "").slice(0, 300) }; }
  } catch {}
  cache.set(tenantId, { at: Date.now(), v });
  return v;
}
export async function savePortalCfg(tenantId: string, v: PortalCfg) {
  cache.delete(tenantId);
  return writeSetting(tenantId, KEY, { enforce: v.enforce === true, usdOn: v.usdOn !== false, rate: v.rate > 0 ? v.rate : DEFAULT_RATE, blocked: (v.blocked || []).slice(0, 2000), allowed: (v.allowed || []).slice(0, 2000), usdReseller: v.usdReseller === true, faceRate: Number(v.faceRate) > 0 ? Number(v.faceRate) : 0, title: String(v.title || "VIP Seller Panel").slice(0, 60), logo: /^https:\/\//.test(String(v.logo || "")) ? String(v.logo).slice(0, 400) : "", allResellers: v.allResellers === true, allowSubs: v.allowSubs !== false, pause: v.pause === true, notice: String(v.notice || "").slice(0, 300) });
}

/** VIP seller = real reseller who is in the VIP list or has at least one private price. Admins are always allowed. */
export async function portalEligible(tenantId: string, username: string, role: string): Promise<boolean> {
  const r = String(role || "user").toLowerCase();
  if (r !== "user" && r !== "reseller") return true;
  if (r === "user") return false;
  const cfg = await loadPortalCfg(tenantId);
  if (cfg.blocked.includes(username)) return false;
  if (cfg.allowed.includes(username) || cfg.allResellers) return true;
  if (isVipUser(await loadVipRole(tenantId), username)) return true;
  const { data } = await tdb(tenantId).from("reseller_price_overrides").select("username").eq("username", username).limit(1);
  return !!(data && data.length);
}

/** Message that blocks a sign-in, or null when the sign-in is fine. Only the owner store is affected. */
export async function portalGate(tenantId: string, host: string | null | undefined, username: string, role: string): Promise<string | null> {
  if (tenantId !== OWNER_TENANT_ID) return null;
  const onPortal = isPortalHost(host);
  const ok = await portalEligible(tenantId, username, role);
  if (onPortal) return ok ? null : "This private portal is only for VIP sellers. Please use our main website.";
  return null; // main website: sign-in works, the "use your private website" box is shown after login
}

/** Address to send a signed-in VIP seller to (shown on the main website), or null. */
export async function portalUrlFor(tenantId: string, host: string | null | undefined, username: string, role: string): Promise<string | null> {
  if (tenantId !== OWNER_TENANT_ID || isPortalHost(host)) return null;
  if (String(role).toLowerCase() !== "reseller") return null;
  if (!(await loadPortalCfg(tenantId)).enforce) return null;
  return (await portalEligible(tenantId, username, role)) ? `https://${portalHost()}` : null;
}

/** VIP seller = in the VIP list or holds a private price (normal resellers are the rest). */
export async function isVipSeller(tenantId: string, username: string): Promise<boolean> {
  if (isVipUser(await loadVipRole(tenantId), username)) return true;
  const { data } = await tdb(tenantId).from("reseller_price_overrides").select("username").eq("username", username).limit(1);
  return !!(data && data.length);
}

/** Real resellers who use the private website (VIP list, private price, added by hand), plus blocked ones, with the reason. */
export async function portalMembers(tenantId: string): Promise<{ members: { username: string; why: string; blocked: boolean; pvt: number }[]; resellers: number }> {
  const cfg = await loadPortalCfg(tenantId);
  const [vr, ov, us] = await Promise.all([
    loadVipRole(tenantId),
    tdb(tenantId).from("reseller_price_overrides").select("username").limit(20000),
    tdb(tenantId).from("users").select("username").eq("role", "reseller").limit(5000),
  ]);
  const real = new Set(((us.data as any[]) ?? []).map((r) => String(r.username ?? "").trim()).filter(Boolean));
  const vip = new Set(vr.users); const cnt = new Map<string, number>();
  for (const r of ((ov.data as any[]) ?? [])) cnt.set(String(r.username), (cnt.get(String(r.username)) || 0) + 1);
  const pvt = new Set(cnt.keys());
  const out: { username: string; why: string; blocked: boolean; pvt: number }[] = [];
  for (const u of real) {
    const why = [vip.has(u) && "VIP list", pvt.has(u) && "private price", cfg.allowed.includes(u) && "added by you", cfg.allResellers && "all resellers"].filter(Boolean).join(" + ");
    if (why || cfg.blocked.includes(u)) out.push({ username: u, why: why || "-", blocked: cfg.blocked.includes(u), pvt: cnt.get(u) || 0 });
  }
  return { members: out.sort((a, b) => a.username.localeCompare(b.username)), resellers: real.size };
}
