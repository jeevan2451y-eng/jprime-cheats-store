"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  Smartphone,
  Monitor,
  Apple,
  Package,
  Code2,
  User,
  ShoppingBag,
  ClipboardCheck,
  X,
} from "lucide-react";

import { categoriesFor, categoryLabel, categoryBlurb, RESELLER_API_CATEGORY } from "@/lib/categories";
import { ResellerApiPanel } from "@/components/reseller-api-panel";
import { ResellerJoinPopup } from "@/components/reseller-join-popup";
import { Navbar } from "@/components/navbar";
import { RecentActivity } from "@/components/recent-activity";
import { Hero } from "@/components/hero";
import { KeyResetLink } from "@/components/key-reset-link";
import { SeasonScene } from "@/components/season-scene";
import { useBrand } from "@/components/brand-provider";
import { GuildGloryCard } from "@/components/guild-glory-card";
import { GloryLaunchCard } from "@/components/glory-launch-card";
import { ProductCard } from "@/components/product-card";
import { FloatingSupport } from "@/components/floating-support";
import { Footer } from "@/components/footer";
import { useCatalogProducts } from "@/lib/useCatalogProducts";
import { cleanDesign } from "@/lib/store-designs";
import { DesignedStore } from "@/components/designs/designed-store";

const GRID_COLS: Record<number, string> = {
  2: "grid-cols-1 sm:grid-cols-2",
  3: "grid-cols-1 md:grid-cols-2 lg:grid-cols-3",
  4: "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4",
};

export default function Home() {
  const router = useRouter();
  const brand = useBrand();
  const design = cleanDesign(brand.options.design);

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [userData, setUserData] = useState<any>(null);
  const [activeCategory, setActiveCategory] = useState("mobile");
  const [showSuccess, setShowSuccess] = useState(false);
  const [deliveredKey, setDeliveredKey] = useState("");
  const [showProfile, setShowProfile] = useState(false);
  const [purchaseHistory, setPurchaseHistory] = useState<any[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const {
    products: catalogProducts,
    loading: catalogLoading,
  } = useCatalogProducts();

  const isReseller = String(userData?.role ?? "").trim().toLowerCase() === "reseller";
  // resellers get an extra "API" tab (key, endpoints, product ids); everyone else never sees it
  const categoryIds = [...categoriesFor(catalogProducts.map((p) => p.category)).filter((c) => c !== RESELLER_API_CATEGORY), ...(isReseller ? [RESELLER_API_CATEGORY] : [])];
  // Online products first, maintenance products at the bottom (otherwise the shop order is kept).
  const productsIn = (id: string) => {
    const list = catalogProducts.filter((product) => product.category === id);
    return [...list.filter((p) => p.status !== "MAINTENANCE"), ...list.filter((p) => p.status === "MAINTENANCE")];
  };
  const activeProducts = productsIn(activeCategory);
  useEffect(() => { if (activeCategory === RESELLER_API_CATEGORY && userData && !isReseller) setActiveCategory("mobile"); }, [activeCategory, userData, isReseller]);

  const productsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;

    async function verifySession() {
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        const json = await res.json();

        if (cancelled) return;

        if (!json?.success || !json?.user) {
          try {
            localStorage.removeItem("user");
          } catch {}
          router.replace("/login");
          return;
        }

        try {
          localStorage.setItem("user", JSON.stringify(json.user));
        } catch {}

        setUserData(json.user);
      } catch {
        if (!cancelled) router.replace("/login");
        return;
      }

      const copiedKey = localStorage.getItem("latest_key");

      if (copiedKey) {
        setDeliveredKey(copiedKey);
        setShowSuccess(true);

        try {
          navigator.clipboard.writeText(copiedKey);
        } catch {}

        localStorage.removeItem("latest_key");
      }

      if (!cancelled) setCheckingAuth(false);
    }

    verifySession();

    return () => {
      cancelled = true;
    };
  }, [router]);

  const scrollToProducts = () => {
    productsRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  };

  const handleCategoryChange = (category: string) => {
    setActiveCategory(category);

    productsRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  };

  if (checkingAuth) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#07040f]">
        <div className="relative w-10 h-10 mb-4">
          <div className="absolute inset-0 border-2 border-zinc-800 rounded-full" />
          <div className="jprime-spin absolute inset-0 border-2 border-transparent border-t-fuchsia-500 border-r-violet-500 rounded-full" />
        </div>

        <p className="text-zinc-500 text-xs font-medium">
          Verifying session…
        </p>

        <style
          dangerouslySetInnerHTML={{
            __html: `
              @keyframes jprimeSpin {
                from { transform: rotate(0deg); }
                to { transform: rotate(360deg); }
              }

              .jprime-spin {
                animation: jprimeSpin 0.9s linear infinite;
              }
            `,
          }}
        />
      </div>
    );
  }

  return (
    <main className="min-h-screen bg-[#07040f] text-zinc-100 font-sans antialiased selection:bg-fuchsia-500 selection:text-white relative z-0">
      {/* Ambient background glow (classic design only) */}
      {design === "classic" && (
      <div
        className="absolute inset-0 pointer-events-none -z-10 overflow-hidden"
        aria-hidden="true"
      >
        <div className="jprime-glow absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[360px] bg-violet-600/[0.10] rounded-full blur-[130px]" />
        <div className="jprime-glow-slow absolute top-[45%] right-[-8%] w-[420px] h-[420px] bg-fuchsia-500/[0.07] rounded-full blur-[110px]" />
        <div className="jprime-glow-slow absolute top-[75%] left-[-10%] w-[380px] h-[380px] bg-violet-500/[0.06] rounded-full blur-[110px]" />
      </div>
      )}

      <ResellerJoinPopup role={userData?.role} />

      {/* Payment success modal */}
      {showSuccess && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-md p-4 jprime-fade-in">
          <div className="jprime-scale-in bg-[#0b0714] border border-violet-500/20 rounded-2xl p-8 max-w-md w-full shadow-2xl">
            <div className="text-center mb-6">
              <div className="relative w-12 h-12 mx-auto mb-4">
                <span className="jprime-ping absolute inset-0 rounded-full bg-fuchsia-500/20" />
                <div className="relative w-12 h-12 bg-fuchsia-500/10 text-fuchsia-400 rounded-full flex items-center justify-center border border-fuchsia-500/25">
                  <ClipboardCheck className="h-5 w-5" />
                </div>
              </div>

              <h2 className="text-xl font-semibold text-white">
                Payment complete
              </h2>

              <p className="text-zinc-400 text-sm mt-2">
                Your key has been copied to your clipboard.
              </p>
            </div>

            <div className="bg-black/40 border border-zinc-800 p-4 rounded-xl break-all font-mono text-xs text-center text-fuchsia-300 mb-6 select-all">
              {deliveredKey}
            </div>

            <button
              onClick={() => setShowSuccess(false)}
              className="w-full bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:brightness-110 text-white py-3.5 rounded-xl font-semibold text-sm shadow-[0_8px_30px_-8px_rgba(192,38,211,0.7)] transition-all active:scale-[0.98]"
            >
              Continue
            </button>
          </div>
        </div>
      )}

      {design !== "classic" && design !== "frostfall" && <div className="relative z-30 pt-3"><KeyResetLink /></div>}
      {design !== "classic" ? (
        <DesignedStore
          design={design}
          categoryIds={categoryIds}
          active={activeCategory}
          onCategory={setActiveCategory}
          products={activeProducts}
          loading={catalogLoading}
          productsRef={productsRef}
          onScroll={scrollToProducts}
          onProfile={() => router.push("/profile")}
          username={userData?.username ?? ""}
          columns={brand.layout.columns}
          renderProduct={(product, index) => (product.kind === "glory" ? <GloryLaunchCard product={product} /> : product.kind === "guild" ? <GuildGloryCard product={product} /> : <ProductCard product={product} index={index} />)}
        />
      ) : (
        <>
      {/* Page content */}
      <div className="relative z-10 flex flex-col justify-between min-h-screen">
        <div>
          {/* Header Navigation */}
          <Navbar
            categoryIds={categoryIds}
            activeCategory={activeCategory}
            onCategoryChange={handleCategoryChange}
          />

          {/* RECENT ACTIVITY STRIP AT TOP BELOW NAVBAR */}
          <RecentActivity />

          {/* Hero Banner Section */}
          <Hero onScrollToProducts={scrollToProducts} />
          <SeasonScene onShop={scrollToProducts} />

          {/* Product catalog */}
          <section
            ref={productsRef}
            className="scroll-mt-20 px-4 sm:px-6 lg:px-8 py-16 sm:py-20"
          >
            <div className="mx-auto max-w-7xl">
              <KeyResetLink />
              {/* Category switcher */}
              <div className="flex flex-wrap justify-center gap-2.5 sm:gap-3 mb-12 sm:mb-14">
                {categoryIds.map((id) => ({
                  id,
                  label: categoryLabel(id),
                  icon: id === "mobile" ? Smartphone : id === "pc" ? Monitor : id === "ios" ? Apple : id === RESELLER_API_CATEGORY ? Code2 : Package,
                })).map((cat) => {
                  const IconComponent = cat.icon;
                  const isSelected = activeCategory === cat.id;

                  return (
                    <button
                      key={cat.id}
                      onClick={() => setActiveCategory(cat.id)}
                      className={`flex items-center gap-2 px-5 sm:px-6 py-2.5 sm:py-3 rounded-xl text-sm font-medium transition-all duration-300 active:scale-[0.97] ${
                        isSelected
                          ? "bg-gradient-to-r from-violet-500/15 to-fuchsia-500/15 text-white border border-fuchsia-500/40 shadow-[0_0_20px_-4px_rgba(217,70,239,0.45)]"
                          : "bg-white/[0.03] text-zinc-500 border border-white/10 hover:text-zinc-300 hover:bg-white/[0.06] hover:border-white/20"
                      }`}
                    >
                      <IconComponent
                        className={`h-4 w-4 transition-colors duration-300 ${
                          isSelected ? "text-fuchsia-400" : ""
                        }`}
                      />
                      <span>{cat.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Section heading */}
              <div
                key={activeCategory}
                className="text-center mb-10 sm:mb-12 jprime-fade-up"
              >
                <h2 className="text-3xl sm:text-4xl font-bold tracking-tight bg-gradient-to-r from-violet-400 via-fuchsia-400 to-orange-300 bg-clip-text text-transparent">
                  {categoryLabel(activeCategory)}
                </h2>

                <p className="text-zinc-400 text-sm mt-3 max-w-2xl mx-auto">
                  {categoryBlurb(activeCategory)}
                </p>
              </div>

              {activeCategory === RESELLER_API_CATEGORY && <ResellerApiPanel />}

              {/* Catalog loading indicator */}
              {activeCategory !== RESELLER_API_CATEGORY && catalogLoading && (
                <div className="py-16 flex justify-center">
                  <div className="relative w-8 h-8">
                    <div className="absolute inset-0 border-2 border-zinc-800 rounded-full" />
                    <div className="jprime-spin absolute inset-0 border-2 border-transparent border-t-fuchsia-500 border-r-violet-500 rounded-full" />
                  </div>
                </div>
              )}

              {/* Products of the chosen category */}
              {activeCategory !== RESELLER_API_CATEGORY && !catalogLoading && (
                activeProducts.length > 0 ? (
                  <div className={`grid ${GRID_COLS[brand.layout.columns] ?? GRID_COLS[3]} gap-6 sm:gap-8`}>
                    {activeProducts.map((product, index) => (
                      <div
                        key={product.id}
                        className="jprime-fade-up"
                        style={{ animationDelay: `${Math.min(index, 8) * 0.06}s` }}
                      >
                        {product.kind === "glory" ? <GloryLaunchCard product={product} /> : product.kind === "guild" ? <GuildGloryCard product={product} /> : <ProductCard product={product} index={index} />}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="mx-auto max-w-xl rounded-2xl border border-white/10 bg-white/[0.03] px-6 py-12 text-center">
                    <Package className="mx-auto mb-3 h-8 w-8 text-fuchsia-400" />
                    <h3 className="text-lg font-semibold text-white">No {categoryLabel(activeCategory)} products available yet</h3>
                  </div>
                )
              )}
            </div>
          </section>
        </div>

        <div>
          <Footer />
          <FloatingSupport />
        </div>
      </div>

      {/* Profile trigger */}
      <button
        onClick={() => router.push("/profile")}
        className="fixed top-20 right-4 sm:top-24 sm:right-6 z-[40] p-3.5 sm:p-4 rounded-full bg-gradient-to-br from-violet-600 to-fuchsia-600 hover:brightness-110 text-white transition-transform hover:scale-105 active:scale-95 shadow-[0_0_25px_rgba(192,38,211,0.45)] flex items-center justify-center"
        title="View Profile"
      >
        <span className="jprime-ping absolute inset-0 rounded-full bg-fuchsia-500/30" />
        <User className="h-4.5 w-4.5 sm:h-5 sm:w-5 relative" />
      </button>
        </>
      )}

      {/* Profile dialog */}
      {showProfile && (
        <div className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 jprime-fade-in">
          <div className="jprime-scale-in bg-[#0b0714] border border-violet-500/20 rounded-2xl p-6 sm:p-8 w-full max-w-lg shadow-2xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between mb-6 pb-4 border-b border-white/5">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500/20 to-fuchsia-500/20 border border-fuchsia-500/25 flex items-center justify-center text-fuchsia-300">
                  <User className="h-4 w-4" />
                </div>
                <h2 className="text-lg font-semibold text-white">Profile</h2>
              </div>

              <button
                onClick={() => setShowProfile(false)}
                className="p-2 text-zinc-500 hover:text-zinc-300 rounded-lg hover:bg-white/5 transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 mb-6">
              <div
                className="jprime-fade-up bg-white/[0.03] border border-white/10 p-4 rounded-xl"
                style={{ animationDelay: "0.05s" }}
              >
                <p className="text-xs text-zinc-500">Username</p>
                <p className="text-sm font-semibold text-white mt-1 truncate">
                  {userData?.username}
                </p>
              </div>

              <div
                className="jprime-fade-up bg-white/[0.03] border border-white/10 p-4 rounded-xl"
                style={{ animationDelay: "0.1s" }}
              >
                <p className="text-xs text-zinc-500">Account type</p>
                <p className="text-sm font-semibold text-fuchsia-300 mt-1 truncate">
                  {userData?.role || "User"}
                </p>
              </div>

              <div
                className="jprime-fade-up bg-white/[0.03] border border-white/10 p-4 rounded-xl col-span-2"
                style={{ animationDelay: "0.15s" }}
              >
                <p className="text-xs text-zinc-500">Email</p>
                <p className="text-sm font-medium text-zinc-300 mt-1 truncate">
                  {userData?.email || "No email on file"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 mb-4">
              <ShoppingBag className="h-4 w-4 text-fuchsia-400" />
              <h3 className="text-sm font-medium text-zinc-300">
                Purchase history ({purchaseHistory.length})
              </h3>
            </div>

            <div className="flex-1 overflow-y-auto pr-1 space-y-2.5 custom-scrollbar mb-6">
              {loadingHistory ? (
                <div className="py-12 flex flex-col items-center justify-center text-zinc-600 gap-3">
                  <div className="relative w-5 h-5">
                    <div className="absolute inset-0 border-2 border-zinc-800 rounded-full" />
                    <div className="jprime-spin absolute inset-0 border-2 border-transparent border-t-fuchsia-500 rounded-full" />
                  </div>
                  <p className="text-xs">Loading history…</p>
                </div>
              ) : purchaseHistory.length === 0 ? (
                <div className="text-center py-12 text-zinc-500 text-sm border border-dashed border-white/10 rounded-xl bg-white/[0.02]">
                  No purchases yet.
                </div>
              ) : (
                purchaseHistory.map((item, index) => (
                  <div
                    key={index}
                    className="jprime-fade-up bg-white/[0.03] border border-white/10 p-4 rounded-xl hover:border-fuchsia-500/30 hover:-translate-y-0.5 transition-all duration-200"
                    style={{
                      animationDelay: `${Math.min(index, 8) * 0.05}s`,
                    }}
                  >
                    <h4 className="text-sm font-semibold text-white">
                      {item.product_name}
                    </h4>

                    <p className="text-xs text-zinc-500 mt-0.5">
                      {item.duration} &bull;{" "}
                      {new Date(item.created_at).toLocaleDateString()}
                    </p>

                    <div className="flex items-center gap-2.5 mt-3 bg-black/30 p-2.5 rounded-lg border border-white/5">
                      <p className="font-mono text-xs text-fuchsia-300 break-all flex-1 select-all">
                        {item.key_code}
                      </p>

                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(item.key_code);
                          alert("Key copied to clipboard");
                        }}
                        className="bg-white/10 hover:bg-gradient-to-r hover:from-violet-600 hover:to-fuchsia-600 hover:text-white text-zinc-300 px-3.5 py-1.5 rounded-md font-medium text-xs transition-all active:scale-[0.95] shrink-0"
                      >
                        Copy
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            <button
              onClick={() => setShowProfile(false)}
              className="w-full bg-white/5 hover:bg-white/10 text-zinc-300 py-3.5 rounded-xl font-medium text-sm transition-colors border border-white/10"
            >
              Close
            </button>
          </div>
        </div>
      )}

      <style
        dangerouslySetInnerHTML={{
          __html: `
            @keyframes jprimeSpin {
              from { transform: rotate(0deg); }
              to { transform: rotate(360deg); }
            }

            @keyframes jprimeFadeIn {
              from { opacity: 0; }
              to { opacity: 1; }
            }

            @keyframes jprimeScaleIn {
              from {
                opacity: 0;
                transform: scale(0.96) translateY(6px);
              }
              to {
                opacity: 1;
                transform: scale(1) translateY(0);
              }
            }

            @keyframes jprimeFadeUp {
              from {
                opacity: 0;
                transform: translateY(10px);
              }
              to {
                opacity: 1;
                transform: translateY(0);
              }
            }

            @keyframes jprimeGlow {
              0%, 100% {
                opacity: 0.4;
                transform: translate(-50%, 0) scale(1);
              }
              50% {
                opacity: 0.75;
                transform: translate(-50%, 0) scale(1.05);
              }
            }

            @keyframes jprimeGlowSlow {
              0%, 100% { opacity: 0.3; }
              50% { opacity: 0.6; }
            }

            @keyframes jprimePing {
              0% {
                transform: scale(1);
                opacity: 0.6;
              }
              75%, 100% {
                transform: scale(1.6);
                opacity: 0;
              }
            }

            .jprime-spin { animation: jprimeSpin 0.9s linear infinite; }
            .jprime-fade-in { animation: jprimeFadeIn 0.2s ease-out both; }
            .jprime-scale-in { animation: jprimeScaleIn 0.35s cubic-bezier(0.16, 1, 0.3, 1) both; }
            .jprime-fade-up { animation: jprimeFadeUp 0.4s cubic-bezier(0.16, 1, 0.3, 1) both; }
            .jprime-glow { animation: jprimeGlow 6s ease-in-out infinite; }
            .jprime-glow-slow { animation: jprimeGlowSlow 8s ease-in-out infinite; }
            .jprime-ping { animation: jprimePing 2.2s cubic-bezier(0, 0, 0.2, 1) infinite; }

            .custom-scrollbar::-webkit-scrollbar { width: 4px; }
            .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
            .custom-scrollbar::-webkit-scrollbar-thumb {
              background: rgba(192, 38, 211, 0.3);
              border-radius: 99px;
            }
            .custom-scrollbar::-webkit-scrollbar-thumb:hover {
              background: rgba(192, 38, 211, 0.5);
            }

            @media (prefers-reduced-motion: reduce) {
              .jprime-spin,
              .jprime-fade-in,
              .jprime-scale-in,
              .jprime-fade-up,
              .jprime-glow,
              .jprime-glow-slow,
              .jprime-ping {
                animation: none !important;
              }
            }
          `,
        }}
      />
    </main>
  );
}