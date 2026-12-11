import { CalcError } from "@kiemtoan/pave-common";

export interface Layer {
  /** Chiều dày (m). */
  h: number;
  /** Mô đun đàn hồi (MPa). */
  E: number;
}

/**
 * Kết quả nền tương đương. noLayers = true khi h_x = 0: lấy E_t = E_0 (nhận định của bảng tính, vì ln 0 không xác định).
 */
export type EquivalentSubgrade =
  | { noLayers: true; hx: 0; Et: number }
  | {
      noLayers: false;
      /** h_x (m), BT (15). */
      hx: number;
      /** E_x (MPa), BT (13). */
      Ex: number;
      /** α, BT (14). */
      alpha: number;
      /** E_t (MPa), BT (12). */
      Et: number;
    };

/**
 * Mô đun đàn hồi tương đương trên đỉnh móng, Điều 8.3.2 (mô hình 8.3) và 8.4.1 (mô hình 8.4).
 * BT (12) E_t = (E_x/E_0)^α·E_0; BT (13) E_x = Σh_i²E_i / Σh_i²; BT (14) α = 0,86 + 0,26·ln h_x; BT (15) h_x = Σh_i.
 */
export function equivalentSubgrade(layers: readonly Layer[], E0: number): EquivalentSubgrade {
  if (!(E0 > 0)) throw new CalcError("INVALID_INPUT", "E_0 phải dương", { E0 });
  for (const l of layers) {
    if (!(l.h > 0 && l.E > 0)) throw new CalcError("INVALID_INPUT", "Lớp hạt phải có h, E dương", { layer: l });
  }
  if (layers.length === 0) return { noLayers: true, hx: 0, Et: E0 };
  const hx = layers.reduce((s, l) => s + l.h, 0); // BT (15)
  const sumH2 = layers.reduce((s, l) => s + l.h * l.h, 0);
  const Ex = layers.reduce((s, l) => s + l.h * l.h * l.E, 0) / sumH2; // BT (13)
  const alpha = 0.86 + 0.26 * Math.log(hx); // BT (14)
  const Et = Math.pow(Ex / E0, alpha) * E0; // BT (12)
  return { hx, Ex, alpha, Et, noLayers: false };
}
