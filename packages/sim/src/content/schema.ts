import { z } from "zod";

/**
 * Schemas for every content file under data/. One file per content type, each
 * holding an array of tables named after the type (for example [[technique]]).
 * The same schemas validate base content and mods.
 *
 * Numbers marked "placeholder" are proposals for balancing, not final values.
 */

const id = z
  .string()
  .regex(/^[a-z][a-z0-9_]*$/, "ids use lower_snake_case and start with a letter");
const year = z.number().int().min(1900).max(2100);
const share = z.number().min(0).max(1);

export const TECHNIQUE_FIELDS = [
  "architecture",
  "optimization",
  "data",
  "post_training",
  "inference",
  "safety",
  "systems",
] as const;

export const SPECIALIZATIONS = [
  "pretraining",
  "post_training",
  "evals",
  "interpretability",
  "multimodal",
  "inference",
  "data",
  "systems",
] as const;

export const techniqueSchema = z
  .object({
    id,
    name: z.string().min(1),
    field: z.enum(TECHNIQUE_FIELDS),
    /** Year it goes public at the latest in Historical mode (the field clock). */
    field_year: year,
    /** Research points. Placeholder. */
    research_cost: z.number().int().positive(),
    prerequisites: z.array(id).default([]),
    specialization: z.enum(SPECIALIZATIONS),
    publishable: z.boolean().default(true),
    /** Player-facing summary of what it unlocks. */
    unlocks: z.string().min(1),
    /** Multiplier on effective compute, split evenly between effective N and D. Placeholder. */
    compute_multiplier: z.number().positive().default(1),
    /** Multiplier on effective N only (mixture of experts). Placeholder. */
    params_multiplier: z.number().positive().default(1),
    /** Multiplier on effective D only (data techniques). Placeholder. */
    data_multiplier: z.number().positive().default(1),
  })
  .strict();

export const chipSchema = z
  .object({
    id,
    name: z.string().min(1),
    year,
    /** Dense training throughput, teraFLOP/s. Placeholder. */
    tflops: z.number().positive(),
    memory_gb: z.number().positive(),
    watts: z.number().positive(),
    /** Price per chip in whole dollars. Placeholder. */
    price: z.number().int().positive(),
    interconnect: z.enum(["pcie", "fast_link", "rack_scale"]),
    cooling: z.enum(["air", "liquid"]),
    notes: z.string().default(""),
  })
  .strict();

export const capabilitySchema = z
  .object({
    id,
    name: z.string().min(1),
    /**
     * Quality score the model must reach (gate G0, ADR 0010). A floor only:
     * late capabilities are mostly gated by techniques and data. Placeholder.
     */
    min_quality: z.number().min(0).optional(),
    required_techniques: z.array(id).default([]),
    required_data: z.array(id).default([]),
    required_capabilities: z.array(id).default([]),
    submarkets: z
      .object({ consumers: share, developers: share, enterprise: share })
      .strict(),
    speculative: z.boolean().default(false),
  })
  .strict();

export const dataSourceSchema = z
  .object({
    id,
    name: z.string().min(1),
    /** Available tokens. Placeholder. */
    tokens: z.number().positive(),
    quality: share,
    /** Dollars per million tokens. Placeholder. */
    cost_per_million_tokens: z.number().min(0),
    legal_risk: share,
    /** Technique that must be known before this source can be used. */
    unlock_technique: id.optional(),
    /** Which kind of run may use this source (GDD section 9 phases). */
    stage: z.enum(["pretraining", "post_training"]),
  })
  .strict();

export const traitSchema = z
  .object({
    id,
    name: z.string().min(1),
    kind: z.enum(["positive", "negative", "neutral"]),
    description: z.string().min(1),
    clashes_with: z.array(id).default([]),
  })
  .strict();

export const rivalSchema = z
  .object({
    id,
    name: z.string().min(1),
    description: z.string().min(1),
    /** Earliest year this archetype can appear. */
    start_year: year,
    weights: z
      .object({ compute: share, research: share, product: share, openness: share })
      .strict(),
  })
  .strict();

export const eraSchema = z
  .object({
    id,
    name: z.string().min(1),
    start_year: year,
    end_year: year,
    /** How many in-game days one calendar month lasts (GDD section 5). */
    game_days_per_month: z.number().positive().max(4),
  })
  .strict();

export const frontierSchema = z
  .object({
    id,
    year,
    /** FLOPs of the largest language-model training run that year (as of July). Placeholder. */
    training_flops: z.number().positive(),
  })
  .strict();

export const namesSchema = z
  .object({
    first: z.array(z.string().min(1)).min(1),
    last: z.array(z.string().min(1)).min(1),
    /** Fictional lab names for rivals. */
    labs: z.array(z.string().min(1)).default([]),
  })
  .strict();

export type Technique = z.infer<typeof techniqueSchema>;
export type Chip = z.infer<typeof chipSchema>;
export type Capability = z.infer<typeof capabilitySchema>;
export type DataSource = z.infer<typeof dataSourceSchema>;
export type Trait = z.infer<typeof traitSchema>;
export type Rival = z.infer<typeof rivalSchema>;
export type Era = z.infer<typeof eraSchema>;
export type FrontierPoint = z.infer<typeof frontierSchema>;
export type Names = z.infer<typeof namesSchema>;

/** Content files keyed by file name. `key` is the table name inside the file. */
export const CONTENT_FILES = {
  "techniques.toml": { key: "technique", list: true, schema: techniqueSchema },
  "chips.toml": { key: "chip", list: true, schema: chipSchema },
  "capabilities.toml": { key: "capability", list: true, schema: capabilitySchema },
  "data_sources.toml": { key: "data_source", list: true, schema: dataSourceSchema },
  "traits.toml": { key: "trait", list: true, schema: traitSchema },
  "rivals.toml": { key: "rival", list: true, schema: rivalSchema },
  "eras.toml": { key: "era", list: true, schema: eraSchema },
  "frontier.toml": { key: "frontier", list: true, schema: frontierSchema },
  "names.toml": { key: "names", list: false, schema: namesSchema },
} as const;

export type ContentFileName = keyof typeof CONTENT_FILES;

export interface Content {
  techniques: Technique[];
  chips: Chip[];
  capabilities: Capability[];
  dataSources: DataSource[];
  traits: Trait[];
  rivals: Rival[];
  eras: Era[];
  /** Sorted by year. */
  frontier: FrontierPoint[];
  names: Names;
}
