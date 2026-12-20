"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { PRESETS, type ProcessResult, type RunRow } from "@/lib/types";
import { outputCache } from "@/lib/cache";
import { Engraved, Icons } from "./ui";

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

function useRuns() {
  const [rows, setRows] = useState<RunRow[] | null>(null);
  const load = () => {
    fetch("/api/runs")
      .then((r) => r.json())
      .then((j) => setRows(j.runs ?? []))
      .catch(() => setRows([]));
  };
  useEffect(load, []);
  return { rows, reload: load };
}

function Shell({
  index,
  title,
  sub,
  children,
}: {
  index: string;
  title: string;
  sub: string;
  children: React.ReactNode;
}) {
  return (
    <div className="h-full overflow-y-auto scroll-thin">
      <header className="border-b border-ink-750 bg-ink-850 px-5 py-4">
        <Engraved>{index}</Engraved>
        <h1 className="mt-1 text-[26px] leading-none font-bold tracking-tight text-[#e7e9ec]">
          {title}
        </h1>
        <p className="mt-1.5 max-w-2xl font-mono text-[11.5px] text-mute">{sub}</p>
      </header>
      <div className="px-5 py-5">{children}</div>
    </div>
  );
}

/* ---------------------------------------------------------------- gallery */

export function Gallery({
  onOpen,
}: {
  onOpen: (url: string, name: string, result?: ProcessResult) => void;
}) {
  const { rows, reload } = useRuns();
  useEffect(() => {
    const h = () => reload();
    window.addEventListener("fc:run-done", h);
    return () => window.removeEventListener("fc:run-done", h);
  }, [reload]);

  return (
    <Shell
      index="library · images"
      title="Cleaned images"
      sub="Every export from this workspace, kept locally. Open any of them back into the console to compare or re-run at a different strength."
    >
      {rows === null ? (
        <p className="engraved">loading…</p>
      ) : rows.length === 0 ? (
        <div className="recess flex flex-col items-center gap-2 rounded-[4px] px-6 py-14 text-center">
          <Icons.images className="h-6 w-6 text-mute-dim" />
          <p className="text-[14px] font-semibold text-[#d7dade]">
            Nothing cleaned yet
          </p>
          <p className="max-w-sm font-mono text-[11px] text-mute">
            Load a specimen in the console and press RUN CLEAN. The output lands
            here automatically.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 md:grid-cols-3 2xl:grid-cols-4">
          {rows.map((r, i) => {
            const cached = outputCache.get(r.id);
            return (
              <motion.button
                key={r.id}
                type="button"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24, delay: Math.min(i, 8) * 0.03 }}
                onClick={() =>
                  cached
                    ? onOpen(cached.url, r.fileName, cached.result)
                    : r.thumb && onOpen(r.thumb, r.fileName)
                }
                className="milled group overflow-hidden rounded-[4px] text-left transition-colors hover:border-amber-dark"
              >
                <div className="relative aspect-[4/3] overflow-hidden bg-ink-950">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={r.thumb ?? ""}
                    alt={r.fileName}
                    className="h-full w-full object-cover opacity-85 transition-opacity group-hover:opacity-100"
                  />
                  <span
                    className={`absolute top-2 right-2 rounded-[2px] px-1.5 py-0.5 font-mono text-[9.5px] tracking-wider uppercase ${
                      r.verdict === "pass"
                        ? "bg-phosphor/15 text-phosphor"
                        : "bg-alarm/15 text-alarm"
                    }`}
                  >
                    {r.verdict === "pass" ? "human" : "flagged"}
                  </span>
                </div>
                <div className="px-3 py-2.5">
                  <p className="truncate font-mono text-[11.5px] text-[#e7e9ec]">
                    {r.fileName}
                  </p>
                  <p className="mt-1 font-mono tabular text-[10px] text-mute-dim">
                    #{r.id} · {r.outputWidth}×{r.outputHeight} ·{" "}
                    {r.mode.toUpperCase()} {r.strength}% · risk {r.aiBefore}→
                    <span className="text-phosphor">{r.aiAfter}</span>
                  </p>
                </div>
              </motion.button>
            );
          })}
        </div>
      )}
    </Shell>
  );
}

/* -------------------------------------------------------------- pipelines */

export function Pipelines({
  onApply,
}: {
  onApply: (id: string) => void;
}) {
  return (
    <Shell
      index="racks · pipelines"
      title="Cleaning pipelines"
      sub="Saved parameter sets. Applying one loads it into the console — every preset below is available on this workspace, including the ones that would sit behind a paid tier elsewhere."
    >
      <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3">
        {PRESETS.map((p, i) => (
          <motion.div
            key={p.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.24, delay: i * 0.04, ease: [0.16, 1, 0.3, 1] }}
            className="milled flex flex-col rounded-[4px] p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <Engraved className="text-amber">pipeline {String(i + 1).padStart(2, "0")}</Engraved>
              <span className="rounded-[2px] border border-phosphor/40 px-1.5 py-0.5 font-mono text-[9.5px] tracking-wider text-phosphor uppercase">
                unlocked
              </span>
            </div>
            <h2 className="mt-2 text-[17px] leading-tight font-bold tracking-tight text-[#e7e9ec]">
              {p.name}
            </h2>
            <p className="mt-1.5 flex-1 font-mono text-[11px] leading-relaxed text-mute">
              {p.blurb}
            </p>
            <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-ink-750 pt-3">
              {[
                ["mode", p.params.mode?.toUpperCase() ?? "—"],
                ["strength", `${p.params.strength ?? "—"}%`],
                ["size", p.params.workingSize ? `${p.params.workingSize}px` : "native"],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="engraved">{k}</dt>
                  <dd className="mt-0.5 font-mono tabular text-[12px] text-amber-light">
                    {v}
                  </dd>
                </div>
              ))}
            </dl>
            <button
              type="button"
              onClick={() => onApply(p.id)}
              className="mt-3 flex items-center justify-center gap-2 rounded-[3px] border border-ink-600 px-3 py-2 text-[11.5px] font-bold tracking-[0.1em] text-[#d7dade] uppercase transition-colors hover:border-amber hover:text-amber-light"
            >
              <Icons.wand className="h-3.5 w-3.5" />
              Load into console
            </button>
          </motion.div>
        ))}
      </div>
    </Shell>
  );
}

/* ---------------------------------------------------------------- history */

export function History({
  onOpen,
}: {
  onOpen: (url: string, name: string, result?: ProcessResult) => void;
}) {
  const { rows, reload } = useRuns();
  const [busy, setBusy] = useState(false);

  const remove = async (id: number) => {
    await fetch(`/api/runs?id=${id}`, { method: "DELETE" });
    reload();
  };
  const clear = async () => {
    setBusy(true);
    await fetch("/api/runs?id=all", { method: "DELETE" });
    setBusy(false);
    reload();
  };

  return (
    <Shell
      index="log · history"
      title="Run history"
      sub="Every measurement taken by this workspace, with the detector scores before and after. Rerun or delete any row."
    >
      <div className="mb-3 flex items-center justify-between gap-3">
        <span className="font-mono text-[11px] text-mute">
          {rows === null ? "loading…" : `${rows.length} run${rows.length === 1 ? "" : "s"} recorded`}
        </span>
        <button
          type="button"
          onClick={() => void clear()}
          disabled={busy || !rows?.length}
          className="flex items-center gap-2 rounded-[3px] border border-ink-600 px-3 py-1.5 text-[11px] font-semibold text-mute transition-colors hover:border-alarm hover:text-alarm disabled:opacity-40"
        >
          <Icons.trash className="h-3.5 w-3.5" />
          Clear history
        </button>
      </div>

      <div className="milled overflow-x-auto rounded-[4px]">
        <table className="w-full min-w-[860px] border-collapse text-left">
          <thead>
            <tr className="border-b border-ink-700 bg-ink-850">
              {["run", "timestamp", "file", "mode", "output", "slop", "risk before → after", "verdict", ""].map(
                (h) => (
                  <th key={h} className="engraved px-3 py-2.5 whitespace-nowrap">
                    {h}
                  </th>
                ),
              )}
            </tr>
          </thead>
          <tbody>
            {rows?.map((r) => (
              <tr
                key={r.id}
                className="border-b border-ink-750 transition-colors last:border-b-0 hover:bg-ink-750/60"
              >
                <td className="px-3 py-2.5 font-mono tabular text-[11.5px] text-amber-light">
                  #{r.id}
                </td>
                <td className="px-3 py-2.5 font-mono tabular text-[11.5px] text-mute">
                  {fmtTime(r.createdAt)}
                </td>
                <td className="max-w-[220px] truncate px-3 py-2.5 font-mono text-[11.5px] text-[#e7e9ec]">
                  {r.fileName}
                </td>
                <td className="px-3 py-2.5 font-mono text-[11px] text-mute">
                  {r.mode.toUpperCase()} {r.strength}%
                </td>
                <td className="px-3 py-2.5 font-mono tabular text-[11.5px] text-mute">
                  {r.outputWidth}×{r.outputHeight} · {r.format.toUpperCase()}
                </td>
                <td className="px-3 py-2.5 font-mono tabular text-[11.5px] text-mute">
                  {r.slopScore}
                </td>
                <td className="px-3 py-2.5 font-mono tabular text-[11.5px]">
                  <span className="text-alarm">{r.aiBefore}</span>
                  <span className="text-mute-dim"> → </span>
                  <span className={r.aiAfter <= 20 ? "text-phosphor" : "text-amber-light"}>
                    {r.aiAfter}
                  </span>
                </td>
                <td className="px-3 py-2.5">
                  <span
                    className={`rounded-[2px] px-1.5 py-0.5 font-mono text-[9.5px] tracking-wider uppercase ${
                      r.verdict === "pass"
                        ? "bg-phosphor/15 text-phosphor"
                        : "bg-alarm/15 text-alarm"
                    }`}
                  >
                    {r.verdict === "pass" ? "pass" : "flagged"}
                  </span>
                </td>
                <td className="px-3 py-2.5">
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const cached = outputCache.get(r.id);
                        if (cached) onOpen(cached.url, r.fileName, cached.result);
                        else if (r.thumb) onOpen(r.thumb, r.fileName);
                      }}
                      className="rounded-[2px] border border-ink-600 px-2 py-1 font-mono text-[10px] text-mute transition-colors hover:border-amber hover:text-amber-light"
                    >
                      open
                    </button>
                    <button
                      type="button"
                      aria-label={`delete run ${r.id}`}
                      onClick={() => void remove(r.id)}
                      className="rounded-[2px] border border-ink-600 px-2 py-1 text-mute transition-colors hover:border-alarm hover:text-alarm"
                    >
                      <Icons.trash className="h-3 w-3" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {rows && rows.length === 0 && (
              <tr>
                <td colSpan={9} className="px-3 py-10 text-center font-mono text-[11.5px] text-mute">
                  No runs recorded yet — the log fills as you clean images.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </Shell>
  );
}

/* --------------------------------------------------------------- settings */

export function Settings() {
  const { rows, reload } = useRuns();
  const [copied, setCopied] = useState(false);

  const clear = async () => {
    await fetch("/api/runs?id=all", { method: "DELETE" });
    reload();
  };

  const planPoints = [
    "No credits, no monthly cap, no queue priority",
    "Strong and Quality modes on every run",
    "SynthID / Gemini watermark stage included",
    "Native · 1024px · 768px output sizes",
    "Full run history with per-detector scores",
    "API access without a paid tier",
  ];

  return (
    <Shell
      index="panel · settings"
      title="Workspace settings"
      sub="untitled-workspace · eu-west gpu pool · this build ships without a billing layer, so nothing here is metered."
    >
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="milled rounded-[4px] p-5">
          <Engraved>plan</Engraved>
          <div className="mt-2 flex items-baseline gap-3">
            <span className="text-[38px] leading-none font-bold tracking-[-0.03em] text-amber">
              ∞
            </span>
            <span className="font-mono text-[13px] tracking-[0.18em] text-amber-light uppercase">
              unlimited
            </span>
          </div>
          <p className="mt-2 font-mono text-[11px] text-mute">
            Replaces the credit meter entirely. {rows?.length ?? 0} runs recorded
            this session and counting.
          </p>
          <ul className="mt-4 space-y-2">
            {planPoints.map((p) => (
              <li key={p} className="flex items-start gap-2 font-mono text-[11.5px] text-[#d7dade]">
                <span className="mt-0.5 text-phosphor">
                  <Icons.check className="h-3.5 w-3.5" />
                </span>
                {p}
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-col gap-4">
          <div className="milled rounded-[4px] p-5">
            <Engraved>defaults for new runs</Engraved>
            <dl className="mt-3 grid grid-cols-2 gap-3">
              {[
                ["mode", "STRONG"],
                ["bypass strength", "84%"],
                ["working size", "1024 px"],
                ["output", "JPG · q92"],
                ["grain iso", "14"],
                ["detector bypass", "ON"],
              ].map(([k, v]) => (
                <div key={k} className="recess rounded-[3px] px-2.5 py-2">
                  <dt className="engraved">{k}</dt>
                  <dd className="mt-1 font-mono tabular text-[13px] text-amber-light">
                    {v}
                  </dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="milled rounded-[4px] p-5">
            <Engraved>endpoint</Engraved>
            <p className="mt-2 font-mono text-[11.5px] text-mute">
              POST <span className="text-amber-light">/api/process</span> with a
              data-URL image and the parameter block. Same pipeline the console
              runs, no token required in this build.
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard
                    ?.writeText("POST /api/process")
                    .then(() => {
                      setCopied(true);
                      setTimeout(() => setCopied(false), 1400);
                    })
                    .catch(() => undefined);
                }}
                className="milled rounded-[3px] px-3 py-2 text-[11px] font-semibold text-[#d7dade] transition-colors hover:border-amber-dark hover:text-amber-light"
              >
                {copied ? "copied" : "copy endpoint"}
              </button>
              <button
                type="button"
                onClick={() => void clear()}
                className="rounded-[3px] border border-ink-600 px-3 py-2 text-[11px] font-semibold text-mute transition-colors hover:border-alarm hover:text-alarm"
              >
                delete all runs
              </button>
            </div>
          </div>

          <p className="font-mono text-[10.5px] leading-relaxed text-mute-dim">
            Detector scores are internal estimates from this build&rsquo;s own
            heuristics, not vendor results. No tool can guarantee an image
            passes any given detector — only process images you own or are
            licensed to process.
          </p>
        </div>
      </div>
    </Shell>
  );
}
