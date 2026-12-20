"use client";

import type { ReactNode } from "react";

/* ------------------------------------------------------------------ mark */

export function Mark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <path
        d="M4.5 12.2 16.8 5.4c.7-.4 1.5-.1 1.9.6l4 6.9c.4.7.1 1.5-.6 1.9L9.8 21.6c-.7.4-1.5.1-1.9-.6l-4-6.9c-.4-.7-.1-1.5.6-1.9Z"
        fill="#3b82f6"
      />
      <path
        d="M9.8 21.6 22.1 14.8c.7-.4 1.5-.1 1.9.6l2.6 4.5c.4.7.1 1.5-.6 1.9L13.7 28.6c-.7.4-1.5.1-1.9-.6l-2.6-4.5c-.4-.7-.1-1.5.6-1.9Z"
        fill="none"
        stroke="#60a5fa"
        strokeWidth="1.6"
      />
      <circle cx="7.4" cy="24.6" r="2.1" fill="#93c5fd" />
    </svg>
  );
}

/* ---------------------------------------------------------------- icons */

type IconProps = { className?: string };
const base = "h-4 w-4";

export const Icons = {
  aperture: (p: IconProps) => (
    <svg viewBox="0 0 24 24" className={p.className ?? base} fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 3v7.5L5.8 18M21 12h-7.5L7.3 6M12 21v-7.5L18.2 6" />
    </svg>
  ),
  wand: (p: IconProps) => (
    <svg viewBox="0 0 24 24" className={p.className ?? base} fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M4 20 15 9M14 4.5 15.5 3 17 4.5 15.5 6 14 4.5ZM19 8.5 20.5 7 22 8.5 20.5 10 19 8.5ZM18.5 3l.7 1.7 1.8.7-1.8.7-.7 1.7-.7-1.7L16 5.4l1.8-.7.7-1.7Z" />
      <path d="M6 3.5 6.6 5 8 5.6 6.6 6.2 6 7.7 5.4 6.2 4 5.6 5.4 5 6 3.5Z" />
    </svg>
  ),
  images: (p: IconProps) => (
    <svg viewBox="0 0 24 24" className={p.className ?? base} fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="3" y="6" width="13" height="13" rx="1" />
      <path d="M7 3h13a1 1 0 0 1 1 1v13M6.5 15l3-3 3.5 3.5 2-2 2 2.5" />
      <circle cx="11.5" cy="10" r="1.3" />
    </svg>
  ),
  layers: (p: IconProps) => (
    <svg viewBox="0 0 24 24" className={p.className ?? base} fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="m12 3 9 5-9 5-9-5 9-5Z" />
      <path d="m3.5 12.5 8.5 4.7 8.5-4.7M3.5 16.5 12 21.2l8.5-4.7" />
    </svg>
  ),
  clock: (p: IconProps) => (
    <svg viewBox="0 0 24 24" className={p.className ?? base} fill="none" stroke="currentColor" strokeWidth="1.5">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5.2l3.4 2" />
    </svg>
  ),
  sliders: (p: IconProps) => (
    <svg viewBox="0 0 24 24" className={p.className ?? base} fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <circle cx="16" cy="7" r="2.2" />
      <circle cx="10" cy="17" r="2.2" />
    </svg>
  ),
  upload: (p: IconProps) => (
    <svg viewBox="0 0 24 24" className={p.className ?? base} fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
    </svg>
  ),
  download: (p: IconProps) => (
    <svg viewBox="0 0 24 24" className={p.className ?? base} fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M12 4v12m0 0 4.5-4.5M12 16l-4.5-4.5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3" />
    </svg>
  ),
  play: (p: IconProps) => (
    <svg viewBox="0 0 24 24" className={p.className ?? base} fill="currentColor">
      <path d="M7 4.5 19 12 7 19.5v-15Z" />
    </svg>
  ),
  refresh: (p: IconProps) => (
    <svg viewBox="0 0 24 24" className={p.className ?? base} fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M20 12a8 8 0 1 1-2.4-5.7M20 4v4h-4" />
    </svg>
  ),
  dice: (p: IconProps) => (
    <svg viewBox="0 0 24 24" className={p.className ?? base} fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="4" y="4" width="16" height="16" rx="2" />
      <circle cx="9" cy="9" r="1.2" fill="currentColor" />
      <circle cx="15" cy="15" r="1.2" fill="currentColor" />
      <circle cx="15" cy="9" r="1.2" fill="currentColor" />
      <circle cx="9" cy="15" r="1.2" fill="currentColor" />
    </svg>
  ),
  trash: (p: IconProps) => (
    <svg viewBox="0 0 24 24" className={p.className ?? base} fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M4 7h16M9 7V5h6v2M6.5 7l.8 13h9.4l.8-13M10.5 11v5M13.5 11v5" />
    </svg>
  ),
  check: (p: IconProps) => (
    <svg viewBox="0 0 24 24" className={p.className ?? base} fill="none" stroke="currentColor" strokeWidth="2">
      <path d="m5 12.5 4.5 4.5L19 7" />
    </svg>
  ),
  close: (p: IconProps) => (
    <svg viewBox="0 0 24 24" className={p.className ?? base} fill="none" stroke="currentColor" strokeWidth="1.7">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  ),
  heart: (p: IconProps) => (
    <svg viewBox="0 0 24 24" className={p.className ?? base} fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M12 20s-7-4.4-7-9.2A4 4 0 0 1 12 7.6 4 4 0 0 1 19 10.8C19 15.6 12 20 12 20Z" />
    </svg>
  ),
  copy: (p: IconProps) => (
    <svg viewBox="0 0 24 24" className={p.className ?? base} fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M15 5.5A1.5 1.5 0 0 0 13.5 4H6a2 2 0 0 0-2 2v7.5A1.5 1.5 0 0 0 5.5 15" />
    </svg>
  ),
  grid: (p: IconProps) => (
    <svg viewBox="0 0 24 24" className={p.className ?? base} fill="currentColor">
      <rect x="4" y="4" width="7" height="7" rx="1.5" />
      <rect x="13" y="4" width="7" height="7" rx="1.5" />
      <rect x="4" y="13" width="7" height="7" rx="1.5" />
      <rect x="13" y="13" width="7" height="7" rx="1.5" />
    </svg>
  ),
  list: (p: IconProps) => (
    <svg viewBox="0 0 24 24" className={p.className ?? base} fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  ),
  chevron: (p: IconProps) => (
    <svg viewBox="0 0 24 24" className={p.className ?? base} fill="none" stroke="currentColor" strokeWidth="1.8">
      <path d="m7 10 5 5 5-5" />
    </svg>
  ),
  sparkle: (p: IconProps) => (
    <svg viewBox="0 0 24 24" className={p.className ?? base} fill="currentColor">
      <path d="M12 3.5 13.6 9 19 10.6 13.6 12.2 12 17.7 10.4 12.2 5 10.6 10.4 9 12 3.5Z" />
      <path d="M18.5 15.5l.7 1.9 1.9.7-1.9.7-.7 1.9-.7-1.9-1.9-.7 1.9-.7.7-1.9Z" />
    </svg>
  ),
  image: (p: IconProps) => (
    <svg viewBox="0 0 24 24" className={p.className ?? base} fill="none" stroke="currentColor" strokeWidth="1.5">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <circle cx="8.5" cy="10" r="1.5" />
      <path d="m4 17 5-5 4.5 4.5L16 14l4 4" />
    </svg>
  ),
  info: (p: IconProps) => (
    <svg viewBox="0 0 24 24" className={p.className ?? base} fill="none" stroke="currentColor" strokeWidth="1.6">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </svg>
  ),
};

/* ------------------------------------------------------------ primitives */

export function Engraved({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <span className={`engraved ${className}`}>{children}</span>;
}

export function Readout({
  label,
  children,
  tone = "amber",
  className = "",
}: {
  label: string;
  children: ReactNode;
  tone?: "amber" | "phosphor" | "alarm" | "mute";
  className?: string;
}) {
  const color =
    tone === "phosphor"
      ? "text-phosphor"
      : tone === "alarm"
        ? "text-alarm"
        : tone === "mute"
          ? "text-mute"
          : "text-amber-light";
  return (
    <div className={className}>
      <Engraved className="block">{label}</Engraved>
      <div className="recess mt-1.5 rounded-[3px] px-2.5 py-1.5">
        <span className={`font-mono tabular text-[15px] leading-none ${color}`}>
          {children}
        </span>
      </div>
    </div>
  );
}

export function Seg<T extends string | number>({
  label,
  value,
  options,
  onChange,
  hint,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; sub?: string }[];
  onChange: (v: T) => void;
  hint?: string;
}) {
  return (
    <div className="min-w-[178px] shrink-0">
      <div className="flex items-baseline justify-between gap-3">
        <Engraved>{label}</Engraved>
        {hint && (
          <span className="font-mono text-[10px] text-mute-dim">{hint}</span>
        )}
      </div>
      <div className="recess mt-1.5 flex rounded-[3px] p-[3px]">
        {options.map((o) => {
          const on = o.value === value;
          return (
            <button
              key={String(o.value)}
              type="button"
              onClick={() => onChange(o.value)}
              className={`flex-1 rounded-[2px] px-2.5 py-1.5 text-center transition-colors duration-150 ${
                on
                  ? "bg-ink-700 text-amber-light shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
                  : "text-mute hover:text-[#d7dade]"
              }`}
            >
              <span className="font-mono tabular text-[11px] tracking-wide">
                {o.label}
              </span>
              {o.sub && (
                <span className="block text-[9px] tracking-[0.12em] text-mute-dim uppercase">
                  {o.sub}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function Knob({
  label,
  value,
  min,
  max,
  step = 1,
  unit = "",
  onChange,
  hint,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
  hint?: string;
}) {
  return (
    <div className="min-w-[184px] shrink-0">
      <div className="flex items-baseline justify-between gap-3">
        <Engraved>{label}</Engraved>
        <span className="font-mono tabular text-[11px] text-amber-light">
          {value}
          <span className="text-mute-dim">{unit}</span>
        </span>
      </div>
      <input
        type="range"
        className="slider mt-1"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      {hint && (
        <span className="-mt-1 block font-mono text-[10px] text-mute-dim">
          {hint}
        </span>
      )}
    </div>
  );
}

export function Switch({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  hint?: string;
}) {
  return (
    <div className="min-w-[178px] shrink-0">
      <div className="flex items-center justify-between gap-3">
        <Engraved>{label}</Engraved>
        <button
          type="button"
          role="switch"
          aria-checked={checked}
          aria-label={label}
          onClick={() => onChange(!checked)}
          className={`recess relative h-[20px] w-[38px] rounded-[3px] transition-colors ${
            checked ? "!bg-[#2a1f0c]" : ""
          }`}
        >
          <span
            className={`absolute top-[2px] h-[14px] w-[16px] rounded-[2px] border transition-all duration-150 ${
              checked
                ? "left-[19px] border-amber-dark bg-amber shadow-[0_0_8px_rgba(240,160,44,0.55)]"
                : "left-[2px] border-ink-600 bg-[#2a2f36]"
            }`}
          />
        </button>
      </div>
      {hint && (
        <span className="mt-1 block font-mono text-[10px] text-mute-dim">
          {hint}
        </span>
      )}
    </div>
  );
}

export function Meter({
  name,
  note,
  before,
  after,
  delay = 0,
}: {
  name: string;
  note: string;
  before?: number;
  after?: number;
  delay?: number;
}) {
  const has = typeof before === "number" && typeof after === "number";
  const pass = has && (after as number) <= 20;
  return (
    <div className="border-b border-ink-750 px-4 py-3">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-semibold tracking-tight text-[#e7e9ec]">
          {name}
        </span>
        <span className="font-mono text-[10px] text-mute-dim">{note}</span>
      </div>
      <div className="mt-2 flex items-center gap-3">
        <div className="recess relative h-[7px] flex-1 overflow-hidden rounded-[2px]">
          <div
            className="absolute inset-y-0 left-0 bg-alarm/25"
            style={{
              width: has ? `${before}%` : "0%",
              transition: "width 700ms cubic-bezier(0.16,1,0.3,1)",
              transitionDelay: `${delay}ms`,
            }}
          />
          <div
            className="absolute inset-y-0 left-0"
            style={{
              width: has ? `${after}%` : "0%",
              background: pass ? "#6fe39a" : "#f0a02c",
              boxShadow: has ? `0 0 10px ${pass ? "#6fe39a" : "#f0a02c"}55` : "none",
              transition: "width 700ms cubic-bezier(0.16,1,0.3,1)",
              transitionDelay: `${delay}ms`,
            }}
          />
        </div>
        <span className="w-[74px] shrink-0 text-right font-mono tabular text-[11px]">
          {has ? (
            <>
              <span className="text-mute-dim line-through">{before}</span>
              <span className="text-mute-dim"> → </span>
              <span className={pass ? "text-phosphor" : "text-amber-light"}>
                {after}
              </span>
            </>
          ) : (
            <span className="text-mute-dim">—</span>
          )}
        </span>
      </div>
    </div>
  );
}

export function StatusDot({
  state,
}: {
  state: "idle" | "busy" | "error";
}) {
  const c =
    state === "busy" ? "bg-amber" : state === "error" ? "bg-alarm" : "bg-phosphor";
  return (
    <span
      className={`inline-block h-[7px] w-[7px] rounded-full ${c} ${
        state === "busy" ? "blink" : ""
      }`}
      style={{ boxShadow: `0 0 8px currentColor` }}
    />
  );
}
