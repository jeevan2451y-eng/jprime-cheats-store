/**
 * Browser-side saver: several components ask /api/auth/me and /api/get-wallet at the same time and again
 * on every page. This shares one answer for a few seconds, so the server runs the function once.
 * Any POST/PUT/DELETE to /api (login, logout, purchase, deposit...) clears it at once, so balances and roles stay correct.
 */
const TTL: Record<string, number> = { "/api/auth/me": 30_000, "/api/get-wallet": 15_000 };
const store = new Map<string, { at: number; p: Promise<Response> }>();
let installed = false;

export function installFetchCache() {
  if (installed || typeof window === "undefined" || typeof window.fetch !== "function") return;
  installed = true;
  const orig = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    try {
      const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : (input as Request).url, window.location.origin);
      const method = String(init?.method ?? (typeof input === "object" && "method" in input ? (input as Request).method : "GET")).toUpperCase();
      if (url.origin === window.location.origin && url.pathname.startsWith("/api/") && method !== "GET" && method !== "HEAD") store.clear();
      const ttl = TTL[url.pathname];
      if (ttl && method === "GET" && !url.search) {
        const hit = store.get(url.pathname);
        if (hit && Date.now() - hit.at < ttl) return hit.p.then((r) => r.clone());
        const p = orig(input, init).then((r) => { if (!r.ok) store.delete(url.pathname); return r; }, (e) => { store.delete(url.pathname); throw e; });
        store.set(url.pathname, { at: Date.now(), p });
        return p.then((r) => r.clone());
      }
    } catch { /* fall through to the normal request */ }
    return orig(input, init);
  };
}
