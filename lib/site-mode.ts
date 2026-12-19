import { readSetting, writeSetting } from "@/lib/tenant-db";

/**
 * Website "Make everyone reseller / VIP seller" mode (virtual).
 * Nothing in the users table or the VIP list is ever changed: the role is applied on the fly,
 * so turning it OFF puts everybody back exactly as they were (real/paid/admin-given roles stay).
 * newToo = true  -> every user (also people who join later)
 * newToo = false -> only the users that existed when the mode was switched on (snapshot list)
 */
export type SiteMode = { mode: "" | "reseller" | "vip"; newToo: boolean; users: string[] };
const KEY = "site_role_mode";
const OFF: SiteMode = { mode: "", newToo: false, users: [] };
const cache = new Map<string, { at: number; v: SiteMode }>();

export async function loadSiteMode(tenantId: string): Promise<SiteMode> {
  const hit = cache.get(tenantId);
  if (hit && Date.now() - hit.at < 10_000) return hit.v;
  let v = OFF;
  try {
    const r = await readSetting(tenantId, KEY);
    const x: any = r.data?.value;
    const mode = x?.mode === "reseller" || x?.mode === "vip" ? x.mode : "";
    if (mode) v = { mode, newToo: x.newToo === true, users: Array.isArray(x.users) ? x.users.map((u: any) => String(u)) : [] };
  } catch { v = OFF; }
  cache.set(tenantId, { at: Date.now(), v });
  return v;
}

export async function saveSiteMode(tenantId: string, v: SiteMode) {
  cache.delete(tenantId);
  return writeSetting(tenantId, KEY, v.mode ? { mode: v.mode, newToo: v.newToo, users: v.newToo ? [] : v.users.slice(0, 50000) } : { mode: "", newToo: false, users: [] });
}

function applies(m: SiteMode, username: string) {
  return !!m.mode && (m.newToo || m.users.includes(String(username)));
}
/** Role used by the website: plain customers become resellers while the mode is on. */
export function effectiveRole(m: SiteMode, username: string, realRole: string): string {
  return String(realRole).toLowerCase() === "user" && applies(m, username) ? "reseller" : realRole;
}
/** True when the user should get VIP prices because of the website VIP mode. */
export function siteVip(m: SiteMode, username: string, realRole: string): boolean {
  const r = String(realRole).toLowerCase();
  return m.mode === "vip" && (r === "user" || r === "reseller") && applies(m, username);
}
