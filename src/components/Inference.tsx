"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  DEFAULT_PARAMS,
  SYNTHID_LEVELS,
  slopBand,
  type DetectorRow,
  type ProcessParams,
  type ProcessResult,
  type RunRow,
} from "@/lib/types";
import { outputCache, subscribePending, takePending } from "@/lib/cache";
import { Icons } from "./ui";

const SAMPLES = [
  { src: "/samples/portrait.jpg", name: "safelight_portrait.jpg" },
  { src: "/samples/architecture.jpg", name: "saltflat_observatory.jpg" },
  { src: "/samples/stilllife.jpg", name: "negatives_stilllife.jpg" },
];

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));

type Tile = {
  id: number;
  url: string;
  sourceUrl?: string;
  fileName: string;
  mode: string;
  strength: number;
  resolution: string;
  format: string;
  durationMs: number;
  synthid: boolean;
  synthidStrength: number;
  gemini: boolean;
  stages: string[];
  strips?: { label: string; before: string; after: string }[];
  detectors?: DetectorRow[];
  aiBefore: number;
  aiAfter: number;
  verdict: string;
  slop: number;
  createdAt: string;
  fav: boolean;
};

function readAsDataUrl(file: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(String(fr.result));
    fr.onerror = () => rej(new Error("Could not read that file."));
    fr.readAsDataURL(file);
  });
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error("Could not decode that image."));
    img.src = url;
  });
}

/** Stage 02 — the app's own estimate of how hard this image is to clean. */
async function estimateSlop(url: string): Promise<number> {
  const img = await loadImage(url);
  const c = document.createElement("canvas");
  c.width = 96;
  c.height = 96;
  const ctx = c.getContext("2d");
  if (!ctx) return 50;
  ctx.drawImage(img, 0, 0, 96, 96);
  const d = ctx.getImageData(0, 0, 96, 96).data;
  let sum = 0;
  let sq = 0;
  const n = d.length / 4;
  for (let i = 0; i < d.length; i += 4) {
    const l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
    sum += l;
    sq += l * l;
  }
  const mean = sum / n;
  const sd = Math.sqrt(Math.max(0, sq / n - mean * mean));
  // same shape as the server's estimate: bands are 0-18 / 18-35 / 35+
  return clamp(Math.round(15 + (sd - 40) * 0.35 + (115 - mean) * 0.08 + 6), 3, 62);
}

/** Look for a bright sparkle blob in the bottom-right corner (Gemini logo). */
async function detectGeminiLogo(url: string): Promise<boolean> {
  try {
    const img = await loadImage(url);
    const S = 160;
    const c = document.createElement("canvas");
    c.width = S;
    c.height = S;
    const ctx = c.getContext("2d");
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0, S, S);
    const d = ctx.getImageData(0, 0, S, S).data;
    const x0 = Math.floor(S * 0.82);
    const y0 = Math.floor(S * 0.84);
    let region = 0;
    let bright = 0;
    let regionSum = 0;
    let total = 0;
    let totalSum = 0;
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const i = (y * S + x) * 4;
        const l = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
        total++;
        totalSum += l;
        if (x >= x0 && y >= y0) {
          region++;
          regionSum += l;
          const mx = Math.max(d[i], d[i + 1], d[i + 2]);
          const mn = Math.min(d[i], d[i + 1], d[i + 2]);
          if (mx > 232 && mx - mn < 30) bright++;
        }
      }
    }
    if (!region) return false;
    const globalMean = totalSum / total;
    const regionMean = regionSum / region;
    const ratio = bright / region;
    return ratio > 0.012 && regionMean > globalMean + 12;
  } catch {
    return false;
  }
}

const tileFromRun = (r: RunRow): Tile => ({
  id: r.id,
  url: r.thumb ?? "",
  fileName: r.fileName,
  mode: r.mode,
  strength: r.strength,
  resolution: `${r.outputWidth}×${r.outputHeight}`,
  format: r.format,
  durationMs: r.durationMs,
  synthid: r.synthid,
  synthidStrength: r.synthidStrength,
  gemini: false,
  stages: [],
  detectors: r.detectors,
  aiBefore: r.aiBefore,
  aiAfter: r.aiAfter,
  verdict: r.verdict,
  slop: r.slopScore,
  createdAt: r.createdAt,
  fav: false,
});

const tileFromResult = (
  pr: ProcessResult,
  sourceUrl: string,
  fileName: string,
): Tile => ({
  id: pr.id,
  url: pr.output,
  sourceUrl,
  fileName,
  mode: pr.mode,
  strength: pr.strength,
  resolution: `${pr.width}×${pr.height}`,
  format: pr.format,
  durationMs: pr.durationMs,
  synthid: pr.stages.some((s) => s.startsWith("SynthID")),
  synthidStrength: 50,
  gemini: pr.stages.some((s) => s.startsWith("Gemini")),
  stages: pr.stages,
  strips: pr.strips,
  detectors: pr.detectors,
  aiBefore: pr.aiBefore,
  aiAfter: pr.aiAfter,
  verdict: pr.verdict,
  slop: pr.slop,
  createdAt: pr.createdAt,
  fav: false,
});

export default function Inference() {
  const [source, setSource] = useState<{
    url: string;
    name: string;
    width: number;
    height: number;
    bytes: number;
  } | null>(null);
  const [validating, setValidating] = useState(false);
  const [params, setParams] = useState<ProcessParams>(DEFAULT_PARAMS);
  const [slop, setSlop] = useState<number | null>(null);
  const [geminiSeen, setGeminiSeen] = useState(false);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [tiles, setTiles] = useState<Tile[]>([]);
  const [view, setView] = useState<"grid" | "list">("grid");
  const [advanced, setAdvanced] = useState(false);
  const [toast, setToast] = useState<{ title: string; body: string } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [compare, setCompare] = useState<Tile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const set = <K extends keyof ProcessParams>(k: K, v: ProcessParams[K]) =>
    setParams((p) => ({ ...p, [k]: v }));

  const emitStatus = (state: "idle" | "busy" | "error", label: string) =>
    window.dispatchEvent(new CustomEvent("fc:status", { detail: { state, label } }));

  /* ------------------------------------------------------------ history */
  const loadHistory = useCallback(() => {
    fetch("/api/runs")
      .then((r) => r.json())
      .then((j) => {
        const rows: RunRow[] = j.runs ?? [];
        setTiles((prev) => {
          const known = new Set(prev.map((t) => t.id));
          const fresh = rows
            .filter((r) => !known.has(r.id))
            .map(tileFromRun)
            .filter((t) => t.url);
          return [...prev, ...fresh];
        });
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    loadHistory();
    const done = () => loadHistory();
    window.addEventListener("fc:run-done", done);
    return () => window.removeEventListener("fc:run-done", done);
  }, [loadHistory]);

  useEffect(
    () =>
      subscribePending(() => {
        const queued = takePending();
        if (queued) setParams((p) => ({ ...p, ...queued }));
      }),
    [],
  );

  /* ---------------------------------------------------------- validate */
  const adopt = useCallback(async (url: string, name: string, bytes: number) => {
    setError(null);
    setToast(null);
    setValidating(true);
    setSlop(null);
    setGeminiSeen(false);
    try {
      const img = await loadImage(url);
      setSource({ url, name, width: img.naturalWidth, height: img.naturalHeight, bytes });
      const s = await estimateSlop(url);
      setSlop(s);
      const g = await detectGeminiLogo(url);
      setGeminiSeen(g);
      emitStatus("idle", "validated");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unsupported image.");
      setSource(null);
      setSlop(null);
    } finally {
      setValidating(false);
    }
  }, []);

  const loadSample = async (s: { src: string; name: string }) => {
    try {
      const r = await fetch(s.src);
      const blob = await r.blob();
      const url = await readAsDataUrl(blob);
      await adopt(url, s.name, blob.size);
    } catch {
      setError("Could not load that sample.");
    }
  };

  /* ------------------------------------------------------------ run it */
  const run = useCallback(async () => {
    if (!source || running) return;
    if (slop !== null && slop > 18 && !confirming) {
      setConfirming(true);
      return;
    }
    setConfirming(false);
    setRunning(true);
    setProgress(2);
    setError(null);
    emitStatus("busy", "generating");
    try {
      const res = await fetch("/api/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          image: source.url,
          fileName: source.name,
          params: { ...params, geminiLogo: params.geminiLogo && geminiSeen },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Processing failed.");
      const pr = json as ProcessResult;
      const key = pr.id || -Date.now();
      const tile = { ...tileFromResult(pr, source.url, source.name), id: key };
      setTiles((t) => [tile, ...t.filter((x) => x.id !== key)]);
      outputCache.set(key, {
        url: pr.output,
        sourceUrl: source.url,
        result: pr,
      });
      setProgress(100);
      setToast({ title: "Success", body: "Clean complete." });
      emitStatus("idle", "idle");
      window.dispatchEvent(new CustomEvent("fc:run-done", { detail: { id: pr.id } }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Processing failed.");
      emitStatus("error", "fault");
    } finally {
      setRunning(false);
      window.setTimeout(() => setProgress(0), 600);
    }
  }, [source, running, slop, confirming, params, geminiSeen]);

  /* progress ticker while the job runs */
  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => {
      setProgress((p) => (p < 93 ? p + Math.max(1, Math.round((93 - p) / 8)) : 93));
    }, 150);
    return () => window.clearInterval(t);
  }, [running]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 4200);
    return () => window.clearTimeout(t);
  }, [toast]);

  /* top-bar / other screens */
  useEffect(() => {
    const onRun = () => void run();
    const onOpen = (e: Event) => {
      const d = (e as CustomEvent).detail as {
        url: string;
        name: string;
        result?: ProcessResult;
      };
      if (d.result) {
        setCompare(tileFromResult(d.result, d.url, d.name));
      } else {
        void adopt(d.url, d.name, 0);
      }
    };
    window.addEventListener("fc:run", onRun);
    window.addEventListener("fc:open", onOpen);
    return () => {
      window.removeEventListener("fc:run", onRun);
      window.removeEventListener("fc:open", onOpen);
    };
  }, [run, adopt]);

  /* ------------------------------------------------------------ actions */
  const download = (t: Tile) => {
    const a = document.createElement("a");
    a.href = t.url;
    a.download = `cleaned_${t.id}.${t.format === "jpeg" ? "jpg" : t.format}`;
    a.click();
  };

  const copyTile = async (t: Tile) => {
    try {
      const blob = await (await fetch(t.url)).blob();
      await navigator.clipboard.write([new ClipboardItem({ [blob.type]: blob })]);
      setToast({ title: "Copied", body: "Cleaned image on the clipboard." });
    } catch {
      setToast({ title: "Copy failed", body: "Use Download instead." });
    }
  };

  const removeTile = async (t: Tile) => {
    setTiles((list) => list.filter((x) => x.id !== t.id));
    if (t.id) await fetch(`/api/runs?id=${t.id}`, { method: "DELETE" }).catch(() => undefined);
  };

  const band = slop === null ? null : slopBand(slop);
  const strengthLabel =
    params.strength <= 33 ? "Gentle" : params.strength <= 66 ? "Balanced" : "Strong";
  const synthidLevel =
    SYNTHID_LEVELS.find((l) => l.strength === params.synthidStrength)?.label ?? "Medium";

  return (
    <div
      className="relative flex h-full gap-4 overflow-y-auto scroll-thin p-4"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        const f = e.dataTransfer.files?.[0];
        if (f) void readAsDataUrl(f).then((u) => adopt(u, f.name, f.size));
      }}
    >
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void readAsDataUrl(f).then((u) => adopt(u, f.name, f.size));
        }}
      />

      {dragOver && (
        <div className="pointer-events-none fixed inset-0 z-40 border-2 border-dashed border-amber bg-amber/5" />
      )}

      {/* ================================================= control panel */}
      <div className="flex w-[320px] shrink-0 flex-col gap-3">
        {/* --- intake ------------------------------------------------- */}
        {!source ? (
          <div className="card p-3">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex w-full flex-col items-center justify-center gap-1 rounded-[10px] border border-dashed border-ink-700 bg-black/40 px-4 py-9 text-center transition-colors hover:border-amber"
            >
              <span className="mb-2 flex h-14 w-14 items-center justify-center rounded-full bg-amber/12 text-amber-light">
                <Icons.upload className="h-6 w-6" />
              </span>
              <span className="text-[15px] font-semibold text-white">
                Drop image anywhere
              </span>
              <span className="text-[13px] text-amber-light">or click to upload</span>
              <span className="mt-4 font-mono text-[11.5px] text-mute-dim">
                PNG, JPG, WEBP
              </span>
              <span className="font-mono text-[11.5px] text-mute-dim">up to 35MB</span>
            </button>
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 px-1">
              <span className="engraved">try a specimen</span>
              {SAMPLES.map((s) => (
                <button
                  key={s.src}
                  type="button"
                  onClick={() => void loadSample(s)}
                  className="text-[11px] text-mute underline decoration-ink-600 underline-offset-2 transition-colors hover:text-amber-light hover:decoration-amber"
                >
                  {s.name.replace(".jpg", "").replace(/_/g, " ")}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="card p-3">
            <div className="relative overflow-hidden rounded-[10px] bg-black">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={source.url}
                alt={source.name}
                className="block max-h-[190px] w-full object-cover"
              />
              <button
                type="button"
                aria-label="Remove image"
                onClick={() => {
                  setSource(null);
                  setSlop(null);
                  setGeminiSeen(false);
                  setError(null);
                }}
                className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-black/70 text-white transition-colors hover:bg-alarm"
              >
                <Icons.close className="h-3.5 w-3.5" />
              </button>
              {running && (
                <div className="absolute inset-0 overflow-hidden bg-black/40">
                  <div className="scanline absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-transparent via-amber/30 to-transparent">
                    <div className="absolute bottom-0 h-[2px] w-full bg-amber shadow-[0_0_14px_3px_rgba(59,130,246,0.7)]" />
                  </div>
                </div>
              )}
            </div>

            <div className="mt-3 flex items-center justify-between gap-2">
              <span className="rounded-full border border-ink-700 bg-black px-3 py-1.5 text-[11.5px] text-white">
                {validating ? "Validating…" : "✓ Validated and ready"}
              </span>
              <span className="font-mono text-[10.5px] text-mute-dim">
                {source.width}×{source.height}
              </span>
            </div>

            <div className="mt-3">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1 text-[12.5px] text-[#d7dade]">
                  AI slop score
                  <span className="text-mute-dim">
                    <Icons.info className="h-3 w-3" />
                  </span>
                </span>
                <span className="font-mono tabular text-[13px] text-alarm">
                  {slop === null ? "—" : `${slop}.0%`}
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-ink-750">
                <div
                  className="h-full rounded-full bg-alarm transition-[width] duration-500"
                  style={{ width: `${slop ?? 0}%` }}
                />
              </div>
              {band && (
                <p className="mt-2 font-mono text-[11px] leading-relaxed text-mute-dim">
                  <span
                    className={
                      band.tone === "green"
                        ? "text-phosphor"
                        : band.tone === "amber"
                          ? "text-amber-light"
                          : "text-alarm"
                    }
                  >
                    {band.label}
                  </span>{" "}
                  — {band.hint}
                </p>
              )}
              {geminiSeen && (
                <p className="mt-1.5 flex items-center gap-1.5 font-mono text-[11px] text-amber-light">
                  <Icons.sparkle className="h-3 w-3" />
                  corner sparkle detected
                </p>
              )}
            </div>
          </div>
        )}

        {/* --- settings ------------------------------------------------ */}
        <div className="card divide-y divide-ink-750 overflow-hidden">
          <Row
            icon={<Icons.images className="h-4 w-4" />}
            label="Resolution"
            hint
            control={
              <Pills
                value={params.workingSize}
                onChange={(v) => set("workingSize", v)}
                options={[
                  { value: 2560, label: "Native" },
                  { value: 1024, label: "1024px" },
                  { value: 768, label: "768px" },
                ]}
              />
            }
          />
          <Row
            icon={<Icons.refresh className="h-4 w-4" />}
            label="Detector Bypass"
            hint
            sub="Base clean"
            control={
              <Toggle checked={params.bypass} onChange={(v) => set("bypass", v)} />
            }
          />
          <Row
            icon={<Icons.sliders className="h-4 w-4" />}
            label="Strength"
            control={
              <Pills
                disabled={!params.bypass}
                value={params.mode}
                onChange={(v) => set("mode", v)}
                options={[
                  { value: "quality", label: "Quality" },
                  { value: "strong", label: "Strong" },
                ]}
              />
            }
          />
          <Row
            icon={<Icons.sparkle className="h-4 w-4" />}
            label="SynthID Removal"
            hint
            sub="Included · no cost"
            control={
              <Toggle checked={params.synthid} onChange={(v) => set("synthid", v)} />
            }
          />
          <Row
            icon={<Icons.sliders className="h-4 w-4" />}
            label="Strength"
            control={
              <Pills
                disabled={!params.synthid}
                value={params.synthidStrength}
                onChange={(v) => set("synthidStrength", v)}
                options={SYNTHID_LEVELS.map((l) => ({
                  value: l.strength,
                  label: l.label,
                }))}
              />
            }
          />
          <Row
            icon={<Icons.sparkle className="h-4 w-4" />}
            label="Remove Gemini Watermark"
            hint
            sub={
              params.geminiLogo
                ? geminiSeen
                  ? "Free · sparkle in corner"
                  : "Free · no sparkle found, corner untouched"
                : "Free"
            }
            control={
              <Toggle
                checked={params.geminiLogo}
                onChange={(v) => set("geminiLogo", v)}
              />
            }
          />

          <button
            type="button"
            onClick={() => setAdvanced((a) => !a)}
            className="flex w-full items-center justify-between px-4 py-3 text-[12.5px] text-mute transition-colors hover:text-white"
          >
            Advanced
            <span
              className={`transition-transform ${advanced ? "rotate-180" : ""}`}
            >
              <Icons.chevron className="h-4 w-4" />
            </span>
          </button>

          {advanced && (
            <div className="space-y-3 bg-black/40 px-4 py-4">
              <MiniSlider
                label="Grain ISO"
                value={params.grainIso}
                min={0}
                max={64}
                onChange={(v) => set("grainIso", v)}
              />
              <MiniSlider
                label="Spectrum flatten"
                value={params.spectrumFlatten}
                min={0}
                max={100}
                suffix="%"
                onChange={(v) => set("spectrumFlatten", v)}
              />
              <MiniSlider
                label="Chroma shift"
                value={params.chromaShift}
                min={0}
                max={100}
                suffix="%"
                onChange={(v) => set("chromaShift", v)}
              />
              <MiniSlider
                label="Encoder quality"
                value={params.quality}
                min={60}
                max={100}
                onChange={(v) => set("quality", v)}
              />
              <div className="flex items-center justify-between gap-2">
                <span className="engraved">format</span>
                <Pills
                  value={params.format}
                  onChange={(v) => set("format", v)}
                  options={[
                    { value: "jpeg", label: "JPG" },
                    { value: "png", label: "PNG" },
                    { value: "webp", label: "WEBP" },
                  ]}
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="engraved">seed</span>
                <div className="recess flex items-center gap-1 px-2 py-1">
                  <input
                    value={params.seed}
                    inputMode="numeric"
                    aria-label="seed"
                    onChange={(e) =>
                      set("seed", clamp(Number(e.target.value) || 0, 0, 2 ** 31 - 1))
                    }
                    className="w-[92px] bg-transparent font-mono tabular text-[12px] text-amber-light outline-none"
                  />
                  <button
                    type="button"
                    aria-label="randomise seed"
                    onClick={() => set("seed", Math.floor(Math.random() * 2 ** 31 - 1))}
                    className="text-mute transition-colors hover:text-amber-light"
                  >
                    <Icons.dice className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <label className="flex items-center justify-between gap-2 text-[12px] text-mute">
                Metadata firewall
                <input
                  type="checkbox"
                  checked={params.stripMetadata}
                  onChange={(e) => set("stripMetadata", e.target.checked)}
                  className="h-4 w-4 accent-[#3b82f6]"
                />
              </label>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => void run()}
          disabled={!source || running}
          className={`w-full rounded-[10px] py-3.5 text-[14px] font-semibold transition-colors ${
            source && !running
              ? "bg-amber text-white hover:bg-amber-light"
              : "cursor-not-allowed bg-ink-750 text-mute-dim"
          }`}
        >
          {running ? `Generating ${progress}%` : "Generate · ∞ credits"}
        </button>

        <p className="px-1 font-mono text-[10.5px] leading-relaxed text-mute-dim">
          No credits are spent — this workspace runs without a quota. Only process
          images you own or are licensed to process.
        </p>
      </div>

      {/* ====================================================== outputs */}
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex items-center gap-3">
          <div className="flex overflow-hidden rounded-full border border-ink-700 bg-ink-800">
            <button
              type="button"
              aria-label="List view"
              onClick={() => setView("list")}
              className={`px-3 py-1.5 transition-colors ${
                view === "list" ? "bg-amber text-white" : "text-mute hover:text-white"
              }`}
            >
              <Icons.list className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Grid view"
              onClick={() => setView("grid")}
              className={`px-3 py-1.5 transition-colors ${
                view === "grid" ? "bg-amber text-white" : "text-mute hover:text-white"
              }`}
            >
              <Icons.grid className="h-4 w-4" />
            </button>
          </div>

          <div className="flex items-center gap-3 rounded-full border border-ink-700 bg-ink-800 py-1.5 pr-4 pl-4">
            <input
              type="range"
              className="slider w-[120px]"
              min={0}
              max={100}
              value={params.strength}
              aria-label="clean strength"
              onChange={(e) => set("strength", Number(e.target.value))}
            />
            <span className="w-[62px] text-[12px] text-[#d7dade]">{strengthLabel}</span>
          </div>

          <span className="ml-auto font-mono text-[11px] text-mute-dim">
            {tiles.length} output{tiles.length === 1 ? "" : "s"}
          </span>
        </div>

        {running && (
          <div className="flex items-center gap-3 rounded-[14px] border border-ink-700 bg-ink-800 px-4 py-3">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink-750">
              <div
                className="h-full rounded-full bg-amber transition-[width] duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
            <span className="font-mono tabular text-[12px] text-amber-light">
              {progress}%
            </span>
            <span className="font-mono text-[11px] text-mute-dim">cleaning…</span>
          </div>
        )}

        {tiles.length === 0 && !running ? (
          <div className="card flex min-h-[340px] flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
            <span className="text-amber">
              <Icons.image className="h-8 w-8" />
            </span>
            <p className="text-[15px] font-semibold text-white">
              No generated outputs yet
            </p>
            <p className="max-w-md font-mono text-[12.5px] leading-relaxed text-mute-dim">
              Drop an image into the control panel to validate it, then generate a
              cleaned output.
            </p>
          </div>
        ) : view === "grid" ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {tiles.map((t) => (
              <TileCard
                key={t.id}
                tile={t}
                onOpen={() => setCompare(t)}
                onDownload={() => download(t)}
                onCopy={() => void copyTile(t)}
                onDelete={() => void removeTile(t)}
                onFav={() =>
                  setTiles((l) =>
                    l.map((x) => (x.id === t.id ? { ...x, fav: !x.fav } : x)),
                  )
                }
              />
            ))}
          </div>
        ) : (
          <div className="card divide-y divide-ink-750 overflow-hidden">
            {tiles.map((t) => (
              <div
                key={t.id}
                className="flex cursor-pointer items-center gap-3 px-3 py-2.5 transition-colors hover:bg-ink-750"
                onClick={() => setCompare(t)}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={t.url}
                  alt=""
                  className="h-11 w-16 shrink-0 rounded-[6px] object-cover"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[12.5px] text-white">{t.fileName}</p>
                  <p className="font-mono tabular text-[11px] text-mute-dim">
                    #{t.id} · {t.mode} {t.strength}% · {t.resolution} ·{" "}
                    {t.durationMs}ms
                  </p>
                </div>
                <div className="hidden font-mono tabular text-[11.5px] sm:block">
                  <span className="text-alarm">{t.aiBefore}</span>
                  <span className="text-mute-dim"> → </span>
                  <span className={t.aiAfter <= 20 ? "text-phosphor" : "text-amber-light"}>
                    {t.aiAfter}
                  </span>
                </div>
                <VerdictChip verdict={t.verdict} />
                <button
                  type="button"
                  aria-label="download"
                  onClick={(e) => {
                    e.stopPropagation();
                    download(t);
                  }}
                  className="rounded-[6px] border border-ink-700 p-1.5 text-mute transition-colors hover:border-amber hover:text-amber-light"
                >
                  <Icons.download className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ========================================================= toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="fixed top-[68px] left-1/2 z-50 flex w-[300px] -translate-x-1/2 items-start gap-3 rounded-[10px] border border-ink-700 bg-ink-800 px-4 py-3 shadow-[0_12px_40px_rgba(0,0,0,0.6)]"
          >
            <span className="mt-0.5 h-9 w-[3px] rounded-full bg-phosphor" />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-white">{toast.title}</p>
              <p className="font-mono text-[11.5px] text-phosphor">{toast.body}</p>
            </div>
            <button
              type="button"
              aria-label="dismiss"
              onClick={() => setToast(null)}
              className="text-mute hover:text-white"
            >
              <Icons.close className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {error && (
        <div className="fixed top-[68px] left-1/2 z-50 flex w-[420px] -translate-x-1/2 items-center gap-3 rounded-[10px] border border-alarm/60 bg-[#1a0b0a] px-4 py-3">
          <span className="text-alarm">
            <Icons.close className="h-4 w-4" />
          </span>
          <p className="flex-1 font-mono text-[12px] text-alarm">{error}</p>
          <button
            type="button"
            aria-label="dismiss error"
            onClick={() => setError(null)}
            className="text-mute hover:text-white"
          >
            <Icons.close className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* ============================================== slop confirmation */}
      <AnimatePresence>
        {confirming && (
          <Modal onClose={() => setConfirming(false)}>
            <h2 className="text-[16px] font-semibold text-white">
              AI slop score {slop}.0% — harder to clean
            </h2>
            <p className="mt-2 font-mono text-[12px] leading-relaxed text-mute">
              Above 18% the app asks you to confirm first. A high score means the
              cleaning effect may be more visible, and more than one attempt is
              sometimes needed. Continuing is often worth it.
            </p>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirming(false)}
                className="flex-1 rounded-[8px] border border-ink-700 px-3 py-2.5 text-[13px] text-mute transition-colors hover:text-white"
              >
                Try another image
              </button>
              <button
                type="button"
                onClick={() => void run()}
                className="flex-1 rounded-[8px] bg-amber px-3 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-amber-light"
              >
                Continue anyway
              </button>
            </div>
          </Modal>
        )}
      </AnimatePresence>

      {/* ================================================= compare modal */}
      <AnimatePresence>
        {compare && (
          <Modal onClose={() => setCompare(null)} wide>
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="truncate text-[15px] font-semibold text-white">
                  {compare.fileName}
                </p>
                <p className="font-mono tabular text-[11.5px] text-mute-dim">
                  #{compare.id} · {compare.resolution} · {compare.mode}{" "}
                  {compare.strength}% · {compare.durationMs}ms
                </p>
              </div>
              <VerdictChip verdict={compare.verdict} />
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <figure>
                <figcaption className="engraved mb-1.5">source</figcaption>
                <div className="overflow-hidden rounded-[8px] border border-ink-700 bg-black">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={compare.sourceUrl ?? compare.url}
                    alt="source"
                    className="max-h-[240px] w-full object-contain"
                  />
                </div>
              </figure>
              <figure>
                <figcaption className="engraved mb-1.5">cleaned</figcaption>
                <div className="overflow-hidden rounded-[8px] border border-ink-700 bg-black">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={compare.url}
                    alt="cleaned"
                    className="max-h-[240px] w-full object-contain"
                  />
                </div>
              </figure>
            </div>

            {compare.detectors && (
              <div className="mt-4">
                <p className="engraved mb-1.5">detector readings · before → after</p>
                <div className="recess overflow-hidden">
                  {compare.detectors.map((d, i) => (
                    <div
                      key={d.name}
                      className={`flex items-center gap-3 px-3 py-2 ${
                        i ? "border-t border-ink-750" : ""
                      }`}
                    >
                      <span className="w-[120px] shrink-0 text-[12.5px] text-white">
                        {d.name}
                      </span>
                      <span className="flex-1 font-mono text-[11px] text-mute-dim">
                        {d.note}
                      </span>
                      <span className="font-mono tabular text-[12px]">
                        <span className="text-alarm">{d.before}</span>
                        <span className="text-mute-dim"> → </span>
                        <span className={d.after <= 20 ? "text-phosphor" : "text-amber-light"}>
                          {d.after}
                        </span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {compare.strips && compare.strips.length > 0 && (
              <div className="mt-4">
                <p className="engraved mb-1.5">metadata audit</p>
                <div className="recess overflow-hidden">
                  {compare.strips.map((s, i) => (
                    <div
                      key={s.label}
                      className={`flex items-center justify-between gap-3 px-3 py-2 ${
                        i ? "border-t border-ink-750" : ""
                      }`}
                    >
                      <span className="font-mono text-[11.5px] text-mute">
                        {s.label}
                      </span>
                      <span className="font-mono text-[11px] whitespace-nowrap">
                        <span className="text-mute-dim">{s.before}</span>
                        <span className="text-mute-dim"> → </span>
                        <span className="text-phosphor">{s.after}</span>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {compare.stages.length > 0 && (
              <div className="mt-4">
                <p className="engraved mb-1.5">stages run</p>
                <ul className="flex flex-wrap gap-1.5">
                  {compare.stages.map((s) => (
                    <li
                      key={s}
                      className="rounded-full border border-ink-700 px-2.5 py-1 font-mono text-[11px] text-mute"
                    >
                      {s}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setCompare(null)}
                className="flex-1 rounded-[8px] border border-ink-700 px-3 py-2.5 text-[13px] text-mute transition-colors hover:text-white"
              >
                Close
              </button>
              <button
                type="button"
                onClick={() => download(compare)}
                className="flex flex-1 items-center justify-center gap-2 rounded-[8px] bg-amber px-3 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-amber-light"
              >
                <Icons.download className="h-4 w-4" />
                Download
              </button>
            </div>
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ------------------------------------------------------------- pieces */

function Row({
  icon,
  label,
  sub,
  hint,
  control,
}: {
  icon: React.ReactNode;
  label: string;
  sub?: string;
  hint?: boolean;
  control: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3.5">
      <div className="flex min-w-0 items-start gap-2.5">
        <span className="mt-0.5 text-mute">{icon}</span>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-[13px] text-[#e7e9ec]">
            <span className="truncate">{label}</span>
            {hint && (
              <span className="text-mute-dim" title="What does this do?">
                <Icons.info className="h-3 w-3" />
              </span>
            )}
          </div>
          {sub && (
            <div className="mt-0.5 font-mono text-[11px] text-mute-dim">{sub}</div>
          )}
        </div>
      </div>
      <div className="shrink-0">{control}</div>
    </div>
  );
}

function Pills<T extends string | number>({
  options,
  value,
  onChange,
  disabled,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  disabled?: boolean;
}) {
  return (
    <div
      className={`flex gap-1 rounded-[8px] border border-ink-700 bg-black p-1 ${
        disabled ? "opacity-40" : ""
      }`}
    >
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={String(o.value)}
            type="button"
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={`rounded-[6px] px-2.5 py-1 text-[11.5px] transition-colors ${
              on
                ? "border border-amber bg-amber/15 text-amber-light"
                : "border border-transparent text-mute-dim hover:text-white"
            }`}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

function Toggle({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 rounded-full transition-colors ${
        checked ? "bg-amber" : "bg-ink-700"
      }`}
    >
      <span
        className={`absolute top-[3px] h-[18px] w-[18px] rounded-full bg-white transition-all duration-150 ${
          checked ? "left-[26px]" : "left-[3px]"
        }`}
      />
    </button>
  );
}

function MiniSlider({
  label,
  value,
  min,
  max,
  suffix = "",
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  suffix?: string;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <span className="engraved">{label}</span>
        <span className="font-mono tabular text-[11.5px] text-amber-light">
          {value}
          {suffix}
        </span>
      </div>
      <input
        type="range"
        className="slider mt-0.5"
        min={min}
        max={max}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

function VerdictChip({ verdict }: { verdict: string }) {
  const pass = verdict === "pass";
  return (
    <span
      className={`rounded-full px-2.5 py-1 text-[10.5px] tracking-wide uppercase ${
        pass ? "bg-phosphor/15 text-phosphor" : "bg-alarm/15 text-alarm"
      }`}
    >
      {pass ? "human" : "flagged"}
    </span>
  );
}

function TileCard({
  tile,
  onOpen,
  onDownload,
  onCopy,
  onDelete,
  onFav,
}: {
  tile: Tile;
  onOpen: () => void;
  onDownload: () => void;
  onCopy: () => void;
  onDelete: () => void;
  onFav: () => void;
}) {
  const level =
    tile.synthidStrength <= 25
      ? "Low"
      : tile.synthidStrength <= 50
        ? "Medium"
        : tile.synthidStrength <= 75
          ? "High"
          : "xHigh";
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
      className="group relative overflow-hidden rounded-[14px] border border-ink-700 bg-ink-800"
    >
      <button type="button" onClick={onOpen} className="block w-full text-left">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={tile.url}
          alt={tile.fileName}
          className="aspect-[4/3] w-full object-cover"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-black/90 via-black/35 to-transparent opacity-90 transition-opacity group-hover:opacity-100" />
        <div className="pointer-events-none absolute top-0 left-0 p-3 font-mono text-[10.5px] leading-[1.5]">
          <div className="text-phosphor">Cleaned</div>
          <div className="capitalize text-white">{tile.mode}</div>
          <div className="text-mute-dim">{(tile.durationMs / 1000).toFixed(1)}s</div>
          <div className="mt-2 text-mute-dim">Resolution</div>
          <div className="tabular text-white">{tile.resolution}</div>
          <div className="mt-2 text-mute-dim">EXIF</div>
          <div className="text-phosphor">Spoofed ✓</div>
          {tile.synthid && (
            <>
              <div className="mt-2 text-mute-dim">SynthID</div>
              <div className="text-phosphor">Removed ✓</div>
              <div className="text-white">{level}</div>
            </>
          )}
          <div className="mt-2 text-mute-dim">Generation</div>
          <div className="tabular text-white">{(tile.durationMs / 1000).toFixed(1)}s</div>
        </div>
      </button>

      <div className="absolute top-2 right-2 flex flex-col gap-1.5 opacity-0 transition-opacity group-hover:opacity-100">
        <TileBtn label="Favorite" onClick={onFav} active={tile.fav}>
          <Icons.heart className="h-3.5 w-3.5" />
        </TileBtn>
        <TileBtn label="Copy" onClick={onCopy}>
          <Icons.copy className="h-3.5 w-3.5" />
        </TileBtn>
        <TileBtn label="Download" onClick={onDownload}>
          <Icons.download className="h-3.5 w-3.5" />
        </TileBtn>
        <TileBtn label="Delete" onClick={onDelete}>
          <Icons.trash className="h-3.5 w-3.5" />
        </TileBtn>
      </div>

      <div className="absolute right-0 bottom-0 left-0 flex items-center justify-between gap-2 bg-black/70 px-3 py-2 backdrop-blur-sm">
        <span className="truncate font-mono text-[11px] text-white">
          {tile.fileName}
        </span>
        <VerdictChip verdict={tile.verdict} />
      </div>
    </motion.div>
  );
}

function TileBtn({
  label,
  onClick,
  children,
  active,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={`flex h-7 w-7 items-center justify-center rounded-full border border-ink-700 bg-black/75 transition-colors hover:border-amber hover:text-amber-light ${
        active ? "text-alarm" : "text-white"
      }`}
    >
      {children}
    </button>
  );
}

function Modal({
  children,
  onClose,
  wide,
}: {
  children: React.ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/80 p-6 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.99 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className={`mt-10 w-full ${wide ? "max-w-4xl" : "max-w-md"} rounded-[14px] border border-ink-700 bg-ink-800 p-5 shadow-[0_24px_80px_rgba(0,0,0,0.7)]`}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}
