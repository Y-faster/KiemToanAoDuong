"use client";

import type { DeflectionResult } from "@kiemtoan/tccs39";
import { chainageText } from "@kiemtoan/report";
import { formatNumber } from "@kiemtoan/ui";
import { useMemo } from "react";
import { Key, niceTicks, useWidth } from "./chart";

/*
 * Độ võng tính toán dọc tuyến, W_0 và ranh giới từng đoạn đồng nhất: để kỹ sư nhìn chỗ yếu và xét ranh giới trước khi xác nhận.
 * Điểm đã loại vẽ dấu x (vẫn hiện), điểm nên xem lại có vòng tròn; số liệu đầy đủ ở bảng điểm đo.
 */
const HEIGHT = 260;
const PAD = { left: 48, right: 12, top: 24, bottom: 40 };

export function DeflectionChart({ result }: { result: DeflectionResult }) {
  const { ref, width } = useWidth();
  const { points, sections } = result;
  const chart = useMemo(() => {
    const [first, last] = [points[0], points.at(-1)];
    if (first === undefined || last === undefined || width <= PAD.left + PAD.right) return null;
    const [x0, x1] = [first.chainage, last.chainage];
    const top = Math.max(...points.map((p) => p.corrected), ...sections.map((s) => s.W0)) * 1.08;
    return {
      x: (c: number) => PAD.left + ((c - x0) / (x1 - x0)) * (width - PAD.left - PAD.right),
      y: (w: number) => PAD.top + ((top - w) / top) * (HEIGHT - PAD.top - PAD.bottom),
      xTicks: niceTicks(x0, x1, Math.max(2, Math.floor(width / 110))),
      yTicks: niceTicks(0, top, 4)
    };
  }, [points, sections, width]);
  const removed = points.some((p) => p.excluded);
  const suspect = points.some((p) => p.suspect);

  return (
    <div className="plate rounded-control p-4">
      <ul className="mb-2 flex flex-wrap gap-x-5 gap-y-1 text-dense text-ink-2" aria-label="Chú giải">
        <Key label="Độ võng tính toán (0,01 mm)"><circle cx="8" cy="8" r="3" className="fill-opt-feasible" /></Key>
        <Key label="W₀ của đoạn"><path d="M0 8h16" className="stroke-opt-pareto" strokeWidth="2" /></Key>
        {removed && <Key label="Điểm đã loại"><path d="M4 4l8 8m0 -8l-8 8" className="stroke-opt-infeasible" strokeWidth="1.5" /></Key>}
        {suspect && <Key label="Điểm nên xem lại"><circle cx="8" cy="8" r="6" className="fill-transparent stroke-near" strokeWidth="1.5" /></Key>}
      </ul>
      <div ref={ref} style={{ height: HEIGHT }} data-testid="deflection-chart">
        {chart !== null && (
          <svg width={width} height={HEIGHT} role="img" aria-label={`Độ võng dọc tuyến của ${points.length} điểm đo, ${sections.length} đoạn đồng nhất. Số liệu ở bảng điểm đo và bảng E_t từng đoạn.`}>
            {chart.yTicks.map((t) => (
              <g key={t}>
                <line x1={PAD.left} x2={width - PAD.right} y1={chart.y(t)} y2={chart.y(t)} className="stroke-line" />
                <text x={PAD.left - 8} y={chart.y(t)} dy="0.32em" textAnchor="end" className="tabular fill-ink-2 text-caption">
                  {formatNumber(t)}
                </text>
              </g>
            ))}
            {chart.xTicks.map((t) => (
              <text key={t} x={chart.x(t)} y={HEIGHT - PAD.bottom + 18} textAnchor="middle" className="tabular fill-ink-2 text-caption">
                {chainageText(t)}
              </text>
            ))}
            {sections.map((s, i) => (
              <g key={s.name}>
                {i > 0 && <line x1={chart.x(s.from)} x2={chart.x(s.from)} y1={PAD.top - 12} y2={HEIGHT - PAD.bottom} className="stroke-ink-2" strokeDasharray="6 4" />}
                <line x1={chart.x(s.from)} x2={chart.x(s.to)} y1={chart.y(s.W0)} y2={chart.y(s.W0)} className="stroke-opt-pareto" strokeWidth={2} />
                <text x={(chart.x(s.from) + chart.x(s.to)) / 2} y={PAD.top - 10} textAnchor="middle" className="fill-ink text-caption">
                  {s.name}
                </text>
              </g>
            ))}
            {points.map((p) => {
              const [cx, cy] = [chart.x(p.chainage), chart.y(p.corrected)];
              return (
                <g key={p.chainage}>
                  <title>{`${chainageText(p.chainage)}: ${formatNumber(p.corrected, { maximumFractionDigits: 1 })}`}</title>
                  {p.excluded ? <path d={`M${cx - 4} ${cy - 4}l8 8m0 -8l-8 8`} className="stroke-opt-infeasible" strokeWidth={1.5} /> : <circle cx={cx} cy={cy} r={3} className="fill-opt-feasible" />}
                  {p.suspect && <circle cx={cx} cy={cy} r={7} className="fill-transparent stroke-near" strokeWidth={1.5} />}
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </div>
  );
}
