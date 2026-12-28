"use client";

import { coefficient, loadTccs39Data } from "@kiemtoan/tccs39";
import { Button, ClauseHint, FieldGroup, NumberField, Sym, formatNumber, type NumberFieldProps } from "@kiemtoan/ui";
import { Plus, Trash2 } from "lucide-react";
import { useMemo, type ReactNode } from "react";
import { AGGREGATE_LABEL, BASE_TYPE_LABEL, ROAD_CLASS_LABEL, SHOULDER_LABEL, SUBBASE_MATERIAL_LABEL } from "../lib/labels";
import { newId, type AlternativeDraft, type ResolvedAlternative, type SubbaseLayerDraft } from "../lib/model";
import { fieldSuggestions } from "../lib/suggestions";
import { CheckboxField, SelectField } from "./fields";
import { useNumberBinding, withoutRow, type FieldErrorHandler } from "./number-binding";

/*
 * Form nhập một phương án, chia nhóm theo plan.md (Đường & giao thông, Tấm BTXM, Móng trên, Móng dưới, Nền đất, Khe nối).
 * Quy tắc ô số (ADR 0003): onValueChange(value, state) – khi state.level === "error" không đưa giá trị vào bản nháp,
 * chỉ ghi lỗi để panel kết luận tạm ẩn kết quả. Khoảng khuyến nghị (vàng) chỉ lấy từ data của lõi.
 */

export interface AlternativeFormProps {
  draft: AlternativeDraft;
  /** Bản nháp đã điền bốn ô giao thông từ bảng quy đổi của đoạn (bằng `draft` khi không nối). */
  resolved: ResolvedAlternative;
  /** Phần nối với bảng quy đổi N_e của đoạn, đứng đầu nhóm Đường & giao thông. */
  trafficLink?: ReactNode;
  /** Màn đo võng của đoạn (nguồn E_t khi tấm đặt trên mặt đường nhựa cũ). */
  deflectionHref: string;
  onChange: (next: AlternativeDraft) => void;
  /** Báo ô đang lỗi (message) hoặc hết lỗi (null). */
  onFieldError: FieldErrorHandler;
  /** Đổi đường dẫn các ô lỗi (null = bỏ lỗi) khi cấu trúc form đổi: xóa lớp, đổi loại móng. */
  onRemapErrors: (map: (path: string) => string | null) => void;
}

function options<T extends string>(labels: Record<T, string>): Array<{ value: T; label: string }> {
  return (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }));
}

const ROAD_CLASS_OPTIONS = options(ROAD_CLASS_LABEL);
const SHOULDER_OPTIONS = options(SHOULDER_LABEL);
const AGGREGATE_OPTIONS = options(AGGREGATE_LABEL);
const BASE_OPTIONS = options(BASE_TYPE_LABEL);
const SUBBASE_MATERIAL_OPTIONS = options(SUBBASE_MATERIAL_LABEL);

/** Chặn ở ô nhập, trùng khoảng của pavementInputSchema (μ trong [0; 0,5]); schema lõi vẫn là nơi quyết định. */
const POISSON = { min: 0, max: 0.5 };

export function AlternativeForm({ draft: d, resolved: r, trafficLink, deflectionHref, onChange, onFieldError, onRemapErrors }: AlternativeFormProps) {
  const data = useMemo(() => loadTccs39Data(), []);
  const muBNote = useMemo(() => {
    const c = coefficient(data, "muBClause");
    return { value: c.value, source: c.source, note: c.note ?? "" };
  }, [data]);
  const gammaRRange = useMemo(() => {
    const rc = d.roadClass;
    const rec = rc === null ? undefined : data.reliability.records.find((r) => r.roadClasses.includes(rc));
    return rec === undefined ? undefined : { min: rec.gammaR.min, max: rec.gammaR.max };
  }, [d.roadClass, data]);

  const suggestions = useMemo(() => fieldSuggestions(data, r), [data, r]);
  const { bind, field, suggest } = useNumberBinding<AlternativeDraft>(suggestions, onChange, onFieldError);

  const setLayer = (i: number, patch: Partial<SubbaseLayerDraft>): AlternativeDraft => ({
    ...d,
    subbaseLayers: d.subbaseLayers.map((l, k) => (k === i ? { ...l, ...patch } : l))
  });

  const old = d.base.type === "old-asphalt";
  const bound = d.base.type !== null && !old && d.base.type !== "granular";
  const hasInterlayerOption = d.base.type === "cement-treated" || d.base.type === "lean-concrete";
  const fmt = (x: number | null, unit: string) => (x === null ? "—" : `${formatNumber(x, { maximumFractionDigits: 3 })} ${unit}`);

  return (
    <div className="grid min-w-0 grid-cols-1" data-testid="alternative-form">
      <FieldGroup title="Đường & giao thông" summary={`${d.roadClass === null ? "—" : ROAD_CLASS_LABEL[d.roadClass]} · N_e = ${fmt(r.Ne, "")}`}>
        {trafficLink}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SelectField
            label="Cấp đường"
            value={d.roadClass}
            options={ROAD_CLASS_OPTIONS}
            required
            onChange={(v) => onChange({ ...d, roadClass: v })}
            hint={<ClauseHint clause="Điều 8.3.1, Bảng 9">Quyết định k_c và khoảng γ_r, thời hạn phục vụ.</ClauseHint>}
          />
          <SelectField
            label="Loại lề"
            value={d.shoulder}
            options={SHOULDER_OPTIONS}
            required
            onChange={(v) => onChange({ ...d, shoulder: v })}
            hint={<ClauseHint clause="Điều 8.3.1, 5.4.1">Quyết định hệ số k_r.</ClauseHint>}
          />
          <TrafficField
            linked={d.trafficLinked}
            linkedValue={r.Ne}
            label={<>Số trục tiêu chuẩn tích lũy <Sym sub="e">N</Sym></>}
            unit="lần/làn"
            required
            {...field("Ne", d.Ne, (v) => ({ ...d, Ne: v }))}
            hint={<ClauseHint clause="Phụ lục A, Bảng 1">Nhập trực tiếp N_e đã quy đổi; xếp quy mô giao thông theo Bảng 1.</ClauseHint>}
          />
          <NumberField
            label={<>Hệ số độ tin cậy <Sym sub="r">γ</Sym></>}
            required
            {...(gammaRRange === undefined ? {} : { advisory: gammaRRange })}
            {...field("gammaR", d.gammaR, (v) => ({ ...d, gammaR: v }))}
            hint={
              <ClauseHint clause="Điều 8.2.4, Bảng 9">
                Kỹ sư chọn trong khoảng của Bảng 9 theo cấp đường
                {gammaRRange === undefined ? "" : ` (${formatNumber(gammaRRange.min)} – ${formatNumber(gammaRRange.max)})`}.
              </ClauseHint>
            }
          />
          <NumberField
            label={<>Tải trọng trục nặng nhất <Sym sub="m">P</Sym></>}
            unit="kN"
            required
            {...field("Pm", d.Pm, (v) => ({ ...d, Pm: v }))}
            hint={<ClauseHint clause="Điều 8.2.7">Dùng cho ĐK2.</ClauseHint>}
          />
          <NumberField
            label={<>Trục tiêu chuẩn <Sym sub="s">P</Sym> (để trống = theo TCCS)</>}
            unit="kN"
            {...field("Ps", d.Ps, (v) => ({ ...d, Ps: v }))}
            hint={<ClauseHint clause="Điều 8.2.6">Để trống: lõi lấy trục tiêu chuẩn theo Điều 8.2.6.</ClauseHint>}
          />
          <TrafficField
            linked={d.trafficLinked}
            linkedValue={r.designLife}
            label="Thời hạn phục vụ t"
            unit="năm"
            {...field("designLife", d.designLife, (v) => ({ ...d, designLife: v }))}
            hint={<ClauseHint clause="Bảng 9">Dùng cho kiểm tra cấu tạo.</ClauseHint>}
          />
          <TrafficField
            linked={d.trafficLinked}
            linkedValue={r.eta}
            label={<>Hệ số phân bố ngang <Sym>η</Sym></>}
            range={{ min: 0, max: 1 }}
            {...field("eta", d.eta, (v) => ({ ...d, eta: v }))}
            hint={<ClauseHint clause="Bảng A.2">Hệ số đã dùng khi tính N_e; dùng cho kiểm tra cấu tạo.</ClauseHint>}
          />
          <TrafficField
            linked={d.trafficLinked}
            linkedValue={r.maxAxleLoad}
            label="Trục đơn nặng nhất của phổ trục"
            unit="kN"
            {...field("maxAxleLoad", d.maxAxleLoad, (v) => ({ ...d, maxAxleLoad: v }))}
            hint={<ClauseHint clause="Điều 8.2.3, 8.2.7">Xét f_r,min (U-14) và kiểm tra P_m ≥ trục nặng nhất.</ClauseHint>}
          />
          <NumberField
            label="Bề rộng phần xe chạy"
            unit="m"
            {...field("carriagewayWidth", d.carriagewayWidth, (v) => ({ ...d, carriagewayWidth: v }))}
            hint={<ClauseHint clause="Bảng A.2">Để kiểm tra η theo bề rộng; để trống thì chưa kiểm tra.</ClauseHint>}
          />
        </div>
      </FieldGroup>

      <FieldGroup title="Tấm BTXM" summary={`h_c = ${fmt(d.slab.hc, "m")} · f_r = ${fmt(d.slab.fr, "MPa")}`}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <NumberField
            label={<>Chiều dày tấm <Sym sub="c">h</Sym></>}
            unit="m"
            required
            {...field("slab.hc", d.slab.hc, (v) => ({ ...d, slab: { ...d.slab, hc: v } }))}
            hint={<ClauseHint clause="Bảng 2">Chiều dày kiểm toán; h_tk = h_c + dự phòng mài mòn (Điều 4.1.2).</ClauseHint>}
          />
          <NumberField
            label={<>Cường độ kéo uốn <Sym sub="r">f</Sym></>}
            unit="MPa"
            required
            {...field("slab.fr", d.slab.fr, (v) => ({ ...d, slab: { ...d.slab, fr: v } }))}
            hint={<ClauseHint clause="Điều 8.2.3">Kiểm tra f_r ≥ f_r,min ở phần cấu tạo.</ClauseHint>}
          />
          <NumberField
            label={<><Sym sub="c">E</Sym> thí nghiệm (để trống = Bảng 11)</>}
            unit="MPa"
            {...field("slab.EcTest", d.slab.EcTest, (v) => ({ ...d, slab: { ...d.slab, EcTest: v } }))}
            hint={<ClauseHint clause="Bảng 11, Điều 9.5">Để trống: tra Bảng 11 theo f_r.</ClauseHint>}
          />
          <NumberField
            label={<>Hệ số Poisson <Sym sub="c">μ</Sym></>}
            required
            range={POISSON}
            {...field("slab.muC", d.slab.muC, (v) => ({ ...d, slab: { ...d.slab, muC: v } }))}
          />
          <SelectField
            label="Loại cốt liệu"
            value={d.slab.aggregate}
            options={AGGREGATE_OPTIONS}
            required
            onChange={(v) => onChange({ ...d, slab: { ...d.slab, aggregate: v } })}
            hint={<ClauseHint clause="Bảng 10">Quyết định hệ số giãn nở nhiệt α_c.</ClauseHint>}
          />
          <NumberField
            label={<>Gradient nhiệt độ <Sym sub="g">T</Sym></>}
            unit="°C/cm"
            factor={0.01}
            required
            {...field("Tg", d.Tg, (v) => ({ ...d, Tg: v }))}
            hint={<ClauseHint clause="Điều 8.2.8">Nhập theo °C/cm như bảng tính; lõi tính theo °C/m.</ClauseHint>}
          />
          <NumberField label="Chiều dài tấm L" unit="m" required {...field("L", d.L, (v) => ({ ...d, L: v }))} hint={<ClauseHint clause="Điều 5.1.1" />} />
          <NumberField label="Chiều rộng tấm B" unit="m" required {...field("B", d.B, (v) => ({ ...d, B: v }))} hint={<ClauseHint clause="Điều 5.1.1" />} />
        </div>
      </FieldGroup>

      <FieldGroup title="Móng trên" summary={d.base.type === null ? "—" : BASE_TYPE_LABEL[d.base.type]}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <SelectField
            label="Loại móng trên"
            value={d.base.type}
            options={BASE_OPTIONS}
            required
            onChange={(v) => {
              // Chỉ bỏ lỗi của ô sẽ biến mất: mọi ô móng, nền khi đặt trên mặt đường nhựa cũ, μ_b khi chuyển sang móng hạt, f_br khi không còn là BT nghèo.
              onRemapErrors((path) => ((v === "old-asphalt" && /^(base|subbaseLayers|E0)\b/.test(path)) || (path === "base.muB" && (v === null || v === "granular")) || (path === "base.fbr" && v !== "lean-concrete") ? null : path));
              onChange({ ...d, base: { ...d.base, type: v, asphaltInterlayer: v === "cement-treated" || v === "lean-concrete" ? d.base.asphaltInterlayer : false } });
            }}
            below={suggest("base.type")}
            hint={<ClauseHint clause="Điều 8.2.1, Bảng 3">Móng hạt, mặt đường nhựa cũ: mô hình 8.3; móng có chất liên kết: mô hình 8.4 (2 lớp).</ClauseHint>}
          />
          {!old && <NumberField
            label={<>Chiều dày <Sym sub="b">h</Sym></>}
            unit="m"
            required
            {...field("base.hb", d.base.hb, (v) => ({ ...d, base: { ...d.base, hb: v } }))}
            hint={<ClauseHint clause="Điều 5.2.2" />}
          />}
          {!old && <NumberField
            label={<>Mô đun đàn hồi <Sym sub="b">E</Sym></>}
            unit="MPa"
            required
            {...field("base.Eb", d.base.Eb, (v) => ({ ...d, base: { ...d.base, Eb: v } }))}
            hint={<ClauseHint clause="Điều 9.2">Móng BTN: E_b ở 10–15 °C (U-12).</ClauseHint>}
          />}
          {bound && (
            <NumberField
              label={<>Hệ số Poisson <Sym sub="b">μ</Sym></>}
              required
              range={POISSON}
              {...bind("base.muB", d.base.muB, (v) => ({ ...d, base: { ...d.base, muB: v } }))}
              hint={
                <ClauseHint clause={muBNote.source}>
                  Điều khoản ghi {formatNumber(muBNote.value)}. {muBNote.note}
                </ClauseHint>
              }
            />
          )}
          {d.base.type === "lean-concrete" && (
            <NumberField
              label={<>Cường độ kéo uốn móng <Sym sub="br">f</Sym></>}
              unit="MPa"
              required
              {...field("base.fbr", d.base.fbr, (v) => ({ ...d, base: { ...d.base, fbr: v } }))}
              hint={<ClauseHint clause="BT (8)">Dùng cho ĐK3.</ClauseHint>}
            />
          )}
          {hasInterlayerOption && (
            <CheckboxField
              label="Có lớp BTN cách ly trên móng"
              checked={d.base.asphaltInterlayer}
              onChange={(c) => onChange({ ...d, base: { ...d.base, asphaltInterlayer: c } })}
              hint={<ClauseHint clause="Điều 5.2.4, 8.4.5">Có lớp BTN cách ly: k_n lấy theo Điều 8.4.5.</ClauseHint>}
            />
          )}
        </div>
        {old && <OldAsphaltSource sections={r.oldAsphaltSections ?? []} href={deflectionHref} />}
      </FieldGroup>

      {!old && <>
      <FieldGroup title="Móng dưới" summary={d.subbaseLayers.length === 0 ? "Không có" : `${d.subbaseLayers.length} lớp`}>
        <div className="grid grid-cols-1 gap-3">
          {suggest("subbase")}
          {d.subbaseLayers.length === 0 && <p className="text-dense text-ink-2">Chưa có lớp móng dưới. Mô hình 8.4 tính E_t từ các lớp này và nền.</p>}
          {d.subbaseLayers.map((l, i) => (
            <div key={l.id} className="grid grid-cols-1 gap-3 rounded-control border border-line p-3 sm:grid-cols-2" data-testid={`subbase-${i}`}>
              <NumberField label={`Lớp ${i + 1}: chiều dày h`} unit="m" required {...bind(`subbaseLayers.${i}.h`, l.h, (v) => setLayer(i, { h: v }))} />
              <NumberField label={`Lớp ${i + 1}: mô đun E`} unit="MPa" required {...bind(`subbaseLayers.${i}.E`, l.E, (v) => setLayer(i, { E: v }))} />
              <SelectField
                label="Vật liệu (để kiểm tra chiều dày, Điều 5.2.6)"
                placeholder="Chưa khai báo"
                value={l.material}
                options={SUBBASE_MATERIAL_OPTIONS}
                onChange={(v) => onChange(setLayer(i, { material: v }))}
              />
              <div className="flex items-end justify-end">
                <Button
                  variant="ghost"
                  onClick={() => {
                    onRemapErrors(withoutRow("subbaseLayers", i));
                    onChange({ ...d, subbaseLayers: d.subbaseLayers.filter((_, k) => k !== i) });
                  }}
                >
                  <Trash2 aria-hidden size={16} /> Xóa lớp {i + 1}
                </Button>
              </div>
            </div>
          ))}
          <div>
            <Button onClick={() => onChange({ ...d, subbaseLayers: [...d.subbaseLayers, { id: newId(), h: null, E: null, material: null }] })}>
              <Plus aria-hidden size={16} /> Thêm lớp móng dưới
            </Button>
          </div>
        </div>
      </FieldGroup>

      <FieldGroup title="Nền đất" summary={`E_0 = ${fmt(d.E0, "MPa")}`}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <NumberField
            label={<>Mô đun đàn hồi nền <Sym sub="0">E</Sym></>}
            unit="MPa"
            required
            {...field("E0", d.E0, (v) => ({ ...d, E0: v }))}
            hint={<ClauseHint clause="Phụ lục B TCCS 38">Lấy lớn hơn giá trị tra bảng phải có thí nghiệm.</ClauseHint>}
          />
        </div>
      </FieldGroup>

      </>}
      <FieldGroup title="Khe nối" summary={d.pavingWidth === null ? "Chưa nhập vệt rải" : `Vệt rải ${fmt(d.pavingWidth, "m")}`}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <NumberField
            label="Chiều rộng vệt rải"
            unit="m"
            {...field("pavingWidth", d.pavingWidth, (v) => ({ ...d, pavingWidth: v }))}
            hint={<ClauseHint clause="Điều 6.1.2">Khe dọc giả (cắt khe) chỉ làm khi vệt rải lớn hơn ngưỡng. Để trống: chưa đánh giá, có cảnh báo PAVING-WIDTH.</ClauseHint>}
          />
          <div className="grid content-start gap-2 pt-5">
            <CheckboxField
              label="Kỹ sư chọn bố trí thanh truyền lực ở khe co"
              checked={d.joints?.dowels ?? false}
              onChange={(c) => {
                const tieBars = d.joints?.tieBars ?? false;
                // Bỏ chọn thì trở về "không khai báo" (lõi tự xét theo quy mô), không ghi lựa chọn "không bố trí".
                onChange({ ...d, joints: c || tieBars ? { tieBars, dowels: c } : null });
              }}
              description="Quy mô nặng trở lên lõi tự yêu cầu (Điều 6.2.3)."
            />
          </div>
        </div>
      </FieldGroup>
    </div>
  );
}

/** E_t của mặt đường nhựa cũ: chỉ hiện, số liệu sửa ở bảng đo võng của đoạn. */
function OldAsphaltSource({ sections, href }: { sections: NonNullable<ResolvedAlternative["oldAsphaltSections"]>; href: string }) {
  return (
    <div className="mt-3 grid gap-2 rounded-control border border-line p-3 text-dense" data-testid="old-asphalt-source">
      <p className="text-ink-2">
        {sections.length === 0 ? (
          "Bảng đo võng của đoạn chưa có hoặc chưa đủ số liệu, nên chưa có E_t."
        ) : (
          <>
            <Sym sub="t">E</Sym> từ bảng đo võng của đoạn: <span className="tabular text-ink">{sections.map((s) => `${s.name} ${formatNumber(s.Et, { maximumFractionDigits: 1 })} MPa`).join("; ")}</span>. Mọi đoạn đều được kiểm toán, kết luận theo đoạn bất lợi nhất.
          </>
        )}
      </p>
      <a href={href} className="justify-self-start text-primary-text underline-offset-4 hover:underline">
        {sections.length === 0 ? "Nhập số liệu đo võng" : "Mở bảng đo võng"}
      </a>
    </div>
  );
}

/** Ô giao thông: phương án nối với bảng quy đổi của đoạn thì chỉ hiện giá trị, sửa ở bảng của đoạn. */
function TrafficField({ linked, linkedValue, ...field }: NumberFieldProps & { linked: boolean; linkedValue: number | null }) {
  if (!linked) return <NumberField {...field} />;
  return (
    <div className="grid content-start gap-1" data-linked={field.name}>
      <div className="flex items-center gap-1.5 text-dense text-ink-2">
        <span>{field.label}</span>
        {field.hint}
      </div>
      <p className="flex h-row items-center rounded-control border border-dashed border-line-2 px-2.5 text-body">
        <span className="tabular min-w-0 flex-1 truncate text-ink">{linkedValue === null ? "—" : formatNumber(linkedValue, { maximumFractionDigits: 3 })}</span>
        <span className="ml-2 shrink-0 text-dense text-ink-2">{field.unit}</span>
      </p>
      <p className="text-caption text-ink-2">Lấy từ bảng quy đổi trục xe của đoạn</p>
    </div>
  );
}
