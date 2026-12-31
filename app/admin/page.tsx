"use client";

import StockList from "@/components/admin/StockList";
import ApiProductIds from "@/components/admin/ApiProductIds";
import SimpleNav from "@/components/admin/SimpleNav";
import ProductVisibility from "@/components/admin/ProductVisibility";
import VipPortalAdmin from "@/components/admin/VipPortalAdmin";
import { categoryLabel } from "@/lib/categories";
import { ChangePasswordButton } from "@/components/change-password";
import { useEffect, useState, useMemo } from "react";
import type { ReactNode } from "react";
import {
  Package,
  Users,
  ShoppingCart,
  Shield,
  Trash2,
  PackagePlus,
  KeyRound,
  Activity,
  ChevronDown,
  Settings,
  Plus,
  Minus,
  X,
  Loader2,
  History,
  Boxes,
  LogOut,
  Search,
  Calendar,
  Tag,
  DollarSign,
  LayoutDashboard,
  LayoutGrid,
  AlertTriangle,
  Info,
  Power,
  Crown,
  CreditCard,
  Bell,
  Bot,
  Palette,
  Plug,
  BookOpen,
  Globe,
  Store,
  UserPlus,
  Wallet,
} from "lucide-react";

import type { Product, PriceTier } from "@/lib/products";
import { buildStockCountMap, deliveryModeForTier, stockCountKey } from "@/lib/delivery";
import ProductManager from "@/components/admin/ProductManager";
import UserLedger from "@/components/admin/UserLedger";
import CouponManager from "@/components/admin/CouponManager";
import AllPricesEditor from "@/components/admin/AllPricesEditor";
import VipPriceManager from "@/components/admin/VipPriceManager";
import VipRoleManager from "@/components/admin/VipRoleManager";
import CopyPricesPanel from "@/components/admin/CopyPricesPanel";
import GatewayManager from "@/components/admin/GatewayManager";
import TelegramManager from "@/components/admin/TelegramManager";
import CoAdminManager from "@/components/admin/CoAdminManager";
import BrandingManager from "@/components/admin/BrandingManager";
import DomainManager from "@/components/admin/DomainManager";
import SetupGuide from "@/components/admin/SetupGuide";
import SubscriptionManager from "@/components/admin/SubscriptionManager";
import SubStoresManager from "@/components/admin/SubStoresManager";
import DepositsPanel, { TodayDepositsCard } from "@/components/admin/DepositsPanel";
import ApiSystemManager from "@/components/admin/ApiSystemManager";
import GuildPartnersManager from "@/components/admin/GuildPartnersManager";
import StoreTelegramManager from "@/components/admin/StoreTelegramManager";
import ShopBotManager from "@/components/admin/ShopBotManager";
import SarifManager from "@/components/admin/SarifManager";
import GuildCreditsTool from "@/components/admin/GuildCreditsTool";
import { useBrand } from "@/components/brand-provider";

interface ManagedUser {
  id?: string | number;
  username: string;
  email: string;
  mobile_number?: string;
  phone?: string;
  role: string;
  wallet_balance?: number;
  created_at?: string;
  join_no?: number;
}

type PriceOverride = { priceINR: number; resellerPrice?: number };
type ProductStatus = "ONLINE" | "MAINTENANCE";
type Tab =
  | "api"
  | "subscription"
  | "substores"
  | "domain"
  | "guide"
  | "overview"
  | "inventory"
  | "pricing"
  | "status"
  | "products"
  | "vip"
  | "vipportal"
  | "gateway"
  | "telegram"
  | "coadmins"
  | "guildapi"
  | "sarif"
  | "shopbot"
  | "branding"
  | "purchases"
  | "deposits"
  | "users";

// Special row inside the existing product_prices table that stores a product's status.
// price_inr = 0 -> ONLINE, price_inr = 1 -> MAINTENANCE. No new table needed.
const STATUS_ROW = "__status__";

// ---------- helpers ----------

function parsePriceNumber(value?: string | number | null): number {
  if (typeof value === "number") return value;
  if (!value) return 0;
  const cleaned = String(value).replace(/[^0-9.]/g, "");
  return parseFloat(cleaned) || 0;
}

function resolvePrice(
  overrides: Record<string, PriceOverride>,
  productName: string,
  duration: string,
  baseTier?: { priceINR?: string; resellerPrice?: string }
) {
  const override = overrides[`${productName}::${duration}`];
  return {
    priceINR: override?.priceINR ?? parsePriceNumber(baseTier?.priceINR),
    resellerPrice: override?.resellerPrice ?? parsePriceNumber(baseTier?.resellerPrice),
  };
}

// Turns a raw Supabase/Postgres error into something an admin can actually act on.
function friendlyDbError(raw: string): string {
  const lower = raw.toLowerCase();
  if (lower.includes("column") && lower.includes("schema cache")) {
    return `${raw}

Your Supabase "product_prices" table doesn't have the columns this page expects (price_inr, reseller_price). Run this in the Supabase SQL editor, then try saving again:

alter table public.product_prices add column if not exists price_inr numeric not null default 0;
alter table public.product_prices add column if not exists reseller_price numeric;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'product_prices_product_duration_key') then
    alter table public.product_prices add constraint product_prices_product_duration_key unique (product_name, duration);
  end if;
end $$;`;
  }
  return raw;
}

// ---------- small reusable UI pieces ----------

function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  accent,
}: {
  icon: any;
  label: string;
  value: ReactNode;
  sub?: string;
  accent: string;
}) {
  return (
    <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5">
      <div className="flex items-center justify-between mb-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
          {label}
        </span>
        <div className={`h-8 w-8 rounded-lg flex items-center justify-center ${accent}`}>
          <Icon className="h-4 w-4" />
        </div>
      </div>
      <p className="text-2xl font-bold text-white tabular-nums">{value}</p>
      {sub && <p className="text-[11px] text-slate-500 mt-1">{sub}</p>}
    </div>
  );
}

function SectionCard({
  icon: Icon,
  title,
  action,
  children,
}: {
  icon: any;
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-6 space-y-4">
      <div className="flex items-center justify-between pb-3 border-b border-slate-800 gap-3 flex-wrap">
        <div className="flex items-center gap-2.5">
          <div className="h-7 w-7 rounded-lg bg-slate-800 flex items-center justify-center text-slate-300">
            <Icon className="h-4 w-4" />
          </div>
          <h2 className="text-sm font-bold text-white tracking-wide">{title}</h2>
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}

// Small stock "box" used in the redesigned Stock Matrix — one glanceable tile per duration.
function StockBox({ duration, count, api = false }: { duration: string; count: number; api?: boolean }) {
  const tone = api
    ? "bg-sky-500/10 border-sky-500/30 text-sky-400"
    : count === 0
      ? "bg-rose-500/10 border-rose-500/30 text-rose-400"
      : count <= 3
      ? "bg-amber-500/10 border-amber-500/30 text-amber-400"
      : "bg-emerald-500/10 border-emerald-500/30 text-emerald-400";

  return (
    <div className={`rounded-lg border px-3 py-2.5 flex flex-col items-center justify-center gap-1 text-center ${tone}`}>
      <span className="text-sm font-bold tabular-nums">{api ? "API" : count}</span>
      <span className="text-[10px] font-medium text-slate-400 leading-tight">{duration}</span>
    </div>
  );
}

// ---------- main page ----------

// All admin writes go through the server, which re-verifies the admin session on every call.
async function adminPost(body: Record<string, unknown>) {
  const res = await fetch("/api/admin/data", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });

  const json = await res.json().catch(() => ({}));

  if (!res.ok || json?.success === false) {
    throw new Error(json?.error || "Request failed.");
  }

  return json;
}

export default function AdminPage() {
  const brand = useBrand();
  const [isOwnerAdmin, setIsOwnerAdmin] = useState(false);
  // Built-in product list, loaded from an admin-only endpoint
  // (keeps supplier IDs out of the public browser bundle).
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  // Products that have at least one LOCAL (stock key) duration, limited to those durations.
  // Decided per duration, not per product: a product can mix Seller and Local durations.
  const inventoryProducts = useMemo(
    () =>
      allProducts
        .map((product) => ({
          ...product,
          prices: product.prices.filter(
            (tier) => deliveryModeForTier(tier as any, product.fulfillmentType) === "LOCAL"
          ),
        }))
        .filter((product) => product.prices.length > 0),
    [allProducts]
  );
  // Unused keys that match no catalogue product/duration (read-only diagnostics from the server).
  const [unmatchedStock, setUnmatchedStock] = useState<
    { product_name: string; duration: string; count: number }[]
  >([]);
  const [keys, setKeys] = useState<any[]>([]);
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [purchases, setPurchases] = useState<any[]>([]);
  const [purchaseTotal, setPurchaseTotal] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<Tab>("overview");
  const [prodSub, setProdSub] = useState<"manage" | "where" | "ids">("manage");
  const [vipSub, setVipSub] = useState<"sellers" | "private">("sellers");
  const [simpleNav, setSimpleNav] = useState(false);
  const [simpleOpen, setSimpleOpen] = useState(false);
  useEffect(() => { try { setSimpleNav(localStorage.getItem("admin_simple_menu") === "1"); } catch {} }, []);
  const flipSimple = () => setSimpleNav((v) => { const n = !v; try { localStorage.setItem("admin_simple_menu", n ? "1" : "0"); } catch {} return n; });
  // Welcome steps card (co-admin only): server says whether the first 5 days are still running; X hides it for this login session.
  const [welcomeOn, setWelcomeOn] = useState(false);
  const [welcomeClosed, setWelcomeClosed] = useState(false);
  const [ownWeb, setOwnWeb] = useState(false); // owner chose "co-admin's own web": show the Sub-stores page
  useEffect(() => {
    try { if (sessionStorage.getItem("welcome_closed") === "1") setWelcomeClosed(true); } catch {}
    (async () => {
      try {
        const j = await (await fetch("/api/admin/store-options", { cache: "no-store" })).json();
        if (j?.success && j.isOwner !== true && j.welcome?.show === true) setWelcomeOn(true);
        if (j?.success && j.isOwner !== true && j.options?.resellerLaunch === true && j.options?.launchMode === "own") setOwnWeb(true);
      } catch {}
    })();
  }, []);
  const [menuOpen, setMenuOpen] = useState(false);

  // Add-stock state
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedDuration, setSelectedDuration] = useState("");
  const [availableStock, setAvailableStock] = useState(0);
  const [newKeys, setNewKeys] = useState("");

  // Search box for the Stock Keys list (Inventory tab)
  const [stockSearchQuery, setStockSearchQuery] = useState("");

  // Pricing state
  const [priceOverrides, setPriceOverrides] = useState<Record<string, PriceOverride>>({});
  const [priceProduct, setPriceProduct] = useState<Product | null>(null);
  const [priceDrafts, setPriceDrafts] = useState<Record<string, { priceINR: string; resellerPrice: string }>>({});
  const [isSavingPrices, setIsSavingPrices] = useState(false);
  // VIP prices (common for all VIP resellers) shown beside User / Reseller in the one-product editor.
  const [vipPrices, setVipPrices] = useState<Record<string, number>>({});
  const [vipDrafts, setVipDrafts] = useState<Record<string, string>>({});
  useEffect(() => {
    fetch("/api/admin/vip-role", { cache: "no-store" }).then((r) => r.json()).then((j) => { if (j?.success) setVipPrices(j.prices || {}); }).catch(() => {});
  }, []);
  const [pricingMode, setPricingMode] = useState<"one" | "all" | "coupons">("one");
  const [priceError, setPriceError] = useState<string | null>(null);
  const [priceSavedAt, setPriceSavedAt] = useState<number | null>(null);

  // Status state — stored in the same product_prices table as a special row,
  // and each row saves immediately.
  const [statusOverrides, setStatusOverrides] = useState<Record<string, ProductStatus>>({});
  const [savingStatusFor, setSavingStatusFor] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [botMaint, setBotMaint] = useState<string[]>([]);
  useEffect(() => {
    if (activeTab !== "status") return;
    fetch("/api/admin/shop-bot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "products" }) }).then((r) => r.json()).then((j) => { if (j?.success) setBotMaint((j.groups || []).flatMap((g: any) => g.products.filter((p: any) => p.botMaint).map((p: any) => p.name))); }).catch(() => {});
  }, [activeTab]);
  async function setBotMaintFor(name: string, on: boolean) {
    setBotMaint((c) => (on ? Array.from(new Set([...c, name])) : c.filter((n) => n !== name)));
    try {
      const j = await (await fetch("/api/admin/shop-bot", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "maint_set", name, on }) })).json();
      if (!j?.success) throw new Error(j?.error || "Failed");
    } catch { setBotMaint((c) => (on ? c.filter((n) => n !== name) : Array.from(new Set([...c, name])))); }
  }

  // Purchases tab filter
  const [purchaseFilter, setPurchaseFilter] = useState<"all" | "today">("all");

  // User search + modal state
  const [userSearchQuery, setUserSearchQuery] = useState("");
  const [selectedUser, setSelectedUser] = useState<ManagedUser | null>(null);
  const [isManageModalOpen, setIsManageModalOpen] = useState(false);
  const [ledgerUser, setLedgerUser] = useState<{ username: string; balance: number } | null>(null);
  const [editRole, setEditRole] = useState("user");
  const [balanceAction, setBalanceAction] = useState<"add" | "remove" | "none">("none");
  const [amountInput, setAmountInput] = useState("");
  const [isSavingUser, setIsSavingUser] = useState(false);

  useEffect(() => {
    checkAdmin();
  }, []);

  async function checkAdmin() {
    try {
      // Role is decided by the server session, never by localStorage.
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      const json = await res.json();

      if (!json?.success || !json?.user) {
        window.location.href = "/login";
        return;
      }

      const role = String(json.user.role || "").toLowerCase();
      if (role !== "admin" && role !== "coadmin") {
        setLoading(false);
        window.location.href = "/";
        return;
      }

      setIsOwnerAdmin(role === "admin");
      await loadDashboard();
    } catch (err) {
      console.error("Auth check error:", err);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (selectedProduct && selectedDuration) {
      loadStock();
    }
  }, [selectedProduct, selectedDuration]);

  async function loadDashboard() {
    const res = await fetch("/api/admin/data", { cache: "no-store" });
    const json = await res.json().catch(() => ({}));

    if (!res.ok || !json?.success) {
      console.error("Failed to load admin data:", json?.error);
      return {} as Record<string, PriceOverride>;
    }

    const stockData: any[] = json.keys || [];
    setUnmatchedStock(Array.isArray(json.unmatchedStock) ? json.unmatchedStock : []);
    const usersData: any[] = json.users || [];
    const walletsData: any[] = json.wallets || [];
    const purchaseData: any[] = json.purchases || [];
    const priceRows: any[] = json.priceRows || [];

    setAllProducts(Array.isArray(json.products) ? json.products : []);

    const walletMap = new Map(walletsData.map((w: any) => [w.username, w.balance]));

    // Join number: 1 = oldest account. Newest members have the biggest number.
    const joinOrder = [...usersData].sort((a: any, b: any) => {
      const ta = a?.created_at ? Date.parse(a.created_at) : 0;
      const tb = b?.created_at ? Date.parse(b.created_at) : 0;
      return ta - tb || String(a?.id ?? "").localeCompare(String(b?.id ?? ""), undefined, { numeric: true });
    });
    const joinNo = new Map<any, number>(joinOrder.map((u: any, i: number) => [u, i + 1]));
    const enrichedUsers: ManagedUser[] = usersData.map((u: any) => ({
      ...u,
      join_no: joinNo.get(u),
      wallet_balance: walletMap.get(u.username) ?? 0,
    }));

    // Price + status both live in product_prices (status = special "__status__" row).
    // Empty is fine, everything falls back to products.ts.
    const overrideMap: Record<string, PriceOverride> = {};
    const statusMap: Record<string, ProductStatus> = {};
    priceRows.forEach((row: any) => {
      if (row.duration === STATUS_ROW) {
        statusMap[row.product_name] = Number(row.price_inr) === 1 ? "MAINTENANCE" : "ONLINE";
        return;
      }
      overrideMap[`${row.product_name}::${row.duration}`] = {
        priceINR: Number(row.price_inr),
        resellerPrice: row.reseller_price != null ? Number(row.reseller_price) : undefined,
      };
    });

    setKeys(stockData);
    setUsers(enrichedUsers);
    setPurchases(purchaseData);
    setPurchaseTotal(typeof json.purchaseTotal === "number" ? json.purchaseTotal : null);
    setPriceOverrides(overrideMap);
    setStatusOverrides(statusMap);
    return overrideMap;
  }

  async function loadStock() {
    if (!selectedProduct?.name || !selectedDuration) return;

    try {
      const json = await adminPost({
        action: "stock_count",
        product_name: selectedProduct.name,
        duration: selectedDuration,
      });
      setAvailableStock(json.count || 0);
    } catch {
      setAvailableStock(0);
    }
  }

  async function handleAddStock() {
    if (!selectedProduct || !selectedDuration || !newKeys.trim()) {
      alert("Please fill all product details and paste at least one key.");
      return;
    }

    const splitKeys = newKeys
      .split("\n")
      .map((key) => key.trim())
      .filter(Boolean);

    if (splitKeys.length === 0) return;

    try {
      await adminPost({
        action: "add_stock",
        product_name: selectedProduct.name,
        duration: selectedDuration,
        keys: splitKeys,
      });

      alert("Stock Added Successfully");
      setNewKeys("");
      loadDashboard();
      loadStock();
    } catch (err: any) {
      alert(err?.message || "Could not add stock.");
    }
  }

  async function deleteStock(id: number) {
    if (!confirm("Delete this stock key?")) return;

    try {
      await adminPost({ action: "delete_stock", id });

      loadDashboard();
      if (selectedProduct && selectedDuration) {
        loadStock();
      }
    } catch (err: any) {
      alert(err?.message || "Could not delete key.");
    }
  }

  const handleExitAdminConsole = () => {
    window.location.href = "/";
  };

  // ---- pricing ----

  function buildDraftsFromOverrides(product: Product, overrides: Record<string, PriceOverride>) {
    const drafts: Record<string, { priceINR: string; resellerPrice: string }> = {};
    product.prices.forEach((tier) => {
      const resolved = resolvePrice(overrides, product.name, tier.duration, tier);
      drafts[tier.duration] = {
        priceINR: String(resolved.priceINR),
        resellerPrice: String(resolved.resellerPrice),
      };
    });
    return drafts;
  }

  function handleSelectPriceProduct(name: string) {
    setPriceError(null);
    setPriceSavedAt(null);
    const found = allProducts.find((p) => p.name === name) || null;
    setPriceProduct(found);
    if (!found) {
      setPriceDrafts({});
      return;
    }
    // Always build the drafts from the latest known overrides, so the currently
    // saved price (not just the hard-coded base price) shows up immediately.
    setPriceDrafts(buildDraftsFromOverrides(found, priceOverrides));
    setVipDrafts({});
  }

  async function handleSavePrices() {
    if (!priceProduct) return;
    setIsSavingPrices(true);
    setPriceError(null);
    setPriceSavedAt(null);

    try {
      const rows = Object.entries(priceDrafts)
        .map(([duration, draft]) => ({
          product_name: priceProduct.name,
          duration,
          price_inr: parseFloat(draft.priceINR),
          reseller_price: draft.resellerPrice ? parseFloat(draft.resellerPrice) : null,
        }))
        .filter((r) => !isNaN(r.price_inr));

      await adminPost({ action: "save_prices", rows });

      const vipOut: Record<string, string | null> = {};
      for (const [duration, v] of Object.entries(vipDrafts)) {
        const k = `${priceProduct.name}::${duration}`;
        if (v !== (vipPrices[k] != null ? String(vipPrices[k]) : "")) vipOut[k] = v.trim() === "" ? null : v;
      }
      if (Object.keys(vipOut).length) {
        const res = await fetch("/api/admin/vip-role", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "prices", prices: vipOut }), cache: "no-store" });
        const j = await res.json().catch(() => ({}));
        if (!res.ok || j?.success === false) throw new Error(j?.error || "VIP prices could not be saved.");
        setVipPrices(j.prices || {});
        setVipDrafts({});
      }

      // Re-pull from the DB so what's on screen always matches what's actually saved,
      // instead of trusting local state alone.
      const freshOverrides = await loadDashboard();
      setPriceDrafts(buildDraftsFromOverrides(priceProduct, freshOverrides));
      setPriceSavedAt(Date.now());
    } catch (err: any) {
      setPriceError(friendlyDbError(err?.message || "Failed to update prices."));
    } finally {
      setIsSavingPrices(false);
    }
  }

  // ---- status ----

  async function handleSetProductStatus(productName: string, status: ProductStatus) {
    const current = statusOverrides[productName] ?? allProducts.find((p) => p.name === productName)?.status;
    if (current === status) return; // already set, nothing to save

    setSavingStatusFor(productName);
    setStatusError(null);

    try {
      // Same table + same save method as prices. Status is a special row:
      // duration "__status__", price_inr 0 = ONLINE, 1 = MAINTENANCE.
      await adminPost({ action: "set_status", product_name: productName, status });

      // Re-pull from the DB so this always reflects what's actually saved.
      await loadDashboard();
    } catch (err: any) {
      setStatusError(friendlyDbError(err?.message || "Failed to update status."));
    } finally {
      setSavingStatusFor(null);
    }
  }

  // ---- derived data ----

  // One counting rule everywhere (lib/delivery.ts): unused keys, ignoring letter case and extra spaces.
  const stockCounts = useMemo(() => buildStockCountMap(keys), [keys]);

  const stockMatrix = useMemo(() => {
    return allProducts.map((product) => ({
      id: product.id,
      name: product.name,
      rows: product.prices.map((tier) => {
        const mode = deliveryModeForTier(tier as any, product.fulfillmentType);
        return {
          duration: tier.duration,
          mode,
          count: stockCounts.get(stockCountKey(product.name, tier.duration)) ?? 0,
        };
      }),
    }));
  }, [stockCounts, allProducts]);

  // Only LOCAL durations can run out of keys; API durations are supplied by the seller.
  const lowStockAlerts = useMemo(() => {
    const threshold = 3;
    const list: { product: string; duration: string; count: number }[] = [];
    stockMatrix.forEach((p) =>
      p.rows.forEach((r) => {
        if (r.mode === "LOCAL" && r.count <= threshold) list.push({ product: p.name, duration: r.duration, count: r.count });
      })
    );
    return list.sort((a, b) => a.count - b.count).slice(0, 8);
  }, [stockMatrix]);

  // Newest first, by the real purchase time (ids are not in time order). Rows with no saved time go last.
  const purchaseTime = (p: any) => Date.parse(String(p?.purchased_at || p?.created_at || "")) || 0;
  const sortedPurchases = useMemo(
    () => purchases.map((p, i) => ({ p, i })).sort((a, b) => purchaseTime(b.p) - purchaseTime(a.p) || a.i - b.i).map((x) => x.p),
    [purchases]
  );
  const todayPurchases = useMemo(() => {
    const todayStr = new Date().toDateString();
    return sortedPurchases.filter((p) => purchaseTime(p) > 0 && new Date(purchaseTime(p)).toDateString() === todayStr);
  }, [sortedPurchases]);

  const todayRevenue = useMemo(() => {
    return todayPurchases.reduce((sum, p) => {
      const product = allProducts.find((x) => x.name === p.product_name);
      const tier = product?.prices.find((t) => t.duration === p.duration);
      const resolved = resolvePrice(priceOverrides, p.product_name, p.duration, tier);
      return sum + resolved.priceINR;
    }, 0);
  }, [todayPurchases, priceOverrides]);

  // Today's sales per product (what was really paid; falls back to the list price for old rows).
  const todayByProduct = useMemo(() => {
    const m = new Map<string, { total: number; count: number }>();
    for (const p of todayPurchases as any[]) {
      let amt = Number(String(p.price_paid ?? "").replace(/[^0-9.]/g, ""));
      if (!Number.isFinite(amt) || !p.price_paid) {
        const product = allProducts.find((x) => x.name === p.product_name);
        amt = resolvePrice(priceOverrides, p.product_name, p.duration, product?.prices.find((t) => t.duration === p.duration)).priceINR;
      }
      const cur = m.get(p.product_name) ?? { total: 0, count: 0 };
      m.set(p.product_name, { total: cur.total + amt, count: cur.count + 1 });
    }
    return Array.from(m.entries()).map(([name, v]) => ({ name, ...v })).sort((a, b) => b.total - a.total);
  }, [todayPurchases, priceOverrides, allProducts]);

  // Filters the Stock Keys list by product name, duration, or key code.
  const filteredKeys = useMemo(() => {
    if (!stockSearchQuery.trim()) return keys;
    const query = stockSearchQuery.trim().toLowerCase();

    return keys.filter((k) => {
      const productMatch = String(k.product_name || "").toLowerCase().includes(query);
      const durationMatch = String(k.duration || "").toLowerCase().includes(query);
      const keyMatch = String(k.key_code || "").toLowerCase().includes(query);
      return productMatch || durationMatch || keyMatch;
    });
  }, [keys, stockSearchQuery]);

  const filteredUsers = useMemo(() => {
    if (!userSearchQuery.trim()) return users;
    const query = userSearchQuery.trim().toLowerCase();

    return users.filter((u) => {
      const usernameMatch = String(u.username || "").toLowerCase().includes(query);
      const emailMatch = String(u.email || "").toLowerCase().includes(query);
      const mobileMatch = String(u.mobile_number || u.phone || "").toLowerCase().includes(query);
      return usernameMatch || emailMatch || mobileMatch;
    });
  }, [users, userSearchQuery]);

  // Resellers only — feeds the VIP Prices tab.
  const resellerOptions = useMemo(
    () =>
      users
        .filter((u) => u.role === "reseller" && String(u.username || "").trim() !== "")
        .map((u) => ({ username: u.username, email: u.email })),
    [users]
  );

  const handleOpenManageModal = (user: ManagedUser) => {
    setSelectedUser(user);
    setEditRole(user.role || "user");
    setBalanceAction("none");
    setAmountInput("");
    setIsManageModalOpen(true);
  };

  const [resetAsked, setResetAsked] = useState<string[]>([]);
  const [resetVerified, setResetVerified] = useState<string[]>([]);
  useEffect(() => {
    if (activeTab !== "users") return;
    adminPost({ action: "password_requests" }).then((j: any) => { setResetAsked(Array.isArray(j?.users) ? j.users : []); setResetVerified(Array.isArray(j?.verified) ? j.verified : []); }).catch(() => {});
  }, [activeTab]);

  /* ---- create account (owner store + every co-admin store; the server picks the store from the session) ---- */
  const emptyCreate = { username: "", password: "", role: "user", balance: "", email: "", mobile: "" };
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(emptyCreate);
  const [createBusy, setCreateBusy] = useState(false);
  const [createError, setCreateError] = useState("");
  const [createdInfo, setCreatedInfo] = useState<{ username: string; password: string; balance: number } | null>(null);

  const handleCreateAccount = async () => {
    setCreateError("");
    const f = createForm;
    if (!/^[A-Za-z0-9_.-]{3,32}$/.test(f.username.trim())) { setCreateError("Username: 3-32 letters, numbers, . _ -"); return; }
    if (f.password.length < 6) { setCreateError("Password must be at least 6 characters."); return; }
    setCreateBusy(true);
    try {
      const j: any = await adminPost({ action: "create_user", username: f.username.trim(), password: f.password, role: f.role, balance: f.balance === "" ? 0 : Number(f.balance), email: f.email.trim(), mobile: f.mobile.trim() });
      setCreatedInfo({ username: j.username, password: f.password, balance: Number(j.balance || 0) });
      if (j.warning) alert(j.warning);
      setCreateForm(emptyCreate);
      loadDashboard();
    } catch (err: any) {
      setCreateError(err?.message || "Could not create the account.");
    } finally {
      setCreateBusy(false);
    }
  };

  const handleResetCode = async (u: ManagedUser) => {
    if (u.id == null) { alert("This user record has no ID. Refresh the admin page and try again."); return; }
    if (!window.confirm(`Make a one-time reset CODE for @${u.username}?\n\nThe customer keeps their old password until they use the code on the login page (Forgot password > I have a code). The code works for 24 hours.`)) return;
    try {
      const j: any = await adminPost({ action: "reset_code", userId: String(u.id) });
      window.prompt(`Reset code for @${u.username} (valid ${j.hours} hours, shown only once). Send it to the customer:`, j.code);
      setResetAsked((a) => a.filter((x) => x !== u.username));
    } catch (err: any) {
      alert(err?.message || "Could not create the code.");
    }
  };

  const handleResetPassword = async (u: ManagedUser) => {
    if (u.id == null) { alert("This user record has no ID. Refresh the admin page and try again."); return; }
    if (!window.confirm(`Reset the password of @${u.username}?\n\nA new password is created and shown to you once. Their old password stops working.`)) return;
    try {
      const j: any = await adminPost({ action: "reset_password", userId: String(u.id) });
      window.prompt(`New password for @${u.username} (copy it now, it is shown only once). Send it to the user:`, j.password);
      setResetAsked((a) => a.filter((x) => x !== u.username));
    } catch (err: any) {
      alert(err?.message || "Could not reset this password.");
    }
  };

  const handleDeleteUser = async (u: ManagedUser) => {
    if (u.id == null) { alert("This user record has no ID. Refresh the admin page and try again."); return; }
    const ok = window.confirm(
      `Delete @${u.username}?\n\nThe login is removed and cannot be undone. Purchase and wallet history stay for your records.\nAn account with wallet money cannot be deleted (take the balance out first).`
    );
    if (!ok) return;
    try {
      await adminPost({ action: "delete_user", userId: String(u.id) });
      alert(`@${u.username} deleted.`);
      loadDashboard();
    } catch (err: any) {
      alert(err?.message || "Could not delete this user.");
    }
  };

  const handleSaveUserChanges = async () => {
    if (!selectedUser) return;
    setIsSavingUser(true);

    try {
      const numericAmount = parseFloat(amountInput);

      if (selectedUser.id == null) throw new Error("This user record has no ID. Refresh the admin page and try again.");
      await adminPost({
        action: "update_user",
        userId: String(selectedUser.id),
        username: selectedUser.username,
        role: editRole,
        balanceAction,
        amount: !isNaN(numericAmount) && numericAmount > 0 ? numericAmount : 0,
      });

      alert("User updated successfully");
      setIsManageModalOpen(false);
      loadDashboard();
    } catch (err: any) {
      alert(err?.message || "Failed to update user");
    } finally {
      setIsSavingUser(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center gap-3">
        <div className="h-9 w-9 rounded-full border-2 border-slate-800 border-t-indigo-500 animate-spin" />
        <p className="text-xs font-medium tracking-wide text-slate-400 animate-pulse">
          Loading admin console…
        </p>
      </div>
    );
  }

  const ALL_TABS: { id: Tab; label: string; icon: any; count?: number }[] = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "inventory", label: "Inventory", icon: Boxes, count: keys.length },
    { id: "pricing", label: "Pricing", icon: Tag },
    { id: "status", label: "Status", icon: Power, count: allProducts.length },
    { id: "products", label: "Products", icon: Package },
    { id: "vip", label: "VIP Prices", icon: Crown },
    { id: "api", label: "API System", icon: Plug },
    { id: "gateway", label: "Payments", icon: CreditCard },
    { id: "telegram", label: "Telegram", icon: Bell },
    { id: "shopbot", label: "Telegram bot", icon: Bot },
    ...(isOwnerAdmin
      ? ([{ id: "coadmins", label: "Co-admins", icon: Store }, { id: "guildapi", label: "Guild partners", icon: Crown }, { id: "sarif", label: "Sarif", icon: KeyRound }, { id: "vipportal", label: "VIP Portal", icon: Crown }] as { id: Tab; label: string; icon: any; count?: number }[])
      : []),
    { id: "branding", label: "Branding", icon: Palette },
    { id: "domain", label: "Domain", icon: Globe },
    { id: "guide", label: "Setup Guide", icon: BookOpen },
    ...(!isOwnerAdmin ? ([{ id: "subscription", label: "Subscription", icon: CreditCard }] as { id: Tab; label: string; icon: any; count?: number }[]) : []),
    ...(!isOwnerAdmin && ownWeb ? ([{ id: "substores", label: "Sub-stores", icon: Store }] as { id: Tab; label: string; icon: any; count?: number }[]) : []),
    { id: "purchases", label: "Purchases", icon: History, count: purchases.length },
    { id: "deposits", label: "Deposits", icon: Wallet },
    { id: "users", label: "Users", icon: Users, count: users.length },
  ];
  // Co-admins get simple everyday names and an easy-first order; the owner keeps the original tabs.
  const SIMPLE: Partial<Record<Tab, string>> = {
    // (names are the original simple ones: nothing renamed for co-admins)
  };
  const COADMIN_ORDER: Tab[] = ["overview", "guide", "subscription", "substores", "api", "products", "pricing", "status", "gateway", "branding", "domain", "users", "purchases", "deposits", "inventory", "vip", "telegram", "shopbot"];
  const TABS = isOwnerAdmin
    ? ALL_TABS
    : COADMIN_ORDER.map((id) => ALL_TABS.find((t) => t.id === id)).filter(Boolean).map((t) => ({ ...t!, label: SIMPLE[t!.id] ?? t!.label }));
  const activeLabel = TABS.find((t) => t.id === activeTab)?.label ?? "Menu";

  return (
    <div className="min-h-screen bg-[#0A0E14] text-slate-100 font-sans antialiased selection:bg-indigo-500 selection:text-white">
      {/* HEADER + TABS (sticky together) */}
      <div className="sticky top-0 z-50">
        <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur-md">
          <div className="max-w-7xl mx-auto px-3 sm:px-4 md:px-8 py-3 sm:py-4 flex items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <div className="h-9 w-9 sm:h-10 sm:w-10 shrink-0 rounded-xl bg-indigo-600 flex items-center justify-center shadow-lg shadow-indigo-600/20">
                <Shield className="h-5 w-5 text-white" />
              </div>
              <div className="min-w-0">
                <h1 className="truncate max-w-[40vw] sm:max-w-none text-sm sm:text-base font-bold text-white tracking-tight">{brand.isOwner ? "JPrimeCheats" : brand.name}</h1>
                <p className="hidden sm:block text-xs text-slate-400 font-medium">Admin Control Panel</p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2 sm:gap-3">
              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-violet-200 border border-violet-500/30 bg-violet-500/10 px-2.5 py-1.5 rounded-full cursor-pointer select-none">
                <input type="checkbox" checked={simpleNav} onChange={flipSimple} className="h-3.5 w-3.5" />
                Simple menu
              </label>
              <div className="hidden sm:flex items-center gap-2 text-xs text-emerald-400 border border-emerald-500/20 bg-emerald-500/10 px-3 py-1.5 rounded-full">
                <Activity className="h-3.5 w-3.5" />
                <span className="font-medium">System Live</span>
              </div>
              <ChangePasswordButton label className="flex items-center gap-2 bg-slate-800 hover:bg-indigo-600/20 border border-slate-700 text-slate-300 text-xs font-semibold px-2.5 sm:px-3.5 py-2 rounded-xl transition-all cursor-pointer [&_svg]:h-3.5 [&_svg]:w-3.5 [&_span]:text-xs [&_span]:hidden sm:[&_span]:inline" />
              <button
                onClick={handleExitAdminConsole}
                aria-label="Exit console"
                className="flex items-center gap-2 bg-slate-800 hover:bg-rose-600/20 hover:text-rose-400 border border-slate-700 hover:border-rose-500/30 text-slate-300 text-xs font-semibold px-2.5 sm:px-3.5 py-2 rounded-xl transition-all cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Exit Console</span>
              </button>
            </div>
          </div>
        </header>

        {/* PHONE: one big button opens a grid of large, easy-to-tap pages */}
        <nav style={simpleNav ? { display: "none" } : undefined} className="md:hidden border-b border-slate-800 bg-[#0A0E14]/95 backdrop-blur-md">
          <button onClick={() => setMenuOpen((v) => !v)} aria-expanded={menuOpen}
            className="flex w-full items-center justify-between px-4 py-3 text-sm font-bold text-white cursor-pointer">
            <span className="flex items-center gap-2">{menuOpen ? <X className="h-4 w-4" /> : <LayoutDashboard className="h-4 w-4 text-indigo-400" />}{menuOpen ? "Close menu" : activeLabel}</span>
            <span className="flex items-center gap-1 text-xs font-semibold text-slate-400">{menuOpen ? "" : "All pages"}<ChevronDown className={`h-4 w-4 transition-transform ${menuOpen ? "rotate-180" : ""}`} /></span>
          </button>
          {menuOpen && (
            <div className="grid max-h-[70vh] grid-cols-3 gap-2 overflow-y-auto px-3 pb-3">
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.id;
                return (
                  <button key={tab.id} onClick={() => { setActiveTab(tab.id); setMenuOpen(false); window.scrollTo({ top: 0 }); }}
                    className={`flex min-h-[76px] flex-col items-center justify-center gap-1.5 rounded-xl border px-1.5 py-2 text-center text-[11px] font-semibold leading-tight cursor-pointer ${active ? "border-indigo-500 bg-indigo-500/15 text-white" : "border-slate-800 bg-slate-900/60 text-slate-300"}`}>
                    <Icon className="h-5 w-5" />
                    <span className="break-words">{tab.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </nav>

        <nav style={simpleNav ? { display: "none" } : undefined} className="hidden md:block border-b border-slate-800 bg-[#0A0E14]/95 backdrop-blur-md">
          <div className="max-w-7xl mx-auto px-4 md:px-8 flex gap-1 overflow-x-auto">
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-4 py-3 text-xs font-semibold whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                    active ? "border-indigo-500 text-white" : "border-transparent text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {tab.label}
                  {tab.count !== undefined && (
                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                        active ? "bg-indigo-500/20 text-indigo-300" : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {tab.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </nav>
        {simpleNav && <SimpleNav tabs={TABS as any} active={activeTab} onSelect={(id) => setActiveTab(id as Tab)} open={simpleOpen} setOpen={setSimpleOpen} name={brand.isOwner ? "JPrimeCheats" : brand.name} />}
      </div>

      <main className="max-w-7xl mx-auto p-4 md:p-8">
        {/* OVERVIEW */}
        {activeTab === "overview" && (
          <div className="space-y-6">
            {!isOwnerAdmin && welcomeOn && !welcomeClosed && (
              <div className="relative rounded-2xl border border-indigo-500/30 bg-gradient-to-br from-indigo-600/15 to-fuchsia-600/10 p-4 sm:p-5">
                <button
                  type="button"
                  aria-label="Close welcome steps"
                  onClick={() => { setWelcomeClosed(true); try { sessionStorage.setItem("welcome_closed", "1"); } catch {} }}
                  className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white cursor-pointer"
                ><X className="h-4 w-4" /></button>
                <p className="pr-8 text-base font-bold text-white">Welcome! Do these 5 steps to start selling</p>
                <p className="mt-0.5 text-xs text-slate-400">Tap a step. Take your time - you can come back any time.</p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                  {([
                    ["1", "Connect your wallet", "Link your main account and pick a plan.", "subscription"],
                    ["2", "Get products", "Pick products from the JPRIME list. No typing needed.", "api"],
                    ["3", "Set your prices", "Choose how much you sell for.", "pricing"],
                    ["4", "Add payment", "So customers can add money.", "gateway"],
                    ["5", "Make it yours", "Name, colors and logo.", "branding"],
                  ] as [string, string, string, Tab][]).map(([n, t, d, tab]) => (
                    <button key={n} onClick={() => { setActiveTab(tab); window.scrollTo({ top: 0 }); }}
                      className="flex items-start gap-3 rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-left hover:border-indigo-500/60 active:scale-[0.99] cursor-pointer">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">{n}</span>
                      <span className="min-w-0"><span className="block text-sm font-semibold text-white">{t}</span><span className="block text-[11px] leading-snug text-slate-400">{d}</span></span>
                    </button>
                  ))}
                </div>
                <button onClick={() => { setActiveTab("guide"); window.scrollTo({ top: 0 }); }} className="mt-3 text-xs font-semibold text-indigo-300 underline cursor-pointer">Need help? Open the Setup Guide</button>
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard icon={Package} label="Available Stock" value={keys.length} accent="bg-blue-500/10 text-blue-400" sub="Unused keys across all products" />
              <StatCard icon={Users} label="Registered Users" value={users.length} accent="bg-violet-500/10 text-violet-400" sub="Managed active accounts" />
              <StatCard icon={ShoppingCart} label="Total Purchases" value={purchaseTotal ?? purchases.length} accent="bg-amber-500/10 text-amber-400" sub="All-time completed orders" />
              <StatCard icon={Calendar} label="Today's Sales" value={todayPurchases.length} accent="bg-emerald-500/10 text-emerald-400" sub={`₹${todayRevenue.toFixed(2)} revenue today`} />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <TodayDepositsCard />
              <SectionCard icon={ShoppingCart} title="Today's sales by product">
                {todayByProduct.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">No sales today yet.</p>
                ) : (
                  <div className="space-y-2">
                    {todayByProduct.map((x) => (
                      <div key={x.name} className="flex items-center justify-between bg-slate-950/50 border border-slate-800 rounded-lg px-3.5 py-2.5">
                        <div className="min-w-0"><p className="text-xs font-semibold text-white truncate">{x.name}</p><p className="text-[11px] text-slate-500">{x.count} sale{x.count === 1 ? "" : "s"}</p></div>
                        <span className="text-xs font-bold text-emerald-300">₹{x.total.toLocaleString("en-IN", { maximumFractionDigits: 2 })}</span>
                      </div>
                    ))}
                  </div>
                )}
              </SectionCard>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <SectionCard icon={AlertTriangle} title="Low Stock Alerts">
                {lowStockAlerts.length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center">All products are well stocked.</p>
                ) : (
                  <div className="space-y-2">
                    {lowStockAlerts.map((item) => (
                      <div key={`${item.product}-${item.duration}`} className="flex items-center justify-between bg-slate-950/50 border border-slate-800 rounded-lg px-3.5 py-2.5">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white truncate">{item.product}</p>
                          <p className="text-[11px] text-slate-500">{item.duration}</p>
                        </div>
                        <span className={`text-xs font-bold px-2 py-0.5 rounded-md ${item.count === 0 ? "bg-rose-500/10 text-rose-400" : "bg-amber-500/10 text-amber-400"}`}>
                          {item.count} left
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </SectionCard>

              <SectionCard icon={History} title="Recent Purchases">
                {purchases.length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center">No purchases recorded yet.</p>
                ) : (
                  <div className="space-y-2">
                    {purchases.slice(0, 6).map((p, i) => (
                      <div key={p.id || i} className="flex items-center justify-between bg-slate-950/50 border border-slate-800 rounded-lg px-3.5 py-2.5">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white truncate">{p.product_name}</p>
                          <p className="text-[11px] text-slate-500">{p.duration}</p>
                        </div>
                        <span className="text-[11px] font-semibold text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded-md">
                          @{p.username}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </SectionCard>
            </div>
          </div>
        )}

        {/* INVENTORY */}
        {activeTab === "inventory" && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-5">
                <SectionCard icon={PackagePlus} title="Add Inventory Keys">
                  <div className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-slate-400 block">Select Product</label>
                      <div className="relative">
                        <select
                          value={selectedProduct?.name || ""}
                          onChange={(e) => {
                            const found = inventoryProducts.find((p) => p.name === e.target.value) || null;
                            setSelectedProduct(found);
                            setSelectedDuration("");
                          }}
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 pl-3.5 pr-9 text-xs text-slate-100 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all appearance-none cursor-pointer"
                        >
                          <option value="">Choose product…</option>
                          {inventoryProducts.map((p) => (
                            <option key={p.id} value={p.name}>{p.name}</option>
                          ))}
                        </select>
                        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-slate-400 block">Select Duration</label>
                      <div className="relative">
                        <select
                          value={selectedDuration}
                          onChange={(e) => setSelectedDuration(e.target.value)}
                          disabled={!selectedProduct}
                          className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 pl-3.5 pr-9 text-xs text-slate-100 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all appearance-none cursor-pointer disabled:bg-slate-950/40 disabled:text-slate-600 disabled:cursor-not-allowed"
                        >
                          <option value="">Choose duration…</option>
                          {selectedProduct?.prices.map((tier: PriceTier) => (
                            <option key={tier.duration} value={tier.duration}>{tier.duration}</option>
                          ))}
                        </select>
                        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                      </div>
                    </div>

                    <div className="bg-slate-950/50 border border-slate-800 rounded-xl px-4 py-3 flex items-center justify-between text-xs font-medium">
                      <span className="text-slate-400">Unused keys for selection</span>
                      <span className="font-bold text-indigo-400 text-sm tabular-nums">{availableStock}</span>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-slate-400 block">License Keys (One per line)</label>
                      <textarea
                        placeholder="Paste license keys here..."
                        value={newKeys}
                        onChange={(e) => setNewKeys(e.target.value)}
                        className="w-full h-32 bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 text-xs font-mono text-slate-200 placeholder-slate-600 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all resize-none custom-scrollbar"
                      />
                    </div>

                    <button
                      onClick={handleAddStock}
                      className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs py-3 rounded-xl transition-all shadow-md shadow-indigo-600/20 cursor-pointer active:scale-98"
                    >
                      Add Keys To Stock
                    </button>
                  </div>
                </SectionCard>
              </div>

              <div className="lg:col-span-7">
                <SectionCard icon={LayoutGrid} title="Stock Matrix — All Products & Durations">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[460px] overflow-y-auto custom-scrollbar pr-1">
                    {stockMatrix.map((product) => (
                      <div key={product.id} className="bg-slate-950/50 border border-slate-800 rounded-xl p-3.5 space-y-2.5">
                        <p className="text-xs font-bold text-white truncate">{product.name}</p>
                        <div className="grid grid-cols-3 gap-2">
                          {product.rows.map((row) => (
                            <StockBox key={row.duration} duration={row.duration} count={row.count} api={row.mode === "API"} />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 text-[11px] text-slate-500">
                    API = delivered by bb team admin / whitex seller hub / tahir seller, no local keys needed.
                  </p>
                  {unmatchedStock.length > 0 && (
                    <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 space-y-1.5">
                      <p className="text-[11px] font-semibold text-amber-300">
                        {unmatchedStock.reduce((n, g) => n + g.count, 0)} unused key(s) match no product / duration in your catalogue, so customers can never receive them:
                      </p>
                      {unmatchedStock.slice(0, 10).map((g) => (
                        <p key={`${g.product_name}::${g.duration}`} className="text-[11px] text-amber-200/80 break-words">
                          {g.product_name} — {g.duration} ({g.count})
                        </p>
                      ))}
                    </div>
                  )}
                </SectionCard>
              </div>
            </div>

            {/* Search box in the header of the Stock Keys card */}
            <SectionCard
              icon={KeyRound}
              title={
                stockSearchQuery
                  ? `Stock Keys (${filteredKeys.length} of ${keys.length})`
                  : `Stock Keys (${keys.length})`
              }
              action={
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search product, duration, key..."
                    value={stockSearchQuery}
                    onChange={(e) => setStockSearchQuery(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2 pl-9 pr-8 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all"
                  />
                  {stockSearchQuery && (
                    <button
                      onClick={() => setStockSearchQuery("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 p-0.5 rounded-md"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              }
            >
              <StockList keys={filteredKeys} total={keys.length} onDeleteOne={deleteStock} onChanged={loadDashboard} />
            </SectionCard>
          </div>
        )}

        {/* PRICING */}
        {activeTab === "pricing" && (
          <div className="space-y-6">
            <div className="flex flex-wrap gap-2">
              {([
                { id: "one", label: "One product" },
                { id: "all", label: "All products" },
                { id: "coupons", label: "Coupon codes" },
              ] as const).map((m) => (
                <button
                  key={m.id}
                  onClick={() => setPricingMode(m.id)}
                  className={`text-xs font-semibold px-4 py-2 rounded-xl border cursor-pointer transition-colors ${
                    pricingMode === m.id
                      ? "bg-emerald-600 border-emerald-500 text-white"
                      : "bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {pricingMode === "all" && (
              <AllPricesEditor
                key={JSON.stringify(priceOverrides).length + ":" + allProducts.length}
                products={allProducts.map((p) => ({
                  name: p.name,
                  tiers: p.prices.map((tier: PriceTier) => {
                    const live = resolvePrice(priceOverrides, p.name, tier.duration, tier);
                    return {
                      duration: tier.duration,
                      retail: live.priceINR,
                      reseller: live.resellerPrice ? live.resellerPrice : null,
                    };
                  }),
                }))}
                onSave={async (rows) => {
                  await adminPost({ action: "save_prices", rows });
                  await loadDashboard();
                }}
              />
            )}

            {pricingMode === "coupons" && <CouponManager productNames={allProducts.map((p) => p.name)} />}

            {pricingMode === "one" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4">
              <SectionCard icon={Tag} title="Select Product">
                <div className="relative">
                  <select
                    value={priceProduct?.name || ""}
                    onChange={(e) => handleSelectPriceProduct(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 pl-3.5 pr-9 text-xs text-slate-100 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 transition-all appearance-none cursor-pointer"
                  >
                    <option value="">Choose product…</option>
                    {allProducts.map((p) => (
                      <option key={p.id} value={p.name}>{p.name}</option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                </div>
                <p className="text-[11px] text-slate-500 mt-3">
                  These prices are saved to the database. Your storefront checkout needs to read from the same table for customers to see the new price.
                </p>
                <div className="mt-3 flex items-start gap-2 bg-slate-950/50 border border-slate-800 rounded-lg px-3 py-2.5">
                  <Info className="h-3.5 w-3.5 text-slate-500 mt-0.5 shrink-0" />
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Fields below always load the currently saved price for each duration, not just the code default. If you don't see your last edit, saving likely failed — check the error banner on the right.
                  </p>
                </div>
              </SectionCard>
            </div>

            <div className="lg:col-span-8">
              <SectionCard
                icon={DollarSign}
                title={priceProduct ? `Edit Prices — ${priceProduct.name}` : "Edit Prices"}
                action={
                  priceProduct && (
                    <button
                      onClick={handleSavePrices}
                      disabled={isSavingPrices}
                      className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-semibold text-xs px-4 py-2 rounded-xl transition-all cursor-pointer"
                    >
                      {isSavingPrices && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      Save Changes
                    </button>
                  )
                }
              >
                {!priceProduct ? (
                  <p className="text-xs text-slate-500 py-8 text-center">Select a product on the left to edit its prices.</p>
                ) : (
                  <div className="space-y-3">
                    {priceError && (
                      <div className="flex items-start gap-2 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3.5 py-3">
                        <AlertTriangle className="h-3.5 w-3.5 text-rose-400 mt-0.5 shrink-0" />
                        <pre className="text-[11px] text-rose-300 whitespace-pre-wrap font-sans leading-relaxed">{priceError}</pre>
                      </div>
                    )}
                    {priceSavedAt && !priceError && (
                      <div className="flex items-center gap-2 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-3.5 py-2.5">
                        <span className="text-[11px] text-emerald-400 font-medium">Prices saved and reloaded from the database.</span>
                      </div>
                    )}

                    <div className="grid grid-cols-[1fr_84px_84px_84px] gap-3 px-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                      <span>Duration</span>
                      <span className="text-right">User ₹</span>
                      <span className="text-right">Reseller ₹</span>
                      <span className="text-right text-amber-400">VIP ₹</span>
                    </div>
                    {priceProduct.prices.map((tier: PriceTier) => {
                      const live = resolvePrice(priceOverrides, priceProduct.name, tier.duration, tier);
                      return (
                      <div key={tier.duration} className="grid grid-cols-[1fr_84px_84px_84px] gap-3 items-center bg-slate-950/50 border border-slate-800 rounded-lg px-3 py-2.5">
                        <div className="min-w-0">
                          <span className="text-xs font-medium text-slate-300 block">{tier.duration}</span>
                          <span className="text-[10px] text-slate-500">
                            Live now: <span className="text-emerald-400 font-semibold">₹{live.priceINR}</span>
                            {live.resellerPrice ? (
                              <> · reseller <span className="text-emerald-400 font-semibold">₹{live.resellerPrice}</span></>
                            ) : null}
                          </span>
                        </div>
                        <input
                          type="text" inputMode="decimal"
                          value={priceDrafts[tier.duration]?.priceINR ?? ""}
                          onChange={(e) =>
                            setPriceDrafts((prev) => ({
                              ...prev,
                              [tier.duration]: { ...prev[tier.duration], priceINR: e.target.value.replace(",", ".").replace(/[^0-9.]/g, "") },
                            }))
                          }
                          className="w-full bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-2 text-xs text-slate-100 text-right outline-none focus:border-emerald-500"
                        />
                        <input
                          type="text" inputMode="decimal"
                          value={priceDrafts[tier.duration]?.resellerPrice ?? ""}
                          onChange={(e) =>
                            setPriceDrafts((prev) => ({
                              ...prev,
                              [tier.duration]: { ...prev[tier.duration], resellerPrice: e.target.value.replace(",", ".").replace(/[^0-9.]/g, "") },
                            }))
                          }
                          className="w-full bg-slate-950 border border-slate-800 rounded-lg py-1.5 px-2 text-xs text-slate-100 text-right outline-none focus:border-emerald-500"
                        />
                        <input
                          type="text" inputMode="decimal"
                          placeholder="as reseller"
                          value={vipDrafts[tier.duration] ?? (vipPrices[`${priceProduct.name}::${tier.duration}`] != null ? String(vipPrices[`${priceProduct.name}::${tier.duration}`]) : "")}
                          onChange={(e) => setVipDrafts((prev) => ({ ...prev, [tier.duration]: e.target.value.replace(",", ".").replace(/[^0-9.]/g, "") }))}
                          className="w-full bg-slate-950 border border-amber-500/30 rounded-lg py-1.5 px-2 text-xs text-amber-200 text-right outline-none focus:border-amber-400 placeholder-slate-600"
                        />
                      </div>
                      );
                    })}
                    <CopyPricesPanel
                      source={priceProduct.name}
                      tiers={priceProduct.prices.map((tier: PriceTier) => ({
                        duration: tier.duration,
                        retail: priceDrafts[tier.duration]?.priceINR ?? "",
                        reseller: priceDrafts[tier.duration]?.resellerPrice ?? "",
                        vip: vipDrafts[tier.duration] ?? (vipPrices[`${priceProduct.name}::${tier.duration}`] != null ? String(vipPrices[`${priceProduct.name}::${tier.duration}`]) : ""),
                      }))}
                      targets={allProducts.map((p) => ({ name: p.name, durations: p.prices.map((t: PriceTier) => t.duration) }))}
                      save={async (rows) => { await adminPost({ action: "save_prices", rows }); }}
                      onDone={() => { loadDashboard(); fetch("/api/admin/vip-role", { cache: "no-store" }).then((r) => r.json()).then((j) => { if (j?.success) setVipPrices(j.prices || {}); }).catch(() => {}); }}
                    />
                  </div>
                )}
              </SectionCard>
            </div>
          </div>
            )}
          </div>
        )}

        {/* STATUS */}
        {activeTab === "status" && (
          <SectionCard icon={Power} title="Product Status">
            <p className="text-xs text-slate-500">
              Toggle whether a product shows as <span className="text-emerald-400 font-semibold">Online</span> or{" "}
              <span className="text-amber-400 font-semibold">Under Maintenance</span> on the storefront. Changes save
              instantly and take effect immediately — no redeploy needed.
            </p>

            {statusError && (
              <div className="flex items-start gap-2 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3.5 py-3">
                <AlertTriangle className="h-3.5 w-3.5 text-rose-400 mt-0.5 shrink-0" />
                <pre className="text-[11px] text-rose-300 whitespace-pre-wrap font-sans leading-relaxed">{statusError}</pre>
              </div>
            )}

            <div className="flex items-center justify-end gap-3 px-4 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <span className="w-[190px] text-center">Website</span>
              <span className="w-[150px] text-center">Bot</span>
            </div>
            <div className="space-y-2 max-h-[560px] overflow-y-auto custom-scrollbar pr-1">
              {allProducts.map((product) => {
                const effectiveStatus: ProductStatus = statusOverrides[product.name] ?? product.status;
                const isSaving = savingStatusFor === product.name;

                return (
                  <div
                    key={product.id}
                    className="flex items-center justify-between gap-3 bg-slate-950/50 border border-slate-800 rounded-xl px-4 py-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{product.name}</p>
                      <p className="text-[11px] text-slate-500 uppercase tracking-wide">{categoryLabel(product.category)}</p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin text-slate-400" />}
                      <div className="flex bg-slate-900 border border-slate-800 rounded-lg p-0.5">
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleSetProductStatus(product.name, "ONLINE")}
                          className={`text-[11px] font-semibold px-3 py-1.5 rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed ${
                            effectiveStatus === "ONLINE"
                              ? "bg-emerald-600 text-white"
                              : "text-slate-500 hover:text-slate-300"
                          }`}
                        >
                          Online
                        </button>
                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => handleSetProductStatus(product.name, "MAINTENANCE")}
                          className={`text-[11px] font-semibold px-3 py-1.5 rounded-md transition-colors cursor-pointer disabled:cursor-not-allowed ${
                            effectiveStatus === "MAINTENANCE"
                              ? "bg-amber-600 text-white"
                              : "text-slate-500 hover:text-slate-300"
                          }`}
                        >
                          Maintenance
                        </button>
                      </div>
                      <div className="flex w-[150px] justify-center bg-slate-900 border border-slate-800 rounded-lg p-0.5">
                        <button type="button" onClick={() => setBotMaintFor(product.name, false)} className={`flex-1 text-[11px] font-semibold px-2 py-1.5 rounded-md cursor-pointer ${!botMaint.includes(product.name) ? "bg-emerald-600 text-white" : "text-slate-500 hover:text-slate-300"}`}>Online</button>
                        <button type="button" onClick={() => setBotMaintFor(product.name, true)} className={`flex-1 text-[11px] font-semibold px-2 py-1.5 rounded-md cursor-pointer ${botMaint.includes(product.name) ? "bg-amber-600 text-white" : "text-slate-500 hover:text-slate-300"}`}>Maint.</button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </SectionCard>
        )}

        {/* PRODUCTS (catalog manager — reads/writes products_catalog only) */}
        {activeTab === "products" && (<>
          <div className="mb-4 flex gap-1.5 overflow-x-auto">
            {([["manage", "Products"], ["where", "Where it is sold"], ["ids", "API product IDs"]] as const).map(([id, label]) => (
              <button key={id} onClick={() => setProdSub(id)} className={`shrink-0 rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer ${prodSub === id ? "border-violet-500 bg-violet-600 text-white" : "border-slate-800 bg-slate-900 text-slate-400"}`}>{label}</button>
            ))}
          </div>
          {prodSub === "manage" && <ProductManager isOwner={isOwnerAdmin} />}
          {prodSub === "where" && <ProductVisibility isOwner={isOwnerAdmin} />}
          {prodSub === "ids" && <ApiProductIds />}
        </>)}

        {/* VIP PRICES (per-reseller custom prices — reseller_price_overrides) */}
        {activeTab === "vip" && (<>
          <div className="mb-4 flex gap-1.5">
            {([["sellers", "Sellers & VIP prices"], ["private", "Private prices (one seller)"]] as const).map(([id, label]) => (
              <button key={id} onClick={() => setVipSub(id)} className={`rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer ${vipSub === id ? "border-violet-500 bg-violet-600 text-white" : "border-slate-800 bg-slate-900 text-slate-400"}`}>{label}</button>
            ))}
          </div>
          {vipSub === "sellers" ? <VipRoleManager resellers={resellerOptions} /> : <VipPriceManager resellers={resellerOptions} />}
        </>)}

        {/* PAYMENT GATEWAY (switch xyz / anuj, URLs and API keys) */}
        {activeTab === "gateway" && <GatewayManager />}

        {/* TELEGRAM NOTIFICATIONS (bots, channels, key visibility) */}
        {activeTab === "telegram" && (isOwnerAdmin ? <TelegramManager /> : <StoreTelegramManager />)}

        {activeTab === "shopbot" && <ShopBotManager />}

        {/* CO-ADMIN STORES (owner only) */}
        {isOwnerAdmin && activeTab === "coadmins" && <CoAdminManager />}
        {isOwnerAdmin && activeTab === "guildapi" && (<><GuildPartnersManager /><GuildCreditsTool /></>)}
        {isOwnerAdmin && activeTab === "sarif" && <SarifManager />}
        {isOwnerAdmin && activeTab === "vipportal" && <VipPortalAdmin />}

        {/* BRANDING (each store edits only its own) */}
        {activeTab === "branding" && <BrandingManager />}
        {activeTab === "domain" && <DomainManager />}
        {activeTab === "guide" && <SetupGuide />}
        {activeTab === "subscription" && !isOwnerAdmin && <SubscriptionManager />}
        {activeTab === "substores" && !isOwnerAdmin && ownWeb && <SubStoresManager />}
        {activeTab === "api" && <ApiSystemManager />}

        {/* PURCHASES */}
        {activeTab === "deposits" && <DepositsPanel />}

        {activeTab === "purchases" && (
          <SectionCard
            icon={History}
            title="Purchase Logs"
            action={
              <div className="flex bg-slate-950 border border-slate-800 rounded-lg p-0.5">
                <button
                  onClick={() => setPurchaseFilter("all")}
                  className={`text-[11px] font-semibold px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
                    purchaseFilter === "all" ? "bg-slate-800 text-white" : "text-slate-500"
                  }`}
                >
                  All ({purchases.length})
                </button>
                <button
                  onClick={() => setPurchaseFilter("today")}
                  className={`text-[11px] font-semibold px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
                    purchaseFilter === "today" ? "bg-emerald-600 text-white" : "text-slate-500"
                  }`}
                >
                  Today ({todayPurchases.length})
                </button>
              </div>
            }
          >
            <div className="max-h-[560px] overflow-y-auto custom-scrollbar space-y-2.5">
              {(purchaseFilter === "today" ? todayPurchases : sortedPurchases).length === 0 ? (
                <p className="text-xs text-slate-500 py-8 text-center">No purchases to show.</p>
              ) : (
                (purchaseFilter === "today" ? todayPurchases : sortedPurchases).map((purchase, index) => (
                  <div key={purchase.id || index} className="bg-slate-950/50 border border-slate-800 rounded-xl p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h4 className="font-semibold text-white text-xs truncate">{purchase.product_name}</h4>
                        <p className="text-slate-500 text-[11px] mt-0.5">
                          {purchase.duration}
                          {purchaseTime(purchase) > 0 && <> · {new Date(purchaseTime(purchase)).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</>}
                          {(purchase as any).price_paid ? <> · ₹{String((purchase as any).price_paid).replace(/[^0-9.]/g, "")}</> : null}
                        </p>
                      </div>
                      <span className="text-amber-400 bg-amber-500/10 border border-amber-500/20 text-[11px] font-semibold px-2.5 py-0.5 rounded-md truncate max-w-[130px]">
                        @{purchase.username}
                      </span>
                    </div>
                    <div className="bg-slate-900 border border-slate-800 rounded-lg px-3 py-2 font-mono text-slate-300 text-xs break-all select-all">
                      {purchase.key_code}
                    </div>
                  </div>
                ))
              )}
            </div>
          </SectionCard>
        )}

        {/* USERS */}
        {activeTab === "users" && (
          <SectionCard
            icon={Users}
            title="User Management"
            action={
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
              <button
                onClick={() => { setCreatedInfo(null); setCreateError(""); setCreateOpen(true); }}
                className="flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 px-4 text-xs font-bold text-white hover:opacity-90 cursor-pointer"
              >
                <UserPlus className="h-4 w-4" /> Create account
              </button>
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  placeholder="Search username, email, phone..."
                  value={userSearchQuery}
                  onChange={(e) => setUserSearchQuery(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2 pl-9 pr-8 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 transition-all"
                />
                {userSearchQuery && (
                  <button
                    onClick={() => setUserSearchQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 p-0.5 rounded-md"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
              </div>
            }
          >
            <p className="text-xs text-slate-500">
              Showing {filteredUsers.length} of {users.length} registered accounts
            </p>

            {/* PHONE: one easy card per customer (the wide table below is for bigger screens) */}
            <div className="space-y-3 md:hidden">
              {filteredUsers.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-500">No matching users found</p>
              ) : filteredUsers.map((u, index) => (
                <div key={u.id ? `m-${u.id}-${index}` : `m-${u.username}-${index}`} className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white">@{u.username}</p>
                      <p className="text-[11px] text-slate-500">
                        <span className="font-bold text-indigo-300">#{u.join_no ?? "-"}</span>
                        {u.created_at ? ` · joined ${new Date(u.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}` : ""}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-base font-bold tabular-nums text-emerald-400">₹{(u.wallet_balance || 0).toFixed(2)}</p>
                      <span className={`mt-1 inline-block rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${u.role === "admin" ? "bg-rose-500/10 text-rose-400 border-rose-500/30" : u.role === "reseller" ? "bg-purple-500/10 text-purple-400 border-purple-500/30" : "bg-blue-500/10 text-blue-400 border-blue-500/30"}`}>{u.role || "user"}</span>
                    </div>
                  </div>
                  {(u.mobile_number || u.phone || u.email) && (
                    <p className="mt-2 break-all text-[11px] text-slate-400">{[u.mobile_number || u.phone, u.email].filter(Boolean).join(" · ")}</p>
                  )}
                  {resetAsked.includes(u.username) && <p className="mt-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[11px] text-amber-300">This user asked for a password reset{resetVerified.includes(u.username) ? " (mobile number matched \u2713)" : ""}. Tap Reset code and send it to them.</p>}
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button onClick={() => setLedgerUser({ username: u.username, balance: u.wallet_balance || 0 })} className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-slate-800 px-3 text-xs font-semibold text-slate-200 active:bg-emerald-600"><History className="h-3.5 w-3.5" />Ledger</button>
                    <button onClick={() => handleOpenManageModal(u)} className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-slate-800 px-3 text-xs font-semibold text-slate-200 active:bg-indigo-600"><Settings className="h-3.5 w-3.5" />Manage</button>
                    {u.role !== "admin" && u.role !== "coadmin" && (
                      <button onClick={() => handleResetPassword(u)} className="flex min-h-10 items-center justify-center rounded-lg bg-slate-800 px-3 text-xs font-semibold text-slate-200 active:bg-amber-600">Reset password</button>
                    )}
                    {u.role !== "admin" && u.role !== "coadmin" && (
                      <button onClick={() => handleResetCode(u)} className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-slate-800 px-3 text-xs font-semibold text-amber-300 active:bg-amber-600"><KeyRound className="h-3.5 w-3.5" />Reset code</button>
                    )}
                    {u.role !== "admin" && u.role !== "coadmin" && (
                      <button onClick={() => handleDeleteUser(u)} aria-label={`Delete ${u.username}`} className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg bg-slate-800 px-3 text-xs font-semibold text-rose-300 active:bg-rose-600"><Trash2 className="h-3.5 w-3.5" />Delete</button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden overflow-x-auto custom-scrollbar md:block">
              <table className="w-full text-left text-xs text-slate-200">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400 font-semibold uppercase tracking-wider text-[10px]">
                    <th className="py-3 px-4">ID</th>
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-4">Contact</th>
                    <th className="py-3 px-4">Email</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4">Wallet Balance</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">No matching users found</td>
                    </tr>
                  ) : (
                    filteredUsers.map((u, index) => (
                      <tr key={u.id ? `${u.id}-${index}` : `${u.username}-${index}`} className="hover:bg-slate-800/30 transition-colors">
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="font-bold tabular-nums text-indigo-300">#{u.join_no ?? "—"}</span>
                          {u.created_at && <span className="block text-[10px] text-slate-500">{new Date(u.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}</span>}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-white">@{u.username}{resetAsked.includes(u.username) && <span className="ml-2 rounded bg-amber-500/15 border border-amber-500/30 px-1.5 py-0.5 text-[9px] font-bold uppercase text-amber-300">forgot password{resetVerified.includes(u.username) ? " \u2713 mobile" : ""}</span>}</td>
                        <td className="py-3.5 px-4 text-slate-400">{u.mobile_number || u.phone || "—"}</td>
                        <td className="py-3.5 px-4 text-slate-400">{u.email}</td>
                        <td className="py-3.5 px-4">
                          <span
                            className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider border ${
                              u.role === "admin"
                                ? "bg-rose-500/10 text-rose-400 border-rose-500/30"
                                : u.role === "reseller"
                                ? "bg-purple-500/10 text-purple-400 border-purple-500/30"
                                : "bg-blue-500/10 text-blue-400 border-blue-500/30"
                            }`}
                          >
                            {u.role || "user"}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-bold tabular-nums text-emerald-400">
                          ₹{(u.wallet_balance || 0).toFixed(2)}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              onClick={() => setLedgerUser({ username: u.username, balance: u.wallet_balance || 0 })}
                              className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-emerald-600 text-slate-200 hover:text-white px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer"
                            >
                              <History className="h-3.5 w-3.5" />
                              Ledger
                            </button>
                            <button
                              onClick={() => handleOpenManageModal(u)}
                              className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-indigo-600 text-slate-200 hover:text-white px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer"
                            >
                              <Settings className="h-3.5 w-3.5" />
                              Manage
                            </button>
                            {u.role !== "admin" && u.role !== "coadmin" && (
                              <button
                                onClick={() => handleResetPassword(u)}
                                className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-amber-600 text-slate-200 hover:text-white px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer"
                              >
                                Reset password
                              </button>
                            )}
                            {u.role !== "admin" && u.role !== "coadmin" && (
                              <button
                                onClick={() => handleResetCode(u)}
                                className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-amber-600 text-amber-300 hover:text-white px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer"
                              >
                                <KeyRound className="h-3.5 w-3.5" />
                                Reset code
                              </button>
                            )}
                            {u.role !== "admin" && u.role !== "coadmin" && (
                              <button
                                onClick={() => handleDeleteUser(u)}
                                className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-rose-600 text-slate-200 hover:text-white px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer"
                                aria-label={`Delete ${u.username}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Delete
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </SectionCard>
        )}
      </main>

      {/* USER LEDGER (every wallet top-up and purchase of one user) */}
      {ledgerUser && (
        <UserLedger
          username={ledgerUser.username}
          balance={ledgerUser.balance}
          onClose={() => setLedgerUser(null)}
        />
      )}

      {/* MANAGE USER MODAL */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-md p-3 sm:p-4" onClick={() => setCreateOpen(false)}>
          <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl max-w-md w-full max-h-[92vh] overflow-y-auto p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between pb-3 border-b border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-white">Create account</h3>
                <p className="text-xs text-slate-400 mt-0.5">New login for this store with an optional starting balance.</p>
              </div>
              <button onClick={() => setCreateOpen(false)} aria-label="Close" className="text-slate-500 hover:text-slate-300 p-1 rounded-lg hover:bg-slate-800 cursor-pointer"><X className="h-4 w-4" /></button>
            </div>

            {createdInfo ? (
              <div className="space-y-3">
                <p className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300">Account created{createdInfo.balance > 0 ? ` with ₹${createdInfo.balance.toFixed(2)} balance` : ""}. Send these login details to the customer:</p>
                <div className="rounded-xl bg-slate-950 border border-slate-800 p-3 text-xs text-slate-200 space-y-1 select-all">
                  <p>Username: <b>{createdInfo.username}</b></p>
                  <p>Password: <b>{createdInfo.password}</b></p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => { try { navigator.clipboard.writeText(`Username: ${createdInfo.username}\nPassword: ${createdInfo.password}`); } catch {} }} className="min-h-10 rounded-lg bg-slate-800 text-xs font-semibold text-slate-200 cursor-pointer">Copy details</button>
                  <button onClick={() => { setCreatedInfo(null); }} className="min-h-10 rounded-lg bg-violet-600 text-xs font-bold text-white cursor-pointer">Create another</button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {([
                  ["username", "Username", "text", "e.g. rahul_01"],
                  ["password", "Password (6+ characters)", "text", "Choose a password"],
                  ["balance", "Starting balance ₹ (optional)", "number", "0"],
                  ["email", "Email (optional)", "email", ""],
                  ["mobile", "Mobile number (optional)", "tel", ""],
                ] as const).map(([key, label, type, ph]) => (
                  <div key={key} className="space-y-1">
                    <label className="text-xs font-medium text-slate-400 block">{label}</label>
                    <input
                      type={type}
                      inputMode={type === "number" ? "decimal" : undefined}
                      min={type === "number" ? 0 : undefined}
                      autoCapitalize="none"
                      autoComplete="off"
                      placeholder={ph}
                      value={(createForm as any)[key]}
                      onChange={(e) => setCreateForm((f) => ({ ...f, [key]: e.target.value }))}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 px-3 text-xs text-slate-100 placeholder-slate-600 outline-none focus:border-violet-500"
                    />
                  </div>
                ))}
                <div className="space-y-1">
                  <label className="text-xs font-medium text-slate-400 block">Role</label>
                  <select value={createForm.role} onChange={(e) => setCreateForm((f) => ({ ...f, role: e.target.value }))} className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 px-3 text-xs text-slate-100 outline-none focus:border-violet-500 cursor-pointer">
                    <option value="user">User</option>
                    <option value="reseller">Reseller</option>
                    {isOwnerAdmin && <option value="admin">Admin</option>}
                  </select>
                </div>
                {createError && <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">{createError}</p>}
                <button onClick={handleCreateAccount} disabled={createBusy} className="w-full min-h-11 rounded-xl bg-gradient-to-r from-violet-600 to-fuchsia-600 text-xs font-bold text-white disabled:opacity-60 cursor-pointer">{createBusy ? "Creating..." : "Create account"}</button>
              </div>
            )}
          </div>
        </div>
      )}

      {isManageModalOpen && selectedUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-5">
            <div className="flex items-center justify-between pb-3.5 border-b border-slate-800">
              <div>
                <h3 className="text-sm font-bold text-white">Manage Account (@{selectedUser.username})</h3>
                <p className="text-xs text-slate-400 mt-0.5">{selectedUser.email}</p>
              </div>
              <button onClick={() => setIsManageModalOpen(false)} className="text-slate-500 hover:text-slate-300 p-1 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-400 block">User Access Role</label>
                <select
                  value={editRole}
                  onChange={(e) => setEditRole(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2.5 px-3 text-xs text-slate-100 outline-none focus:border-indigo-500 cursor-pointer"
                >
                  <option value="user">User</option>
                  <option value="reseller">Reseller</option>
                  {isOwnerAdmin && <option value="admin">Admin</option>}
                </select>
              </div>

              <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 flex items-center justify-between">
                <span className="text-xs text-slate-400 font-medium">Current Balance</span>
                <span className="text-sm font-bold text-emerald-400 tabular-nums">
                  ₹{(selectedUser.wallet_balance || 0).toFixed(2)}
                </span>
              </div>

              <div className="space-y-2.5">
                <label className="text-xs font-medium text-slate-400 block">Wallet Adjustment</label>
                <div className="grid grid-cols-3 gap-2">
                  <button type="button" onClick={() => setBalanceAction("none")} className={`py-2 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${balanceAction === "none" ? "bg-slate-800 text-white border-slate-700" : "bg-slate-950/60 text-slate-400 border-slate-800 hover:bg-slate-800/40"}`}>
                    No Action
                  </button>
                  <button type="button" onClick={() => setBalanceAction("add")} className={`flex items-center justify-center gap-1 py-2 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${balanceAction === "add" ? "bg-emerald-600/20 text-emerald-400 border-emerald-500/40" : "bg-slate-950/60 text-slate-400 border-slate-800 hover:bg-slate-800/40"}`}>
                    <Plus className="h-3.5 w-3.5" /> Add
                  </button>
                  <button type="button" onClick={() => setBalanceAction("remove")} className={`flex items-center justify-center gap-1 py-2 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${balanceAction === "remove" ? "bg-rose-600/20 text-rose-400 border-rose-500/40" : "bg-slate-950/60 text-slate-400 border-slate-800 hover:bg-slate-800/40"}`}>
                    <Minus className="h-3.5 w-3.5" /> Deduct
                  </button>
                </div>

                {balanceAction !== "none" && (
                  <div className="pt-1">
                    <input
                      type="number"
                      placeholder="Enter amount (e.g. 500)"
                      value={amountInput}
                      onChange={(e) => setAmountInput(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded-xl py-2 px-3 text-xs text-slate-100 outline-none focus:border-indigo-500"
                    />
                  </div>
                )}
              </div>
            </div>

            <div className="flex gap-2.5 pt-2">
              <button disabled={isSavingUser} onClick={() => setIsManageModalOpen(false)} className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs py-2.5 rounded-xl transition-colors cursor-pointer">
                Cancel
              </button>
              <button disabled={isSavingUser} onClick={handleSaveUserChanges} className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs py-2.5 rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer">
                {isSavingUser && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      <style
        dangerouslySetInnerHTML={{
          __html: `
        .custom-scrollbar::-webkit-scrollbar { width: 5px; height: 5px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #1E293B; border-radius: 6px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #334155; }
      `,
        }}
      />
    </div>
  );
}