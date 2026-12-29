export { parseInline, verbatim, type Block, type Cell, type InlineRun, type ReportDocument, type TableBlock, type Tone } from "./document.js";
export { buildRigidMemo } from "./tccs39/memo.js";
export { sectionDrawing, sectionLayers, type SectionDrawing, type SectionLayer } from "./tccs39/section-drawing.js";
export { DEFLECTION_METHOD_LABEL, OLD_SURFACE_LABEL, OLD_UPPER_BASE_LABEL, chainageText } from "./tccs39/deflection.js";
export type { DeflectionReport, ReportHeader, RigidReportInput } from "./tccs39/types.js";
export { publicWording } from "./tccs39/wording.js";
export {
  AGGREGATE_LABEL,
  BASE_TYPE_LABEL,
  CHECK_STATUS_TEXT,
  ROAD_CLASS_LABEL,
  SHOULDER_LABEL,
  SUBBASE_MATERIAL_LABEL,
  TRAFFIC_CLASS_LABEL
} from "./tccs39/labels.js";
