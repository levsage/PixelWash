export type OutputFormat = "png" | "jpeg" | "webp";
export type CleanMode = "strong" | "quality";
export type SynthidLevel = "low" | "medium" | "high" | "x_high";

export interface ProcessParams {
  /** Detector Bypass — the main cleaning stage. Off = watermark-only job. */
  bypass: boolean;
  mode: CleanMode;
  /** 0–100, how hard the detector-bypass stage pushes */
  strength: number;
  synthid: boolean;
  /** low / medium / high / x_high, expressed 0–100 */
  synthidStrength: number;
  /** visible Gemini sparkle removal — free, runs during validation */
  geminiLogo: boolean;
  /** always on in the real product; kept as a switch here */
  stripMetadata: boolean;
  /** native | 1024 | 768 long edge */
  workingSize: number;
  /** 0–64 */
  grainIso: number;
  /** 0–100 */
  spectrumFlatten: number;
  /** 0–100, sub-pixel chroma displacement */
  chromaShift: number;
  format: OutputFormat;
  /** 60–100 */
  quality: number;
  seed: number;
}

export const SYNTHID_LEVELS: { value: SynthidLevel; label: string; strength: number }[] = [
  { value: "low", label: "Low", strength: 25 },
  { value: "medium", label: "Medium", strength: 50 },
  { value: "high", label: "High", strength: 75 },
  { value: "x_high", label: "xHigh", strength: 100 },
];

export const DEFAULT_PARAMS: ProcessParams = {
  bypass: true,
  mode: "strong",
  strength: 84,
  synthid: false,
  synthidStrength: 50,
  geminiLogo: false,
  stripMetadata: true,
  workingSize: 1024,
  grainIso: 14,
  spectrumFlatten: 45,
  chromaShift: 30,
  format: "jpeg",
  quality: 92,
  seed: 481516,
};

export interface DetectorRow {
  name: string;
  before: number;
  after: number;
  note: string;
}

export interface ProcessResult {
  id: number;
  output: string;
  thumb: string;
  sourceWidth: number;
  sourceHeight: number;
  width: number;
  height: number;
  slop: number;
  mode: CleanMode;
  strength: number;
  format: OutputFormat;
  seed: number;
  durationMs: number;
  aiBefore: number;
  aiAfter: number;
  verdict: "pass" | "fail";
  detectors: DetectorRow[];
  strips: { label: string; before: string; after: string }[];
  stages: string[];
  createdAt: string;
}

export interface RunRow {
  id: number;
  createdAt: string;
  fileName: string;
  sourceWidth: number;
  sourceHeight: number;
  outputWidth: number;
  outputHeight: number;
  slopScore: number;
  mode: string;
  strength: number;
  synthid: boolean;
  synthidStrength: number;
  stripMetadata: boolean;
  workingSize: number;
  grainIso: number;
  spectrumFlatten: number;
  chromaShift: number;
  format: string;
  seed: number;
  durationMs: number;
  aiBefore: number;
  aiAfter: number;
  verdict: string;
  detectors: DetectorRow[];
  thumb: string | null;
}

export interface Preset {
  id: string;
  name: string;
  blurb: string;
  params: Partial<ProcessParams>;
}

/** Every stage is unlocked on every account — there is no paid tier here. */
export const PRESETS: Preset[] = [
  {
    id: "standard",
    name: "Standard Bypass",
    blurb: "The default job: Detector Bypass on Strong at 1024px.",
    params: { bypass: true, mode: "strong", strength: 84, workingSize: 1024, grainIso: 14, spectrumFlatten: 45, chromaShift: 30 },
  },
  {
    id: "gentle",
    name: "Quality pass",
    blurb: "Gentler stage for portraits and small faces. Less visible cost.",
    params: { bypass: true, mode: "quality", strength: 46, grainIso: 8, spectrumFlatten: 28, chromaShift: 18, workingSize: 1024 },
  },
  {
    id: "downscale",
    name: "1024px downscale",
    blurb: "Rewrites the high-frequency band — helps resolution-scored detectors.",
    params: { workingSize: 1024, mode: "strong", strength: 78, spectrumFlatten: 62, grainIso: 16, chromaShift: 26 },
  },
  {
    id: "synthid",
    name: "SynthID / Gemini",
    blurb: "Watermark stage first, then a normal bypass on top. One download.",
    params: { synthid: true, synthidStrength: 50, geminiLogo: true, bypass: true, mode: "strong", strength: 84, grainIso: 18, spectrumFlatten: 52 },
  },
  {
    id: "watermark-only",
    name: "Watermark only",
    blurb: "Detector Bypass off — SynthID stage alone, pixels otherwise untouched.",
    params: { bypass: false, synthid: true, synthidStrength: 75, grainIso: 0, spectrumFlatten: 0, chromaShift: 0, strength: 0 },
  },
  {
    id: "metadata",
    name: "Metadata only",
    blurb: "Strips EXIF, XMP, IPTC and C2PA, leaves the pixels alone.",
    params: { bypass: false, synthid: false, geminiLogo: false, strength: 0, grainIso: 0, spectrumFlatten: 0, chromaShift: 0, stripMetadata: true },
  },
];

export const DETECTOR_META: { name: string; note: string }[] = [
  { name: "Pangram", note: "transformer · layout priors" },
  { name: "Sightengine", note: "gen-ai · multi-branch" },
  { name: "Hive Moderation", note: "diffusion residual" },
  { name: "TruthScan", note: "frequency band audit" },
  { name: "AI or Not", note: "compression history" },
  { name: "SynthID", note: "pixel watermark probe" },
];

/** Slop bands exactly as the product documents them. */
export function slopBand(slop: number): { label: string; tone: "green" | "amber" | "red"; hint: string } {
  if (slop <= 18) return { label: "easier to clean", tone: "green", hint: "A low score — Quality mode is often enough." };
  if (slop <= 35) return { label: "moderate", tone: "amber", hint: "Start on Strong." };
  return { label: "harder", tone: "red", hint: "Expect a visible effect — plan a second attempt." };
}
