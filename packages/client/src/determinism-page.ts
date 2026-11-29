import { determinismReport, loadContentOrThrow, type DeterminismReport } from "@scaling-law/sim";
import { baseContentFiles } from "./content.js";

declare global {
  interface Window {
    __determinism?: DeterminismReport & { platform: string };
  }
}

const out = document.getElementById("report") as HTMLPreElement;
try {
  const started = performance.now();
  const report = { ...determinismReport(loadContentOrThrow(baseContentFiles)), platform: navigator.userAgent };
  out.textContent = `${JSON.stringify(report, null, 2)}\n\n(${Math.round(performance.now() - started)} ms)`;
  window.__determinism = report;
} catch (err) {
  out.textContent = `Error: ${String(err)}`;
  throw err;
}
