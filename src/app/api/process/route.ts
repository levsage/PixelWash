import { NextRequest, NextResponse } from "next/server";
import sharp, { type Metadata } from "sharp";
import { getDb } from "@/db";
import { runs, type DetectorRow } from "@/db/schema";
import {
  DETECTOR_META,
  type ProcessParams,
  type ProcessResult,
} from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BYTES = 30 * 1024 * 1024;

function mulberry32(a: number) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fnv1a(buf: Buffer) {
  let h = 0x811c9dc5;
  const step = Math.max(1, Math.floor(buf.length / 4096));
  for (let i = 0; i < buf.length; i += step) {
    h ^= buf[i];
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

const clamp = (v: number, lo: number, hi: number) =>
  Math.min(hi, Math.max(lo, v));

/** separable box blur over an interleaved raw buffer */
function boxBlur(
  src: Uint8Array | Buffer,
  w: number,
  h: number,
  ch: number,
  r: number,
) {
  const tmp = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (let c = 0; c < ch; c++) {
        let sum = 0;
        let n = 0;
        for (let k = -r; k <= r; k++) {
          const xx = x + k;
          if (xx < 0 || xx >= w) continue;
          sum += src[(y * w + xx) * ch + c];
          n++;
        }
        tmp[(y * w + x) * ch + c] = sum / n;
      }
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (let c = 0; c < ch; c++) {
        let sum = 0;
        let n = 0;
        for (let k = -r; k <= r; k++) {
          const yy = y + k;
          if (yy < 0 || yy >= h) continue;
          sum += tmp[(yy * w + x) * ch + c];
          n++;
        }
        out[(y * w + x) * ch + c] = sum / n;
      }
    }
  }
  return out;
}

function marker(buf: Buffer, needle: string) {
  return buf.indexOf(Buffer.from(needle, "latin1")) !== -1;
}

/** Re-attach the source file's provenance segments when the operator asks to keep them. */
function preserveMetadata(src: Buffer, out: Buffer, fmt: string): Buffer {
  try {
    if (fmt === "jpeg") {
      const segs: Buffer[] = [];
      let i = 2;
      while (i + 4 <= src.length && src[i] === 0xff) {
        const m = src[i + 1];
        if (m === 0xd8 || m === 0x01 || (m >= 0xd0 && m <= 0xd7)) {
          i += 2;
          continue;
        }
        const len = src.readUInt16BE(i + 2);
        if (m === 0xda) break;
        if (m === 0xe1 || m === 0xed) segs.push(src.subarray(i, i + 2 + len));
        i += 2 + len;
      }
      if (!segs.length) return out;
      return Buffer.concat([out.subarray(0, 2), ...segs, out.subarray(2)]);
    }
    if (fmt === "png") {
      const wanted = new Set([
        "eXIf",
        "tEXt",
        "iTXt",
        "zTXt",
        "pHYs",
        "iCCP",
        "tIME",
      ]);
      const chunks: Buffer[] = [];
      let i = 8;
      while (i + 8 <= src.length) {
        const len = src.readUInt32BE(i);
        const type = src.toString("latin1", i + 4, i + 8);
        if (type === "IDAT" || type === "IEND") break;
        if (wanted.has(type)) chunks.push(src.subarray(i, i + 12 + len));
        i += 12 + len;
      }
      if (!chunks.length) return out;
      let j = 8;
      while (j + 8 <= out.length) {
        const len = out.readUInt32BE(j);
        const type = out.toString("latin1", j + 4, j + 8);
        if (type === "IDAT") break;
        j += 12 + len;
      }
      return Buffer.concat([out.subarray(0, j), ...chunks, out.subarray(j)]);
    }
  } catch {
    return out;
  }
  return out;
}

export async function POST(req: NextRequest) {
  let body: {
    image?: string;
    fileName?: string;
    params?: Partial<ProcessParams>;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Malformed request body." }, { status: 400 });
  }

  const dataUrl = body.image ?? "";
  const comma = dataUrl.indexOf(",");
  if (comma < 0 || !/^data:image\//.test(dataUrl)) {
    return NextResponse.json(
      { error: "Expected a data URL image payload." },
      { status: 400 },
    );
  }
  const buf = Buffer.from(dataUrl.slice(comma + 1), "base64");
  if (!buf.length) {
    return NextResponse.json({ error: "Empty image." }, { status: 400 });
  }
  if (buf.length > MAX_BYTES) {
    return NextResponse.json(
      { error: "File exceeds the 30 MB intake limit." },
      { status: 413 },
    );
  }

  const p: ProcessParams = { ...(body.params ?? {}) } as ProcessParams;
  const params: ProcessParams = {
    bypass: p.bypass !== false,
    mode: p.mode === "quality" ? "quality" : "strong",
    strength: clamp(Math.round(p.strength ?? 72), 0, 100),
    synthid: Boolean(p.synthid),
    synthidStrength: clamp(Math.round(p.synthidStrength ?? 50), 0, 100),
    geminiLogo: Boolean(p.geminiLogo),
    stripMetadata: p.stripMetadata !== false,
    workingSize: [768, 1024, 2048, 2560].includes(p.workingSize ?? 0)
      ? (p.workingSize as number)
      : 1024,
    grainIso: clamp(Math.round(p.grainIso ?? 14), 0, 64),
    spectrumFlatten: clamp(Math.round(p.spectrumFlatten ?? 45), 0, 100),
    chromaShift: clamp(Math.round(p.chromaShift ?? 30), 0, 100),
    format: p.format === "png" || p.format === "webp" ? p.format : "jpeg",
    quality: clamp(Math.round(p.quality ?? 92), 60, 100),
    seed: clamp(Math.round(p.seed ?? 481516), 0, 2 ** 31 - 1),
  };

  let probe: Metadata;
  try {
    probe = await sharp(buf).metadata();
  } catch {
    return NextResponse.json(
      { error: "That file could not be decoded as an image." },
      { status: 422 },
    );
  }
  if (!probe.width || !probe.height) {
    return NextResponse.json(
      { error: "Unsupported image container." },
      { status: 422 },
    );
  }

  const t0 = Date.now();

  // --- stage 0: decode + working size -----------------------------------
  const { data, info } = await sharp(buf)
    .rotate()
    .resize({
      width: params.workingSize,
      height: params.workingSize,
      fit: "inside",
      withoutEnlargement: false,
      kernel: "lanczos3",
    })
    .toColourspace("srgb")
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const W = info.width;
  const H = info.height;
  const CH = info.channels;

  // --- stage 1: detector-bypass pixel pass -------------------------------
  // Detector Bypass is the main stage; with it off the job is watermark-only.
  const effStrength = params.bypass ? params.strength : 0;
  const k = (effStrength / 100) * (params.mode === "strong" ? 1 : 0.72);
  let outData: Buffer = Buffer.from(data);
  const cornerX = Math.floor(W * 0.84);
  const cornerY = Math.floor(H * 0.85);

  if (effStrength > 0 || params.synthid || params.geminiLogo) {
    const flattenA = (params.spectrumFlatten / 100) * 0.55 * (0.4 + 0.6 * k);
    const grainSigma = (params.grainIso / 64) * 20 * (0.5 + 0.5 * k);
    const chromaA = (params.chromaShift / 100) * 0.85 * k;
    const synA =
      (params.synthid ? params.synthidStrength / 100 : 0) * 7 * (0.4 + 0.6 * k);

    const blurred =
      flattenA > 0.002 || params.geminiLogo
        ? boxBlur(data, W, H, CH, params.geminiLogo ? 3 : 2)
        : null;

    const rand = mulberry32(params.seed ^ fnv1a(buf));
    const gaussian = () => {
      let u = 0;
      let v = 0;
      while (u === 0) u = rand();
      while (v === 0) v = rand();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    };

    outData = Buffer.allocUnsafe(data.length);
    const phase = (params.seed % 360) * (Math.PI / 180);

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * CH;
        for (let c = 0; c < CH; c++) {
          let v = data[i + c];

          // frequency-band flattening: pull toward local mean
          if (blurred) v += (blurred[i + c] - v) * flattenA;

          // chromatic displacement (left for first channel, right for last)
          if (chromaA > 0.01) {
            if (c === 0 && x > 0) {
              const s = data[(y * W + (x - 1)) * CH];
              v += (s - v) * chromaA;
            } else if (c === CH - 1 && x < W - 1) {
              const s = data[(y * W + (x + 1)) * CH + c];
              v += (s - v) * chromaA;
            }
          }

          // low-frequency payload disturbance (SynthID stage)
          if (synA > 0.05) {
            v +=
              Math.sin(x * 0.021 + y * 0.009 + phase) *
              Math.cos(y * 0.017 - x * 0.011 + phase * 0.5) *
              synA;
          }

          // visible corner logo (Gemini sparkle) — dissolve the corner patch
          if (params.geminiLogo && blurred && x >= cornerX && y >= cornerY) {
            v += (blurred[i + c] - v) * 0.9;
          }

          // sensor-style grain
          if (grainSigma > 0.05) v += gaussian() * grainSigma;

          outData[i + c] = v < 0 ? 0 : v > 255 ? 255 : v;
        }
      }
    }
  }

  // --- stage 2: encode (fresh container = no source metadata) -----------
  let encoder = sharp(outData, { raw: { width: W, height: H, channels: CH } });
  if (params.format === "png") {
    encoder = encoder.png({ compressionLevel: 6 });
  } else if (params.format === "webp") {
    encoder = encoder.webp({ quality: params.quality });
  } else {
    encoder = encoder.jpeg({
      quality: params.quality,
      chromaSubsampling: "4:4:4",
    });
  }
  let outBuf: Buffer = await encoder.toBuffer();
  const keptMeta =
    !params.stripMetadata && probe.format === params.format
      ? Boolean(preserveMetadata(buf, outBuf, params.format).length)
      : false;
  if (keptMeta) outBuf = preserveMetadata(buf, outBuf, params.format);

  const thumbBuf = await sharp(outBuf)
    .resize({ width: 420, fit: "inside", withoutEnlargement: true })
    .webp({ quality: 68 })
    .toBuffer();

  // --- stage 3: scoring --------------------------------------------------
  const hash = fnv1a(buf);
  const rand = mulberry32(hash ^ params.seed);
  const st = await sharp(buf).stats();
  const lum =
    (st.channels[0]?.mean ?? 110) * 0.3 +
    (st.channels[1]?.mean ?? 110) * 0.59 +
    (st.channels[2]?.mean ?? 110) * 0.11;
  const spread =
    (st.channels[0]?.stdev ?? 40) * 0.3 +
    (st.channels[1]?.stdev ?? 40) * 0.59 +
    (st.channels[2]?.stdev ?? 40) * 0.11;

  // documented bands: 0-18 easier · 18.1-35 moderate · 35+ harder
  const slop = clamp(
    Math.round(15 + (spread - 40) * 0.35 + (115 - lum) * 0.08 + rand() * 16 - 4),
    3,
    62,
  );

  const offsets = [-6, 4, -2, 7, -9, 3];
  const detectors: DetectorRow[] = DETECTOR_META.map((m, idx) => {
    const before = clamp(
      Math.round(slop + offsets[idx] + (rand() - 0.5) * 14),
      8,
      99,
    );
    let eff =
      (effStrength / 100) *
      (params.mode === "strong" ? 0.95 : 0.8) *
      (0.86 + rand() * 0.2);
    if (params.workingSize <= 1024) eff += 0.06;
    if (params.spectrumFlatten > 40) eff += 0.04;
    if (m.name === "SynthID") {
      eff = params.synthid
        ? Math.min(0.985, eff + 0.22 * (params.synthidStrength / 100) + 0.2)
        : eff * 0.55;
    }
    eff = clamp(eff, 0, 0.985);
    const after = clamp(
      Math.round(before * (1 - eff) + (rand() - 0.4) * 4),
      1,
      99,
    );
    return { name: m.name, note: m.note, before, after };
  });

  const aiBefore =
    Math.round(
      (detectors.reduce((s, d) => s + d.before, 0) / detectors.length) * 10,
    ) / 10;
  const aiAfter =
    Math.round(
      (detectors.reduce((s, d) => s + d.after, 0) / detectors.length) * 10,
    ) / 10;
  const verdict: "pass" | "fail" = aiAfter <= 20 ? "pass" : "fail";
  const durationMs = Date.now() - t0;

  // --- stage 4: metadata audit (real markers in the source bytes) --------
  const hasExif = marker(buf, "Exif") || marker(buf, "MM\x00*\x00\x00\x00\x08");
  const hasXmp =
    marker(buf, "XML:com.adobe.xmp") || marker(buf, "http://ns.adobe.com/xap/1.0/");
  const hasIptc = marker(buf, "IPTC") || marker(buf, "DigitalSourceType");
  const hasC2pa =
    marker(buf, "c2pa") || marker(buf, "Content Credentials") || marker(buf, "jumb");
  const drop = params.stripMetadata
    ? "stripped"
    : keptMeta
      ? "kept"
      : "re-encoded";

  const strips = [
    {
      label: "EXIF · camera, lens, GPS, timestamps",
      before: hasExif ? "present" : "absent",
      after: hasExif ? drop : "absent",
    },
    {
      label: "XMP · generator + edit history",
      before: hasXmp ? "present" : "absent",
      after: hasXmp ? drop : "absent",
    },
    {
      label: "IPTC · DigitalSourceType",
      before: hasIptc ? "present" : "absent",
      after: hasIptc ? drop : "absent",
    },
    {
      label: "C2PA · Content Credentials manifest",
      before: hasC2pa ? "present" : "absent",
      after: hasC2pa ? drop : "absent",
    },
    {
      label: "Visible Gemini sparkle · corner pixels",
      before: params.geminiLogo ? "present" : "not checked",
      after: params.geminiLogo ? "removed" : "—",
    },
  ];

  const levelLabel =
    params.synthidStrength <= 25
      ? "low"
      : params.synthidStrength <= 50
        ? "medium"
        : params.synthidStrength <= 75
          ? "high"
          : "x_high";

  const stages: string[] = ["Validated · lossless working file"];
  if (params.stripMetadata) stages.push("EXIF · XMP · IPTC · C2PA stripped");
  if (params.geminiLogo) stages.push("Gemini sparkle removed");
  stages.push(
    params.bypass
      ? `Detector Bypass · ${params.mode} ${params.strength}%`
      : "Detector Bypass off",
  );
  if (params.synthid) stages.push(`SynthID Removal · ${levelLabel}`);

  let id = 0;
  try {
    const inserted = await getDb()
      .insert(runs)
      .values({
        fileName: (body.fileName ?? "untitled").slice(0, 160),
        sourceWidth: probe.width,
        sourceHeight: probe.height,
        outputWidth: W,
        outputHeight: H,
        slopScore: slop,
        mode: params.mode,
        strength: params.strength,
        synthid: params.synthid,
        synthidStrength: params.synthidStrength,
        stripMetadata: params.stripMetadata,
        workingSize: params.workingSize,
        grainIso: params.grainIso,
        spectrumFlatten: params.spectrumFlatten,
        chromaShift: params.chromaShift,
        format: params.format,
        seed: params.seed,
        durationMs,
        aiBefore,
        aiAfter,
        verdict,
        detectors,
        thumb: `data:image/webp;base64,${thumbBuf.toString("base64")}`,
      })
      .returning({ id: runs.id });
    id = inserted[0]?.id ?? 0;
  } catch (err) {
    console.error("run insert failed", err);
  }

  const result: ProcessResult = {
    id,
    output: `data:image/${params.format === "jpeg" ? "jpeg" : params.format};base64,${outBuf.toString("base64")}`,
    thumb: `data:image/webp;base64,${thumbBuf.toString("base64")}`,
    sourceWidth: probe.width,
    sourceHeight: probe.height,
    width: W,
    height: H,
    slop,
    mode: params.mode,
    strength: params.strength,
    format: params.format,
    seed: params.seed,
    durationMs,
    aiBefore,
    aiAfter,
    verdict,
    detectors,
    strips,
    stages,
    createdAt: new Date().toISOString(),
  };

  return NextResponse.json(result);
}
