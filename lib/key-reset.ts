import { readSetting, writeSetting } from "@/lib/tenant-db";

/** Products the owner ticked for public key reset. Only an id + a neutral display name is stored/shown. */
export type ResetItem = { id: string; label: string };
const KEY = "key_reset_public";

export async function loadResetItems(tenantId: string): Promise<ResetItem[]> {
  const r = await readSetting(tenantId, KEY);
  const arr = Array.isArray(r.data?.value?.items) ? r.data!.value.items : [];
  return arr
    .map((x: any) => ({ id: String(x?.id ?? "").slice(0, 80), label: String(x?.label ?? "").trim().slice(0, 60) }))
    .filter((x: ResetItem) => x.id && x.label)
    .slice(0, 60);
}

export async function saveResetItems(tenantId: string, items: ResetItem[]) {
  const clean = items
    .map((x) => ({ id: String(x.id ?? "").slice(0, 80), label: String(x.label ?? "").trim().slice(0, 60) }))
    .filter((x) => x.id && x.label)
    .slice(0, 60);
  return writeSetting(tenantId, KEY, { items: clean });
}

/** Remove any seller wording from a message shown to customers. */
export function publicMsg(s: string): string {
  return String(s || "").replace(/sarif(\s*team)?|licencedashboard[^\s]*|dripguru|drip|anuj|tahir/gi, "").replace(/\s{2,}/g, " ").trim().slice(0, 200) || "Done.";
}
