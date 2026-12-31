import { readSetting, writeSetting } from "@/lib/tenant-db";

/** Where a product may be sold. true = hidden there. Stored in one setting; the catalogue itself is never touched. */
export type Hide = { users?: boolean; resellers?: boolean; vipweb?: boolean; bot?: boolean };
export type VisMap = Record<string, Hide>;
export type Channel = "users" | "resellers" | "vipweb" | "api" | "bot";
const KEY = "product_visibility";
const cache = new Map<string, { at: number; v: VisMap }>();

export async function loadVisibility(tenantId: string): Promise<VisMap> {
  const hit = cache.get(tenantId);
  if (hit && Date.now() - hit.at < 10_000) return hit.v;
  let v: VisMap = {};
  try {
    const x = (await readSetting(tenantId, KEY)).data?.value;
    if (x && typeof x === "object") for (const [k, h] of Object.entries<any>(x)) if (h && typeof h === "object") v[k] = { users: h.users === true, resellers: h.resellers === true, vipweb: h.vipweb === true, bot: h.bot === true };
  } catch {}
  cache.set(tenantId, { at: Date.now(), v });
  return v;
}
export async function saveVisibility(tenantId: string, v: VisMap) {
  cache.delete(tenantId);
  const clean: VisMap = {};
  for (const [k, h] of Object.entries(v).slice(0, 3000)) if (h.users || h.resellers || h.vipweb || h.bot) clean[k] = { users: !!h.users, resellers: !!h.resellers, vipweb: !!h.vipweb, bot: !!h.bot };
  return writeSetting(tenantId, KEY, clean);
}
/** The API is used by VIP sellers on both websites, so it hides a product only when both are hidden. */
export function hiddenIn(vis: VisMap, product: string, ch: Channel): boolean {
  const h = vis[product]; if (!h) return false;
  if (ch === "api") return h.resellers === true && h.vipweb === true;
  return h[ch] === true;
}
