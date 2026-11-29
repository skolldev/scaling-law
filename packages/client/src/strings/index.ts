import { en } from "./en.js";
import { createTranslator, type Translate } from "./translate.js";

/**
 * The game's string lookup. English is the base table; translations will be
 * partial tables over the same keys, falling back to English (ADR 0016).
 */
export type StringKey = keyof typeof en;
export type { Vars } from "./translate.js";

export const t: Translate<StringKey> = createTranslator<StringKey>(en, "en");
