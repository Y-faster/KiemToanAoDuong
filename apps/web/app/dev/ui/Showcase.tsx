"use client";

import { useMemo, useState, type ReactNode } from "react";
import { loadTccs39Data } from "@kiemtoan/tccs39";
import {
  Button,
  CheckCard,
  ClauseHint,
  FieldGroup,
  FxToggle,
  NumberField,
  Panel,
  ProvenanceTag,
  StatusBadge,
  Sym,
  TabsList,
  TabsPanel,
  TabsRoot,
  TabsTab,
  formatNumber
} from "@kiemtoan/ui";

/* Trang /dev/ui: xem toàn bộ thành phần của design system trên nền thật (kính mờ, than chì). */

const SWATCHES: { name: string; className: string }[] = [
  { name: "bg", className: "bg-bg" },
  { name: "plate", className: "bg-plate" },
  { name: "plate-2", className: "bg-plate-2" },
  { name: "ink", className: "bg-ink" },
  { name: "ink-2", className: "bg-ink-2" },
  { name: "primary", className: "bg-primary" },
  { name: "pass", className: "bg-pass" },
  { name: "near", className: "bg-near" },
  { name: "fail", className: "bg-fail" },
  { name: "na", className: "bg-na" },
  { name: "info", className: "bg-info" },
  { name: "std-rigid", className: "bg-std-rigid" },
  { name: "std-flexible", className: "bg-std-flexible" },
  { name: "stress-load", className: "bg-stress-load" },
  { name: "stress-thermal", className: "bg-stress-thermal" },
  { name: "cad-dim", className: "bg-cad-dim" },
  { name: "cad-geotextile", className: "bg-cad-geotextile" }
];

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <Panel id={id} title={title}>
      {children}
    </Panel>
  );
}

function CoreCheck() {
  const rows = useMemo(() => {
    const data = loadTccs39Data();
    return Object.entries(data).map(([key, file]) => ({
      key,
      title: file.title,
      version: file.dataVersion,
      reviewed: file.reviewedByEngineer
    }));
  }, []);
  return (
    <div className="plate overflow-x-auto rounded-control">
      <table className="w-full text-dense" data-testid="core-data-table">
        <thead className="text-ink-2">
          <tr className="border-b border-line text-left">
            <th className="px-3 py-2 font-medium">Bảng tra</th>
            <th className="px-3 py-2 font-medium">Phiên bản</th>
            <th className="px-3 py-2 font-medium">Kỹ sư soát</th>
          </tr>
        </thead>
        <tbody className="tabular">
          {rows.map((r) => (
            <tr key={r.key} className="border-b border-line last:border-b-0">
              <td className="px-3 py-1.5">{r.title}</td>
              <td className="px-3 py-1.5 font-mono">{r.version}</td>
              <td className="px-3 py-1.5">
                <StatusBadge status={r.reviewed ? "pass" : "fail"} label={r.reviewed ? "Đã soát" : "Chưa soát"} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Showcase() {
  const [hc, setHc] = useState<number | null>(0.25);
  const [fr, setFr] = useState<number | null>(5);
  const [tg, setTg] = useState<number | null>(86);
  const [e0, setE0] = useState<number | null>(null);

  return (
    <div className="mx-auto grid max-w-6xl gap-5 p-6">
      <header className="glass-shell rounded-card flex flex-wrap items-center justify-between gap-3 px-5 py-3">
        <div>
          <p className="text-caption font-semibold tracking-wide text-std-rigid">Design system · duyệt 10/12/2026</p>
          <h1 className="text-title font-semibold">Kiểm toán áo đường · /dev/ui</h1>
        </div>
        <FxToggle />
      </header>

      <Section id="colors" title="Màu và bề mặt">
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
          {SWATCHES.map((s) => (
            <div key={s.name} className="grid gap-1">
              <div className={`${s.className} rim h-10 rounded-control`} />
              <code className="font-mono text-caption text-ink-2">{s.name}</code>
            </div>
          ))}
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="glass rounded-card p-4 text-dense">glass: panel có số (độ đục ≥ .40)</div>
          <div className="glass-2 rounded-card p-4 text-dense">glass-2: nút phụ, tab đang mở</div>
          <div className="plate rounded-card p-4 text-dense">plate: nền đặc cho biểu đồ, sơ đồ</div>
        </div>
      </Section>

      <Section id="type" title="Chữ và ký hiệu">
        <div className="grid gap-2">
          <p className="text-display font-semibold">Kiểm toán kết cấu áo đường cứng</p>
          <p className="text-title">Tiêu đề · Tấm bê tông xi măng</p>
          <p className="text-body">Nội dung 14px: Ứng suất kéo uốn do tải trọng xe gây ra tại vị trí giữa cạnh dọc tấm.</p>
          <p className="text-dense text-ink-2">Bảng dày 13px · chữ trên kính không nhỏ hơn 13px</p>
          <p className="text-body">
            Ký hiệu: <Sym sub="pr">σ</Sym>, <Sym sub="tmax">σ</Sym>, <Sym sub="t">k</Sym>, <Sym sub="f">k</Sym>,{" "}
            <Sym sub="c">h</Sym>, <Sym sub="r">f</Sym>, <Sym sub="t">E</Sym>, <Sym sub="0">E</Sym>, <Sym sub="e">N</Sym>,{" "}
            <Sym sub="r">γ</Sym>, <Sym sub="c">α</Sym>
          </p>
          <p className="font-mono text-dense text-ink-2">JetBrains Mono · 0,979373 · 1.234.567,89</p>
        </div>
      </Section>

      <Section id="status" title="Trạng thái và nguồn gốc số liệu">
        <div className="flex flex-wrap gap-2">
          <StatusBadge status="pass" />
          <StatusBadge status="near" />
          <StatusBadge status="fail" />
          <StatusBadge status="na" />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <ProvenanceTag kind="standard" />
          <ProvenanceTag kind="engineer-choice" />
          <ProvenanceTag kind="engineering-judgment" />
          <ProvenanceTag kind="assumption" />
          <ProvenanceTag kind="errata" />
        </div>
      </Section>

      <Section id="checks" title="Thẻ kết luận (số minh họa)">
        <div className="grid gap-3 md:grid-cols-3">
          <CheckCard
            code="ĐK1"
            title="Kéo uốn do tải trọng và nhiệt"
            verdict="pass"
            ratio={0.82}
            formula={
              <>
                <Sym sub="r">γ</Sym>(<Sym sub="pr">σ</Sym> + <Sym sub="tr">σ</Sym>) ≤ <Sym sub="r">f</Sym>
              </>
            }
          />
          <CheckCard code="ĐK2" title="Tải trọng nặng nhất và nhiệt lớn nhất" verdict="pass" ratio={0.979} />
          <CheckCard code="ĐK3" title="Móng gia cố" verdict="fail" ratio={1.064} />
        </div>
      </Section>

      <Section id="inputs" title="Nhập liệu">
        <TabsRoot defaultValue="slab">
          <TabsList>
            <TabsTab value="slab">Tấm BTXM</TabsTab>
            <TabsTab value="subgrade">Nền đất</TabsTab>
          </TabsList>
          <TabsPanel value="slab">
            <FieldGroup title="Tấm BTXM" summary={`h_c = ${hc === null ? "—" : formatNumber(hc)} m`}>
              <div className="grid gap-3 sm:grid-cols-3">
                <NumberField
                  label={<>Chiều dày tấm <Sym sub="c">h</Sym></>}
                  unit="m"
                  value={hc}
                  onValueChange={setHc}
                  required
                  range={{ min: 0.18, max: 0.35 }}
                  hint={<ClauseHint clause="Chú thích điều khoản">Khoảng 0,18–0,35 m ở đây chỉ để minh họa ô đỏ, không phải giới hạn của TCCS.</ClauseHint>}
                />
                <NumberField
                  label={<>Cường độ kéo uốn <Sym sub="r">f</Sym></>}
                  unit="MPa"
                  value={fr}
                  onValueChange={setFr}
                  advisory={{ min: 4.5 }}
                />
                <NumberField
                  label={<>Gradient nhiệt <Sym sub="g">T</Sym></>}
                  unit="°C/cm"
                  factor={0.01}
                  value={tg}
                  onValueChange={setTg}
                />
              </div>
              <p className="text-caption text-ink-2" data-testid="internal-values">
                Giá trị nội bộ: h_c = {String(hc)} m · f_r = {String(fr)} MPa · T_g = {String(tg)} °C/m
              </p>
            </FieldGroup>
          </TabsPanel>
          <TabsPanel value="subgrade">
            <FieldGroup title="Nền đất">
              {/* Nơi gọi bỏ qua giá trị lỗi (cách màn hình phương án sẽ dùng): ô vẫn giữ chữ đang gõ. */}
              <NumberField
                label={<>Mô đun nền <Sym sub="0">E</Sym></>}
                unit="MPa"
                value={e0}
                range={{ min: 1 }}
                onValueChange={(v, s) => {
                  if (s.level !== "error") setE0(v);
                }}
              />
              <p className="text-caption text-ink-2" data-testid="e0-value">
                E_0 đưa vào lõi = {String(e0)}
              </p>
            </FieldGroup>
          </TabsPanel>
        </TabsRoot>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="primary">Tính lại</Button>
          <Button>Mở dự án</Button>
          <Button variant="ghost">Hủy</Button>
        </div>
      </Section>

      <Section id="core" title="Lõi tính chạy trong trình duyệt">
        <p className="mb-3 text-dense text-ink-2">Bảng tra TCCS 39:2022 đọc và kiểm schema ngay trên trình duyệt.</p>
        <CoreCheck />
      </Section>
    </div>
  );
}
