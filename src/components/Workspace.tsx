"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PRESETS, type ProcessResult } from "@/lib/types";
import { queueParams } from "@/lib/cache";
import { Icons, Mark, StatusDot } from "@/components/ui";
import Inference from "@/components/Inference";
import { Gallery, History, Pipelines, Settings } from "@/components/Panels";

type PageId = "inference" | "images" | "pipelines" | "history" | "settings";

const NAV: {
  id: PageId;
  label: string;
  Icon: (p: { className?: string }) => React.ReactElement;
}[] = [
  { id: "inference", label: "Inference", Icon: Icons.wand },
  { id: "images", label: "Images", Icon: Icons.images },
  { id: "pipelines", label: "Pipelines", Icon: Icons.layers },
  { id: "history", label: "History", Icon: Icons.clock },
  { id: "settings", label: "Settings", Icon: Icons.sliders },
];

function Workspace() {
  const router = useRouter();
  const sp = useSearchParams();
  const raw = sp.get("page");
  const page: PageId = NAV.some((n) => n.id === raw)
    ? (raw as PageId)
    : "inference";
  const [status, setStatus] = useState<{
    state: "idle" | "busy" | "error";
    label: string;
  }>({ state: "idle", label: "idle" });
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const h = (e: Event) => setStatus((e as CustomEvent).detail);
    window.addEventListener("fc:status", h);
    return () => window.removeEventListener("fc:status", h);
  }, []);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenu(false);
      }
    };
    window.addEventListener("mousedown", close);
    return () => window.removeEventListener("mousedown", close);
  }, [menu]);

  const go = (id: PageId) => {
    setMenu(false);
    router.replace(`/app?page=${id}`, { scroll: false });
  };

  const openInConsole = (url: string, name: string, result?: ProcessResult) => {
    go("inference");
    window.setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent("fc:open", { detail: { url, name, result } }),
      );
    }, 70);
  };

  const applyPreset = (id: string) => {
    const p = PRESETS.find((x) => x.id === id);
    if (!p) return;
    queueParams(p.params);
    go("inference");
  };

  const runNow = () => {
    setMenu(false);
    if (page !== "inference") {
      go("inference");
      window.setTimeout(
        () => window.dispatchEvent(new CustomEvent("fc:run")),
        90,
      );
    } else {
      window.dispatchEvent(new CustomEvent("fc:run"));
    }
  };

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-black">
      {/* ========================================================= top bar */}
      <header className="flex h-[54px] shrink-0 items-center gap-3 border-b border-ink-700 bg-black px-4">
        <button
          type="button"
          onClick={() => go("inference")}
          aria-label="Two Tensors home"
          className="flex items-center gap-2"
        >
          <Mark className="h-6 w-6" />
          <span className="hidden text-[13.5px] font-semibold tracking-tight text-white sm:inline">
            Two Tensors
          </span>
        </button>

        <nav className="ml-2 hidden items-center gap-0.5 lg:flex">
          {NAV.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => go(n.id)}
              aria-current={page === n.id ? "page" : undefined}
              className={`rounded-[7px] px-2.5 py-1.5 text-[12px] transition-colors ${
                page === n.id
                  ? "bg-ink-800 text-white"
                  : "text-mute-dim hover:text-white"
              }`}
            >
              {n.label}
            </button>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <span className="hidden items-center gap-2 md:flex">
            <StatusDot state={status.state} />
            <span className="font-mono text-[11px] text-mute-dim">
              gpu · {status.label}
            </span>
          </span>

          <span className="rounded-full border border-ink-700 bg-ink-800 px-3 py-1.5 font-mono text-[12px] text-white">
            <span className="text-amber-light">∞</span> credits
          </span>

          <span className="hidden rounded-full border border-amber/50 bg-amber/10 px-3 py-1.5 font-mono text-[11.5px] text-amber-light sm:inline">
            Unlimited
          </span>

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenu((m) => !m)}
              className="flex items-center gap-2 rounded-full border border-ink-700 bg-ink-800 px-4 py-1.5 text-[12.5px] text-white transition-colors hover:border-amber"
            >
              Generate
              <span className={`transition-transform ${menu ? "rotate-180" : ""}`}>
                <Icons.chevron className="h-3.5 w-3.5" />
              </span>
            </button>
            {menu && (
              <div className="absolute right-0 z-50 mt-2 w-52 overflow-hidden rounded-[12px] border border-ink-700 bg-ink-800 py-1.5 shadow-[0_18px_50px_rgba(0,0,0,0.65)]">
                <button
                  type="button"
                  onClick={runNow}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-[12.5px] text-amber-light transition-colors hover:bg-ink-750"
                >
                  <Icons.play className="h-3 w-3" />
                  Run clean now
                </button>
                <div className="my-1 h-px bg-ink-700" />
                {NAV.map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => go(n.id)}
                    className={`flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-[12.5px] transition-colors hover:bg-ink-750 ${
                      page === n.id ? "text-white" : "text-mute"
                    }`}
                  >
                    <n.Icon className="h-3.5 w-3.5" />
                    {n.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            aria-label="Account"
            onClick={() => go("settings")}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-ink-700 bg-ink-800 text-[11px] font-semibold text-white transition-colors hover:border-amber"
          >
            TT
          </button>
        </div>
      </header>

      {/* ============================================================ page */}
      <main className="min-h-0 flex-1">
        {page === "inference" && <Inference />}
        {page === "images" && <Gallery onOpen={openInConsole} />}
        {page === "pipelines" && <Pipelines onApply={applyPreset} />}
        {page === "history" && <History onOpen={openInConsole} />}
        {page === "settings" && <Settings />}
      </main>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense
      fallback={
        <div className="grid h-[100dvh] place-items-center bg-black">
          <span className="engraved">loading workspace…</span>
        </div>
      }
    >
      <Workspace />
    </Suspense>
  );
}
