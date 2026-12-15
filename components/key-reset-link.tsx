"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { KeyRound } from "lucide-react";

/** Small "Key reset" shortcut on the home page. Shows only when at least one product is enabled. */
export function KeyResetLink() {
  const [on, setOn] = useState(false);
  useEffect(() => { fetch("/api/key-reset").then((r) => r.json()).then((j) => setOn((j.items ?? []).length > 0)).catch(() => {}); }, []);
  if (!on) return null;
  return (
    <div className="mx-auto mb-6 flex max-w-6xl justify-center px-4">
      <Link href="/key-reset" className="inline-flex items-center gap-2 rounded-full border border-violet-500/40 bg-violet-500/10 px-4 py-2 text-sm font-semibold text-violet-200 hover:bg-violet-500/20"><KeyRound className="h-4 w-4" />Key reset</Link>
    </div>
  );
}
