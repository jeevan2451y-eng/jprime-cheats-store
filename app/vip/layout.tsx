import type { Metadata } from "next";
import { OWNER_TENANT_ID } from "@/lib/tenant";
import { loadPortalCfg } from "@/lib/vip-portal";

export async function generateMetadata(): Promise<Metadata> {
  let title = "VIP Seller Panel"; let logo = "";
  try { const c = await loadPortalCfg(OWNER_TENANT_ID); title = c.title; logo = c.logo; } catch {}
  return { title, description: "Private seller panel", openGraph: { title }, ...(logo ? { icons: { icon: logo, shortcut: logo, apple: logo } } : {}) };
}

export default function VipLayout({ children }: { children: React.ReactNode }) {
  return children;
}
