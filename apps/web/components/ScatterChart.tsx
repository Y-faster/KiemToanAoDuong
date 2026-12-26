"use client";

import { formatNumber, formatRatio } from "@kiemtoan/ui";
import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { planName, type PlanRow } from "../lib/optimize";

/*
 * Tán xạ chi phí – tỷ lệ sử dụng lớn nhất của mọi phương án trong lưới, kèm đường Pareto. Hàng nghìn điểm vẽ gộp thành một
 * path mỗi loại; rê chuột bắt điểm gần nhất. Loại điểm phân biệt bằng cả hình dạng (chấm, chữ x) và màu token.
 * Số liệu đầy đủ của các phương án rẻ nhất nằm ở bảng bên dưới.
 */

const HEIGHT = 380;
const PAD = { left: 56, right: 16, top: 16, bottom: 44 };
/** Phần trên 120% không vẽ (cùng thang với thanh tỷ lệ sử dụng): phương án xa ngưỡng làm bẹp vùng cần đọc. */
const RATIO_TOP = 1.2;
const HOVER_RADIUS = 24;

interface Point {
  index: number;
  cost: number;
  ratio: number;
  row: PlanRow;
}

export interface ScatterChartProps {
  rows: readonly PlanRow[];
  lowerLayers: readonly number[];
  pareto: readonly number[];
  /** Ngưỡng tỷ lệ người dùng đặt (đã chạy). */
  maxRatio: number | null;
  picked: number | null;
  onPick: (index: number) => void;
}

function niceTicks(min: number, max: number, count: number): number[] {
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw) ?? raw;
  const out: number[] = [];
  for (let k = Math.ceil(min / step - 1e-9); k * step <= max + step * 1e-9; k++) out.push(k * step);
  return out;
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (el === null) return;
    const ro = new ResizeObserver(([entry]) => {
      if (entry !== undefined) setWidth(Math.floor(entry.contentRect.width));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, width };
}

const STATUS_TEXT = { accepted: "Đạt", excluded: "Đạt, không xét theo lựa chọn", "over-limit": "Đạt, vượt ngưỡng đặt", infeasible: "Không đạt", unpriced: "Thiếu đơn giá", error: "Không tính được" } as const;

export function ScatterChart({ rows, lowerLayers, pareto, maxRatio, picked, onPick }: ScatterChartProps) {
  const { ref, width } = useWidth();
  const [hover, setHover] = useState<number | null>(null);

  const chart = useMemo(() => {
    const all = rows.flatMap((row, index): Point[] => (row.assessment === null || row.assessment.cost === null ? [] : [{ index, cost: row.assessment.cost, ratio: row.assessment.ratio, row }]));
    const points = all.filter((p) => p.ratio <= RATIO_TOP);
    if (points.length === 0 || width <= PAD.left + PAD.right) return null;
    let [c0, c1, r0] = [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 1];
    for (const p of points) {
      c0 = Math.min(c0, p.cost);
      c1 = Math.max(c1, p.cost);
      r0 = Math.min(r0, p.ratio);
    }
    const margin = (c1 - c0) * 0.03 || c0 * 0.05 || 1;
    const [x0, x1] = [c0 - margin, c1 + margin];
    const y0 = Math.floor(r0 * 10 - 0.2) / 10;
    const x = (c: number) => PAD.left + ((c - x0) / (x1 - x0)) * (width - PAD.left - PAD.right);
    const y = (r: number) => PAD.top + ((RATIO_TOP - r) / (RATIO_TOP - y0)) * (HEIGHT - PAD.top - PAD.bottom);
    const dots = (status: PlanRow["status"]) =>
      points
        .filter((p) => p.row.status === status)
        .map((p) => `M${x(p.cost).toFixed(1)} ${y(p.ratio).toFixed(1)}h0`)
        .join("");
    const crosses = points
      .filter((p) => p.row.status === "infeasible")
      .map((p) => `M${(x(p.cost) - 2.5).toFixed(1)} ${(y(p.ratio) - 2.5).toFixed(1)}l5 5m0 -5l-5 5`)
      .join("");
    return {
      points,
      hidden: all.length - points.length,
      x,
      y,
      accepted: dots("accepted"),
      over: dots("over-limit") + dots("excluded"),
      crosses,
      xTicks: niceTicks(x0, x1, Math.max(2, Math.floor(width / 140))),
      yTicks: niceTicks(y0, RATIO_TOP, 5)
    };
  }, [rows, width]);

  const byIndex = (i: number | null): Point | undefined => (i === null ? undefined : chart?.points.find((p) => p.index === i));
  const nearest = (e: PointerEvent<SVGSVGElement>): number | null => {
    if (chart === null) return null;
    const box = e.currentTarget.getBoundingClientRect();
    const [px, py] = [e.clientX - box.left, e.clientY - box.top];
    let best: { index: number; d: number } | null = null;
    for (const p of chart.points) {
      const d = Math.hypot(chart.x(p.cost) - px, chart.y(p.ratio) - py);
      if (d <= HOVER_RADIUS && (best === null || d < best.d)) best = { index: p.index, d };
    }
    return best?.index ?? null;
  };

  const front = pareto.flatMap((i) => byIndex(i) ?? []);
  const h = byIndex(hover);
  const sel = byIndex(picked);
  const limits = [{ r: 1, text: "Giới hạn 100%" }, ...(maxRatio === null || maxRatio >= 1 ? [] : [{ r: maxRatio, text: `Ngưỡng đặt ${formatRatio(maxRatio)}` }])];

  return (
    <div>
      <ul className="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-dense text-ink-2" aria-label="Chú giải">
        <Key label="Đạt"><circle cx="8" cy="8" r="4" className="fill-opt-feasible" /></Key>
        {rows.some((r) => r.status === "over-limit" || r.status === "excluded") && <Key label="Đạt, bị loại theo lựa chọn (ngưỡng tỷ lệ, khoảng chiều dày, số lớp thi công)"><circle cx="8" cy="8" r="4" className="fill-opt-infeasible" /></Key>}
        <Key label="Không đạt"><path d="M4 4l8 8m0 -8l-8 8" className="stroke-opt-infeasible" strokeWidth="1.5" /></Key>
        <Key label="Đường Pareto (không phương án nào vừa rẻ hơn vừa dư cường độ hơn)"><path d="M0 8h16" className="stroke-opt-pareto" strokeWidth="2" /><circle cx="8" cy="8" r="4" className="fill-opt-pareto" /></Key>
      </ul>
      <div ref={ref} className="relative" style={{ height: HEIGHT }} data-testid="scatter">
        {chart !== null && (
          <svg
            width={width}
            height={HEIGHT}
            role="img"
            aria-label={`Tán xạ chi phí và tỷ lệ sử dụng của ${chart.points.length} phương án, ${front.length} phương án trên đường Pareto. Số liệu các phương án rẻ nhất ở bảng dưới.`}
            className={h === undefined ? "" : "cursor-pointer"}
            onPointerMove={(e) => setHover(nearest(e))}
            onPointerLeave={() => setHover(null)}
            onPointerDown={(e) => {
              const i = nearest(e);
              if (i !== null) onPick(i);
            }}
          >
            {chart.yTicks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={width - PAD.right} y1={chart.y(t)} y2={chart.y(t)} className="stroke-line" />
                <text x={PAD.left - 8} y={chart.y(t)} dy="0.32em" textAnchor="end" className="tabular fill-ink-2 text-caption">
                  {formatNumber(t, { style: "percent", maximumFractionDigits: 0 })}
                </text>
              </g>
            ))}
            {chart.xTicks.map((t) => (
              <text key={t} x={chart.x(t)} y={HEIGHT - PAD.bottom + 18} textAnchor="middle" className="tabular fill-ink-2 text-caption">
                {formatNumber(t / 1000, { maximumFractionDigits: 1 })}
              </text>
            ))}
            <text x={width - PAD.right} y={HEIGHT - 6} textAnchor="end" className="fill-ink-2 text-caption">
              Chi phí trực tiếp (nghìn đồng/m²)
            </text>
            <path d={chart.crosses} className="fill-transparent stroke-opt-infeasible" strokeWidth={1} opacity={0.7} />
            <path d={chart.over} className="stroke-opt-infeasible" strokeWidth={6} strokeLinecap="round" />
            <path d={chart.accepted} className="stroke-opt-feasible" strokeWidth={6} strokeLinecap="round" />
            {limits.map((l) => (
              <g key={l.text}>
                <line x1={PAD.left} x2={width - PAD.right} y1={chart.y(l.r)} y2={chart.y(l.r)} className="stroke-ink-2" strokeWidth={1.5} strokeDasharray="6 4" />
                <text x={width - PAD.right} y={chart.y(l.r) - 6} textAnchor="end" className="fill-ink stroke-plate text-caption" strokeWidth={4} paintOrder="stroke">
                  {l.text}
                </text>
              </g>
            ))}
            <polyline points={front.map((p) => `${chart.x(p.cost)},${chart.y(p.ratio)}`).join(" ")} className="fill-transparent stroke-opt-pareto" strokeWidth={2} strokeLinejoin="round" />
            {front.map((p) => (
              <circle key={p.index} cx={chart.x(p.cost)} cy={chart.y(p.ratio)} r={5} className="fill-opt-pareto stroke-plate" strokeWidth={2} />
            ))}
            {sel !== undefined && <circle cx={chart.x(sel.cost)} cy={chart.y(sel.ratio)} r={9} className="fill-transparent stroke-opt-picked" strokeWidth={2.5} />}
            {h !== undefined && <circle cx={chart.x(h.cost)} cy={chart.y(h.ratio)} r={7} className="fill-transparent stroke-ink" strokeWidth={1.5} />}
          </svg>
        )}
        {chart !== null && h !== undefined && (
          <div
            className="pointer-events-none absolute z-10 w-56 rounded-control border border-line-2 bg-plate-2 px-3 py-2 text-dense text-ink-2"
            style={{ left: Math.min(Math.max(chart.x(h.cost) + 14, 0), Math.max(0, width - 224)), top: chart.y(h.ratio) > HEIGHT / 2 ? chart.y(h.ratio) - 96 : chart.y(h.ratio) + 14 }}
          >
            <p className="tabular font-semibold text-ink">{formatNumber(h.cost, { maximumFractionDigits: 0 })} đ/m²</p>
            <p>
              <span className="tabular text-ink">{formatRatio(h.ratio)}</span> · {STATUS_TEXT[h.row.status]}
            </p>
            <p>{planName(h.row.plan, lowerLayers)}</p>
          </div>
        )}
      </div>
      {chart !== null && chart.hidden > 0 && <p className="text-caption text-ink-2">Không vẽ {formatNumber(chart.hidden)} phương án có tỷ lệ sử dụng trên 120%.</p>}
    </div>
  );
}

function Key({ label, children }: { label: string; children: ReactNode }) {
  return (
    <li className="flex items-center gap-1.5">
      <svg aria-hidden width={16} height={16} className="shrink-0">
        {children}
      </svg>
      {label}
    </li>
  );
}
