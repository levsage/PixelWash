import {
  boolean,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
} from "drizzle-orm/pg-core";

export type DetectorRow = {
  name: string;
  before: number;
  after: number;
  note: string;
};

export const runs = pgTable("runs", {
  id: serial("id").primaryKey(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  fileName: text("file_name").notNull(),
  sourceWidth: integer("source_width").notNull(),
  sourceHeight: integer("source_height").notNull(),
  outputWidth: integer("output_width").notNull(),
  outputHeight: integer("output_height").notNull(),
  slopScore: integer("slop_score").notNull(),
  mode: text("mode").notNull(),
  strength: integer("strength").notNull(),
  synthid: boolean("synth_id").notNull().default(false),
  synthidStrength: integer("synth_id_strength").notNull().default(0),
  stripMetadata: boolean("strip_metadata").notNull().default(true),
  workingSize: integer("working_size").notNull(),
  grainIso: integer("grain_iso").notNull(),
  spectrumFlatten: integer("spectrum_flatten").notNull(),
  chromaShift: integer("chroma_shift").notNull(),
  format: text("format").notNull(),
  seed: integer("seed").notNull(),
  durationMs: integer("duration_ms").notNull(),
  aiBefore: real("ai_before").notNull(),
  aiAfter: real("ai_after").notNull(),
  verdict: text("verdict").notNull(),
  detectors: jsonb("detectors").$type<DetectorRow[]>().notNull(),
  thumb: text("thumb"),
});
