import { compareClose } from "@kiemtoan/pave-common";
import { loadTccs39Data, type Tccs39Data } from "./data.js";
import type { PavementInput } from "./input.js";

type LayerMaterial = PavementInput["base"]["type"];

/**
 * Số lớp thi công (rải, lu) của một lớp móng dày h (m): h chia cho chiều dày lớn nhất thông thường của một lớp thi công, làm tròn lên.
 * Ngoài TCCS 39 (TCVN 8858, TCVN 8859); chỉ để thông tin. null: vật liệu chưa khai báo hoặc chưa có căn cứ trong data.
 */
export function constructionLifts(material: LayerMaterial | undefined, h: number, data: Tccs39Data = loadTccs39Data()): number | null {
  const rule = data.constructionLifts.records.find((r) => r.material === material);
  if (rule === undefined) return null;
  const n = h / rule.maxLiftM;
  const whole = Math.round(n);
  // h đúng bằng bội số của một lớp thì không thêm lớp vì sai số dấu phẩy động.
  return whole > 0 && compareClose(n, whole, { rel: 1e-9 }).ok ? whole : Math.ceil(n);
}
