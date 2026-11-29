import { loadContentOrThrow } from "@scaling-law/sim";
import { baseContentFiles } from "../content.js";

/** The prototype reads content on the UI thread too, for names and the planner preview. */
export const content = loadContentOrThrow(baseContentFiles);
