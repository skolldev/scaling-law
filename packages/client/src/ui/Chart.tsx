import { t } from "../strings/index.js";

/**
 * The live quality curve: quality score against share of the run done.
 * A plain SVG chart; a charting library may replace it later in M2.
 */
export interface CurvePoint {
  progress: number;
  quality: number;
}

interface Props {
  actual?: readonly CurvePoint[];
  planned?: readonly CurvePoint[] | null;
  /** Best model so far, drawn as a reference line. */
  best?: number;
  height?: number;
  label: string;
}

const W = 420;
const PAD = { left: 34, right: 10, top: 10, bottom: 22 };

export function QualityChart({ actual = [], planned, best, height = 170, label }: Props) {
  const all = [...actual, ...(planned ?? [])].map((p) => p.quality);
  if (best !== undefined && best > 0) all.push(best);
  const top = Math.max(10, Math.ceil((Math.max(0, ...all) + 5) / 10) * 10);
  const iw = W - PAD.left - PAD.right;
  const ih = height - PAD.top - PAD.bottom;
  const x = (p: number) => PAD.left + p * iw;
  const y = (q: number) => PAD.top + ih - (Math.max(0, q) / top) * ih;
  const path = (pts: readonly CurvePoint[]) =>
    pts.map((p, i) => `${i === 0 ? "M" : "L"}${x(p.progress).toFixed(1)},${y(p.quality).toFixed(1)}`).join(" ");
  const ticks = [0, top / 2, top];

  return (
    <svg className="chart" viewBox={`0 0 ${W} ${height}`} role="img" aria-label={label}>
      {ticks.map((tick) => (
        <g key={tick}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(tick)} y2={y(tick)} className="grid" />
          <text x={PAD.left - 6} y={y(tick) + 4} className="axis" textAnchor="end">
            {tick}
          </text>
        </g>
      ))}
      {[0, 0.5, 1].map((p) => (
        <text key={p} x={x(p)} y={height - 6} className="axis" textAnchor="middle">
          {t("chart.percent", { percent: Math.round(p * 100) })}
        </text>
      ))}
      {best !== undefined && best > 0 && (
        <g>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(best)} y2={y(best)} className="best" />
          <text x={W - PAD.right} y={y(best) - 4} className="axis" textAnchor="end">
            {t("chart.bestSoFar")}
          </text>
        </g>
      )}
      {planned && planned.length > 1 && <path d={path(planned)} className="planned" />}
      {actual.length > 1 && <path d={path(actual)} className="actual" />}
      {actual.length > 0 && (
        <circle cx={x(actual[actual.length - 1]!.progress)} cy={y(actual[actual.length - 1]!.quality)} r={3.5} className="dot" />
      )}
    </svg>
  );
}
