"use client";

import { useEffect, useState } from "react";

/** Main website only: a signed-in VIP seller is asked to continue on the private website. */
export function VipRedirectNotice() {
  const [url, setUrl] = useState("");
  useEffect(() => {
    fetch("/api/auth/me", { cache: "no-store" }).then((r) => r.json()).then((j) => { const u = j?.user?.portalUrl; if (typeof u === "string" && u.startsWith("https://")) setUrl(u); }).catch(() => {});
  }, []);
  if (!url) return null;
  async function out() { try { await fetch("/api/auth/logout", { method: "POST" }); } catch {} window.location.href = "/"; }
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 100000, background: "rgba(5,3,12,.96)", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, fontFamily: "system-ui,sans-serif", color: "#e5e5f0" }}>
      <div style={{ maxWidth: 440, textAlign: "center" }}>
        <div style={{ fontSize: 13, letterSpacing: 3, color: "#a78bfa", fontWeight: 700, marginBottom: 10 }}>VIP SELLER ACCESS</div>
        <h1 style={{ fontSize: 26, fontWeight: 800, marginBottom: 10 }}>Please use your private website</h1>
        <p style={{ opacity: 0.75, fontSize: 15, lineHeight: 1.55, marginBottom: 20 }}>Your VIP seller account now works on our private seller website. Your balance, prices and keys are the same. Just sign in there with the same username and password.</p>
        <a href={url} style={{ display: "inline-block", background: "#7c3aed", color: "#fff", padding: "13px 24px", borderRadius: 12, fontWeight: 700, textDecoration: "none" }}>Open {url.replace("https://", "")}</a>
        <div><button onClick={out} style={{ marginTop: 16, background: "none", border: 0, color: "#a1a1b5", fontSize: 13, textDecoration: "underline", cursor: "pointer" }}>Sign out</button></div>
      </div>
    </div>
  );
}
