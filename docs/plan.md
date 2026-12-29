# Kế hoạch xây dựng Web App kiểm toán áo đường (TCCS 39:2022 và TCCS 38:2022)

Dec 10, 2026 · anh Yan (kỹ sư)

## Mục tiêu và phạm vi

Mục tiêu: chuyển bảng tính kiểm toán hiện có (7 sheet, kiểm chứng với Ví dụ B.1, B.2 của TCCS 39:2022) thành một web app chạy độc lập. Kết quả của app phải **trùng với bảng tính** (sai số ≤ 0,1%), đồng thời thêm được những việc bảng tính làm kém: nhiều phương án cho một dự án, tối ưu tự động, xuất thuyết minh.

Người dùng: **giai đoạn đầu phục vụ nội bộ** (kỹ sư thiết kế, thẩm tra trong công ty); **giai đoạn sau mở cho cộng đồng**. Vì vậy kiến trúc phải thêm được tài khoản, lưu dự án trên máy chủ và quản lý phiên bản dữ liệu mà không phải viết lại lõi.

| Nhóm chức năng | Có trong v1 | Căn cứ / ghi chú |
| --- | --- | --- |
| Làm mới: tấm 1 lớp trên móng hạt | Có | Điều 8.3 |
| Làm mới: tấm 2 lớp tách rời trên móng có chất liên kết | Có | Điều 8.4, ĐK3 cho móng BT nghèo / BTĐL |
| Cải tạo: tấm BTXM mới trên mặt đường nhựa cũ | Có | Điều 8.3.4, E\_t từ đo võng FWD hoặc Benkelman |
| Quy đổi N\_e từ phổ trục cân xe hoặc thành phần xe dự báo | Có | Phụ lục A |
| Kiểm tra cấu tạo, đề xuất khe nối, thanh truyền lực | Có | Điều 4, 5, 6; Bảng 5, 6 |
| Tối ưu chiều dày và chi phí theo đơn giá | Có | Mở rộng từ sheet Tối ưu h\_c và Kịch bản tải trung bình |
| Xuất thuyết minh DOCX / PDF và file Excel kiểm tra | Có | Thay sheet Thuyết minh |
| Tấm BTXM tăng cường trên tấm BTXM cũ | **Không** | Đã chốt: ngoài phạm vi (TCCS 39:2022 không áp dụng) |
| BTXM cốt thép liên tục (CRCP), thiết kế thoát nước (Điều 7) | Không | Ngoài phạm vi bảng tính gốc |
| Áo đường mềm theo TCCS 38:2022 | Giai đoạn 2 (đã chốt) | Package `tccs38` riêng; dùng chung dữ liệu giao thông đầu vào, sổ đơn giá, bộ tối ưu, xuất hồ sơ |

### Quyết định đã chốt (10/12/2026)

| Hạng mục | Quyết định | Hệ quả cho kế hoạch |
| --- | --- | --- |
| Tên dự án | KiemToanAoDuong | Phần mềm kiểm toán cả áo đường cứng và áo đường mềm; repo `KiemToanAoDuong` |
| Cải tạo | Chỉ BTXM trên mặt đường nhựa cũ | Giữ KB3; không làm BTXM trên BTXM cũ |
| Lộ trình tiêu chuẩn | GĐ1: áo đường cứng TCCS 39:2022 → GĐ2: áo đường mềm TCCS 38:2022 | Ngay từ GĐ1, tách phần dùng chung (giao thông đầu vào, đơn giá, tối ưu, báo cáo) khỏi phần riêng của từng tiêu chuẩn |
| Ngôn ngữ | Toàn bộ TypeScript (chốt lại, bỏ Rust) | Một ngôn ngữ cho lõi tính, giao diện và máy chủ; lõi vẫn là các package thuần, kiểm thử độc lập |
| Người dùng | Giai đoạn đầu nội bộ; giai đoạn sau phục vụ cộng đồng, miễn phí | Giai đoạn đầu lưu dự án bằng file; giai đoạn cộng đồng thêm máy chủ, tài khoản, điều khoản sử dụng; không cần cổng thanh toán, ưu tiên hạ tầng chi phí thấp |
| QLDA YFASTER | Không tích hợp | Bỏ mọi phụ thuộc và API riêng cho QLDA YFASTER |
| Đơn giá | Nạp giá công bố của Sở Xây dựng (ưu tiên TP.HCM) hoặc báo giá nhà cung cấp | Sổ đơn giá ghi rõ nguồn, kỳ công bố, ngày hiệu lực |
| Phần mềm dự toán | G8 | Xuất bảng khối lượng theo mẫu nhập của G8 (cần file mẫu thật) |
| Tải trọng tiêu chuẩn đường KCN (dự án mẫu) | 120 kN | Căn cứ 7.4 TCCS 38 (không phải 7.3: trục ≥ 120 kN chỉ ≈ 2%), nên **phải có văn bản CĐT chấp thuận**; bảng tính phải quy đổi N về đúng trục 120 kN, khi đó kết cấu hiện tại thiếu 4,6% → cần tăng chiều dày |
| Mã nguồn giai đoạn cộng đồng | Mã nguồn mở | Repo để private trong GĐ1–2, mở khi vào P8. Chọn giấy phép trước P8 (đề xuất: Apache-2.0 nếu muốn người khác dùng lại tự do; AGPL-3.0 nếu muốn bản sửa chạy trên máy chủ cũng phải công bố mã). Mã và dữ liệu tách giấy phép: `data/*.json` trích từ TCCS chỉ giữ số hiệu điều khoản và hệ số cần cho tính toán, không chép nguyên văn; không đưa PDF tiêu chuẩn, hồ sơ dự án thật hay đơn giá nhà cung cấp vào repo |

## Kiến trúc và công nghệ

Nguyên tắc kiến trúc: **lõi tính toán tách khỏi giao diện**. Toàn bộ công thức nằm trong các package TypeScript thuần (không phụ thuộc UI, DB, mạng), mỗi tiêu chuẩn một package. Web, bộ tối ưu, xuất hồ sơ, CLI và máy chủ giai đoạn cộng đồng đều gọi cùng một lõi. Nhờ vậy lõi kiểm thử được độc lập bằng Ví dụ B.1, B.2 và các case từ bảng tính, và module TCCS 38:2022 sau này chỉ là thêm một package.

```mermaid
flowchart TB
  web["Giao diện web<br/>Next.js, nhập liệu, kết luận tức thì"]
  opt["Bộ tối ưu<br/>Web Worker, lưới phương án, Pareto"]
  rep["Xuất hồ sơ<br/>DOCX, PDF, XLSX có công thức, file G8"]
  ext["Mở rộng sau<br/>Cộng đồng miễn phí, máy chủ, CLI"]
  subgraph core["Lõi TypeScript · package tccs39, tccs38 (hàm thuần, không phụ thuộc UI)"]
    m1[traffic] --- m2[materials] --- m3[foundation] --- m4[model83] --- m5[model84]
    m6[thermal] --- m7["checks ĐK1–3"] --- m8[constructive] --- m9[joints] --- m10["cost, optimizer"]
  end
  data[("Bảng tra và toán đồ có phiên bản<br/>data/*.json, mỗi hệ số có nguồn")]
  gold["Golden test<br/>Ví dụ của tiêu chuẩn + case bảng tính"]
  web --> core
  opt --> core
  rep --> core
  ext -.-> core
  data -- "cấp hệ số tra bảng" --> core
  gold -- "đối chiếu kết quả" --> core
```

Mọi kênh gọi cùng một lõi; lõi chỉ đọc hệ số từ bảng tra có nguồn và chỉ được coi là đúng khi khớp golden test.

### Công nghệ đã chốt: toàn bộ TypeScript

Anh đã chốt quay lại phương án ban đầu: một ngôn ngữ TypeScript cho lõi tính, giao diện và máy chủ. Lõi vẫn là các package thuần (không phụ thuộc UI, DB, mạng), nên vẫn kiểm thử độc lập bằng golden test và vẫn chuyển được sang ngôn ngữ khác về sau, dùng chính bộ golden làm chuẩn đối chiếu.

- **Lõi**: TypeScript strict, Zod cho schema đầu vào/ra (sinh luôn kiểu), Vitest + fast-check cho test.
- **Giao diện**: Next.js (App Router) + React, Tailwind + shadcn/ui, thư viện biểu đồ JS; bộ tối ưu chạy trong Web Worker để giao diện không bị đứng.
- **Xuất hồ sơ**: thư viện `docx` (DOCX), `exceljs` (XLSX có công thức thật), PDF; file nhập G8.
- **Giai đoạn cộng đồng (miễn phí)**: API trên Next.js hoặc Node riêng + PostgreSQL (ví dụ Neon), đăng nhập. Tính toán vẫn chạy trên trình duyệt của người dùng, máy chủ chỉ lưu dự án — giữ chi phí vận hành thấp khi không thu phí.

So với phương án Rust: được một ngôn ngữ, ít bước build, Claude Code hỗ trợ mạnh nhất, nhanh hơn khoảng 3 tuần; mất độ chặt kiểu dữ liệu của Rust → bù bằng TypeScript strict, Zod ở mọi biên, cấm `any` trong lõi và golden test.

Lưu dự án giai đoạn đầu bằng file JSON (tải lên / tải về), trong file ghi **phiên bản lõi và phiên bản bảng tra** để mở lại vẫn ra đúng số cũ.

### Cấu trúc repo

```
KiemToanAoDuong/
├─ CLAUDE.md                  # quy tắc miền + quy ước code cho Claude Code
├─ package.json, pnpm-workspace.yaml   # monorepo pnpm
├─ packages/
│  ├─ pave-common/            # đơn vị, trace/warning, giao thông đầu vào, sổ đơn giá, chi phí, mô hình dự án
│  ├─ nomograms/              # dữ liệu số hóa toán đồ (TCCS 38: Hình 2, 4–8) + hàm nội suy, có phiên bản và sai số đã đo
│  ├─ tccs39/                 # áo đường cứng: traffic, materials, foundation, model83, model84, thermal, checks, constructive, joints
│  │  ├─ data/*.json          # bảng tra TCCS 39:2022 có phiên bản và nguồn
│  │  └─ test/golden/*.json   # B.1, B.2, case bảng tính
│  ├─ tccs38/                 # áo đường mềm — giai đoạn 2
│  ├─ optimizer/              # duyệt lưới, Pareto, độ nhạy — dùng chung cho 38 và 39
│  ├─ report/                 # DOCX, PDF, XLSX, file nhập G8
│  └─ cli/                    # chạy hàng loạt từ JSON: kiểm tra, nghiên cứu
├─ apps/web/                  # Next.js + React, gọi thẳng các package lõi
├─ apps/server/               # giai đoạn cộng đồng: API, tài khoản, lưu dự án
└─ docs/{plan.md,formulas.md,decisions/}   # kế hoạch, truy vết công thức → điều khoản, ADR
```

## Lõi tính toán (package tccs39)

Lõi được dựng lại từ chuỗi công thức đã kiểm chứng trong sheet Kiem Toan Ao Duong Cung, Quy Doi Truc Xe (Ne), Toi Uu h\_c và bản sao Python trước đây. Mỗi module là hàm thuần: đầu vào có kiểu, đầu ra có kiểu, kèm **bảng truy vết** (tên đại lượng, giá trị, đơn vị, công thức, điều khoản) để in thẳng vào thuyết minh.

| Module | Nội dung | Căn cứ TCCS 39:2022 | Nguồn trong bảng tính |
| --- | --- | --- | --- |
| `traffic` | N\_s1, N\_e từ phổ trục hoặc thành phần xe; γ\_r theo cấp đường; phân loại quy mô giao thông | Phụ lục A, Bảng A.2 (η), Bảng 9, Bảng 10 | Quy Doi Truc Xe (Ne) D8:D33, mục IV |
| `materials` | f\_r, E\_c, μ\_c, α\_c theo loại cốt liệu; E\_b, f\_br móng; tra k\_c, γ min/max | Bảng 11 và các bảng vật liệu liên quan | Du Lieu Tham Khao G15:I19 |
| `foundation` | E\_t tương đương từ các lớp hạt và E\_0; E\_t = E\_0 khi h\_x = 0; nhánh cải tạo lấy E\_t từ đo võng | CT (12)–(15), Điều 8.3.4 | Kiem Toan D59:D72 |
| `model83` | Ứng suất tải trọng tấm một lớp | CT (10), (11), (16) | Kiem Toan D75:D80 |
| `model84` | Tấm hai lớp tách rời: D\_b, r\_g, k\_n, r\_β, ζ; σps, σbps | Điều 8.4, CT (25) | Kiem Toan D77:D85 |
| `thermal` | σtmax, B\_L, C\_L, k\_t; chặn k\_t ≥ 0 và k\_t = 0 khi σtmax ≤ 0 | CT (20)–(24) | Kiem Toan D86:D88, Toi Uu K:N |
| `checks` | ĐK1 (6), ĐK2 (7), ĐK3 (8); tỷ lệ sử dụng % | CT (6)–(8) | Kiem Toan D91:D103 |
| `constructive` | h\_c tối thiểu, h móng, kích thước tấm L/B, B\_pxc, dowel | Bảng 2, 3, 5, 6 | Kiem Toan D107:D124 |
| `joints` | Khe co, khe dãn, khe dọc, vị trí bắt buộc, vật liệu chèn | Điều 6.2–6.4, Hình 11 | Kiem Toan D128:D135 |
| `cost` | Khối lượng /m² theo công tác; đơn giá lấy từ sổ đơn giá có nguồn; tổng chi phí; bảng khối lượng để xuất sang dự toán (nằm trong `pave-common`) | Không thuộc TCCS — giá công bố của Sở Xây dựng, báo giá nhà cung cấp (xem mục Sổ đơn giá) | Kich Ban Tai Trung Binh H5:L12 |
| `optimizer` | Duyệt lưới phương án, lọc đạt ĐK1–3 và cấu tạo, xếp hạng chi phí | Không thuộc TCCS | Toi Uu h\_c, Kich Ban Tai Trung Binh |

### Quy tắc bắt buộc cho lõi

- **Không hằng số ẩn**. Mọi hệ số tra bảng nằm trong `packages/tccs39/data/*.json`, có trường `source` (bảng/điều), `version` và `note`. Thiếu dữ liệu thì ném `CalcError` có mã lỗi, không đặt giá trị mặc định.
- **Không nuốt lỗi**: đầu vào ngoài khoảng tiêu chuẩn là lỗi có tên, không tính tiếp. Cấm `any` và ép kiểu `as` trong các package lõi.
- **Đơn vị thống nhất**: MPa, m, kN, °C/m. Ở biên API dùng kiểu gắn nhãn (`Mpa`, `Meter`, `Kn`) để không truyền nhầm cm thay cho m. Quy đổi đơn vị nhập (cm, kG/cm²) chỉ ở UI.
- **Tách ba loại giá trị**: (1) theo tiêu chuẩn, (2) kỹ sư chọn trong khoảng tiêu chuẩn cho phép, (3) **nhận định kỹ thuật** ngoài tiêu chuẩn (ví dụ chặn k\_t, chiều sâu cắt khe). Loại (3) gắn cờ `engineeringJudgment: true` và hiện cảnh báo trên báo cáo.
- Schema đầu vào/ra định nghĩa bằng Zod, sinh luôn kiểu TypeScript; mọi kết quả kèm `warnings[]` và `trace[]`.
- Không làm tròn bên trong chuỗi tính; chỉ làm tròn ở lớp hiển thị và báo cáo.
- Phần dùng chung cho TCCS 38 (giao thông đầu vào, đơn giá, trace) nằm ở `pave-common`; công thức quy đổi trục của từng tiêu chuẩn nằm trong package của tiêu chuẩn đó — không giả định hai tiêu chuẩn quy đổi giống nhau.
- Toán đồ của TCCS 38 nằm ở package `nomograms`: dữ liệu số hóa ghi nguồn, phiên bản và sai số đã đo so với ví dụ của tiêu chuẩn.

### Ví dụ chữ ký hàm

```typescript
export function checkRigidPavement(input: PavementInput, data: Tccs39Data): PavementResult
// ném CalcError khi thiếu dữ liệu hoặc đầu vào ngoài khoảng tiêu chuẩn
// PavementInput  { road, traffic, slab, base, subbase?, subgrade, climate, joints }
// PavementResult { stresses, checks: { dk1, dk2, dk3? }, constructive, joints, cost?, trace, warnings }
```

## Kịch bản tính toán

Mỗi dự án chứa nhiều **đoạn tuyến**, mỗi đoạn chứa nhiều **phương án**. Một phương án = một bộ đầu vào đầy đủ + kết quả lõi. Kịch bản quyết định đầu vào nào bắt buộc và nhánh tính nào được gọi.

| Mã | Kịch bản | Đầu vào đặc thù | Nhánh lõi | Kết quả chính |
| --- | --- | --- | --- | --- |
| KB1 | Làm mới — móng hạt (1 lớp) | E\_0, lớp CPĐD | model83 | ĐK1, ĐK2, h\_c tối thiểu |
| KB2 | Làm mới — móng gia cố / BT nghèo (2 lớp tách rời) | h\_b, E\_b, f\_br, lớp BTN cách ly (nếu có) | model84 | ĐK1, ĐK2, ĐK3 |
| KB3 | Cải tạo — BTXM trên mặt đường nhựa cũ | Số liệu đo võng (FWD/Benkelman) theo đoạn đồng nhất, chiều dày BTN cũ, tình trạng hư hỏng | foundation (E\_t từ đo võng) + model83/84 | E\_t đặc trưng theo đoạn, kiểm toán từng đoạn |
| KB4 | Quy đổi N\_e | Phổ trục cân xe hoặc thành phần xe dự báo, t, η | traffic | N\_e, quy mô giao thông, γ\_r đề xuất |
| KB5 | Tối ưu chiều dày + chi phí | Lưới f\_r × h\_c × h\_b × h\_sb, bảng đơn giá | optimizer | Top-N phương án đạt, chi phí /m², đường Pareto |
| KB6 | So sánh phương án | 2–6 phương án đã lưu | — | Bảng so sánh, biểu đồ tỷ lệ sử dụng & chi phí |
| KB7 | Độ nhạy / kiểm tra bền vững | Biên ±% của N\_e, P\_m, E\_0, f\_r | optimizer (chế độ sensitivity) | Phương án còn đạt khi tham số xấu đi |

### Bộ tối ưu (KB5) — thiết kế đề xuất

1. **Biến**: f\_r ∈ {4,5; 5,0; 5,5}; h\_c bước 1 cm trong \[h\_min theo Bảng 2; 0,35 m\]; h\_b, h\_sb theo bội số chiều dày thi công (lớp CTB ≤ 18 cm một lượt theo TCVN 8858:2023), có lựa chọn bỏ lớp móng dưới.
2. **Ràng buộc cứng**: ĐK1–ĐK3 đạt; các kiểm tra cấu tạo đạt; chiều dày nằm trong giới hạn cấu tạo.
3. **Hàm mục tiêu**: chi phí trực tiếp /m² (giai đoạn đầu). Có thể mở rộng thành chi phí vòng đời khi có số liệu duy tu.
4. **Biên an toàn**: cho người dùng đặt ngưỡng tỷ lệ sử dụng tối đa (ví dụ ≤ 95%) để tránh chọn phương án sát 100%.
5. **Kiểm tra bền vững**: mỗi phương án top-N được chạy lại với N\_e = cận trên của quy mô giao thông và P\_m tăng một bậc; gắn nhãn "bền vững / nhạy cảm".
6. **Hiệu năng**: lưới đầy đủ khoảng 3 × 18 × 6 × 5 ≈ 1.600 phương án — duyệt toàn bộ trong Web Worker, chưa cần giải thuật tối ưu phức tạp. Bộ tối ưu viết dạng tổng quát (nhận hàm đánh giá một phương án) để dùng lại cho TCCS 38.

### Lưu ý phản biện về KB3 (cải tạo)

- Kết quả KB3 phụ thuộc mạnh vào cách chia **đoạn đồng nhất** và cách lấy giá trị đặc trưng từ số liệu đo võng. App phải bắt buộc nhập số liệu thô, hiển thị thống kê (trung bình, độ lệch, hệ số biến động) và để kỹ sư chọn — không tự động gán một giá trị E\_t cho cả tuyến.
- Mặt đường nhựa cũ hư hỏng nặng (ổ gà, lún vệt bánh sâu) cần xử lý trước; app chỉ ghi cảnh báo, không thay thế khảo sát hiện trường.
- Cần kiểm tra lại với bản TCCS 39:2022 gốc phần hướng dẫn quy đổi đo võng → E\_t trước khi code nhánh này; trong bảng tính hiện tại nhánh này mới chỉ có ô nhập (D59:D62), **chưa có case kiểm chứng**. Đã đối chiếu bản gốc 27/12/2026: Điều 8.3.4, BT (17)–(19) khớp; cách nghiệm thu thay thế xem mục P6 của lộ trình.

### Sổ đơn giá và xuất sang dự toán

Cần phân biệt ba loại số liệu giá, vì chúng không thay thế được cho nhau:

| Loại | Nguồn | Đặc điểm | Dùng trong app |
| --- | --- | --- | --- |
| Giá vật liệu công bố | Sở Xây dựng tỉnh/thành | Theo địa bàn và kỳ công bố; thường là file PDF; là giá vật liệu, chưa phải giá công tác | Căn cứ nguồn; phân tích độ nhạy khi giá xi măng, bê tông, đá thay đổi |
| Báo giá nhà cung cấp | Bê tông thương phẩm, CPĐD, CTB… | Theo ngày báo giá, có thể là thông tin mật | Như trên; riêng tư theo người dùng |
| Đơn giá tổng hợp theo công tác | Từ dự toán (định mức × giá vật liệu, nhân công, máy) | đ/m³ BTXM, đ/m³ CTB… như sheet Kịch bản tải trung bình | **Đầu vào của module chi phí và bộ tối ưu** |

- **Giai đoạn 1**: lõi chỉ dùng đơn giá tổng hợp theo công tác. Mỗi đơn giá ghi: nguồn (Sở Xây dựng nào — mặc định TP.HCM, số văn bản, kỳ công bố / tên nhà cung cấp, ngày báo giá), ngày hiệu lực, mã hiệu định mức liên quan, người nhập. Đơn giá quá kỳ hoặc chưa có nguồn hiện nhãn "giả định".
- **Nạp giá**: tải lên file công bố của Sở (ưu tiên Sở Xây dựng TP.HCM) hoặc bản chào giá của nhà cung cấp. Giai đoạn đầu dán/nhập bảng; về sau dùng AI trích bảng giá từ file PDF vào sổ giá, kỹ sư duyệt trước khi dùng; cảnh báo khi có kỳ công bố mới.
- **Không tự xây bộ tính dự toán** (định mức × giá) trong app: trùng với G8 và dễ sai khi định mức thay đổi. App làm tốt việc của mình: khối lượng đúng, so sánh phương án đúng.
- **Xuất sang G8**: bảng khối lượng theo công tác (mã hiệu định mức, tên công tác, đơn vị, khối lượng, diễn giải) đúng **mẫu nhập của G8**. Cần một file mẫu thật xuất từ G8 trước P5 — không đoán định dạng. Bảng ánh xạ công tác → mã hiệu định mức do kỹ sư quản lý, ghi rõ văn bản định mức áp dụng.
#### Mẫu G8 đã nhận (`DT_1m2 BTXM.xls`, 10/12/2026)

- File là dự toán G8 đầy đủ (56 sheet). App chỉ cần sinh **sheet "Công trình"**: STT, Ký hiệu bản vẽ, Mã hiệu định mức, Mã hiệu vữa, Mã hiệu công tác, Tên công tác, Đơn vị, dòng diễn giải "KL: …", Khối lượng. Các sheet hao phí, giá, tổng hợp do G8 tự tính, đúng nguyên tắc "không tự xây bộ dự toán".
- Căn cứ trong file: định mức 38/2026/TT-BXD (G8 ghi `GM38_2026`), ca máy theo TT 37/2026/TT-BXD, nhân công theo HD 8330/SXD-QLHĐXD năm 2026. Bảng ánh xạ phải ghi phiên bản này, kiểm tra hiệu lực trước mỗi lần phát hành.
- Ánh xạ lớp → mã hiệu rút từ mẫu (7 công tác/1 m²): đắp nền AB.64124; vải ĐKT AL.16121; CPĐD lớp dưới AD.11232; CPĐD gia cố XM AD.12310; BTXM AF.15410/AF.15416 (vữa C3226); khe co AL.24420; cắt khe dọc AL.24320.
- **Khối lượng trong mẫu là số giả định, chưa tính theo kết cấu**: BTXM 1 m³/m² (đúng phải là h_c, ví dụ 0,26 m³/m²); khe co và khe dọc 1 m/m² (đúng phải là 1/L và 1/B, ví dụ tấm 5×4,5 m → 0,20 và 0,22 m/m²). App sinh khối lượng từ h_c, chiều dày móng, kích thước tấm, nên đây chính là giá trị gia tăng.
- **Cần kỹ sư xác nhận mã hiệu**: AF.15416 là bê tông đổ thủ công bằng máy trộn; AL.24420/AL.24320 trong G8 ghi là khe của đường bê tông đầm lăn (RCC). Nếu thi công BTXM thông thường bằng máy rải, có thể phải dùng mã khác. Bảng giá tháng trong mẫu đang để 0, nên mẫu chỉ dùng để lấy cấu trúc, không dùng để lấy đơn giá.

- **Giai đoạn cộng đồng**: giá công bố (nguồn công khai) có thể dùng chung; báo giá nhà cung cấp và đơn giá tổng hợp là dữ liệu riêng của từng người dùng/tổ chức, không chia sẻ mặc định.

## Giao diện người dùng

Định hướng: công cụ kỹ thuật chuyên nghiệp, mật độ thông tin cao nhưng rõ ràng — gần với phần mềm thiết kế hơn là trang web giới thiệu. Ưu tiên màn hình rộng (laptop / màn hình kép), vẫn xem được kết quả trên điện thoại.

### Cấu trúc điều hướng

- **Dự án** → danh sách đoạn tuyến, thông tin chung (tên, chủ đầu tư, địa điểm, người lập, người kiểm).
- **Đoạn tuyến** → danh sách phương án, kịch bản (KB1–KB3), dữ liệu giao thông dùng chung (KB4).
- **Phương án** → màn hình làm việc chính.
- **Tối ưu / So sánh** → KB5–KB7.
- **Thư viện** → bảng tra TCCS (chỉ đọc, ghi phiên bản); sổ đơn giá (giá công bố Sở Xây dựng, báo giá nhà cung cấp, đơn giá tổng hợp — mỗi dòng có nguồn, kỳ, ngày hiệu lực); bảng ánh xạ công tác → mã hiệu định mức.

### Màn hình làm việc chính (một phương án)

| Vùng | Nội dung |
| --- | --- |
| Trái — nhập liệu | Các nhóm thu gọn được: Đường & giao thông, Tấm BTXM, Móng trên, Móng dưới, Nền đất, Khe nối. Mỗi ô có đơn vị, khoảng cho phép theo tiêu chuẩn, chú thích điều khoản khi rê chuột; giá trị ngoài khoảng tô vàng / đỏ ngay khi gõ |
| Phải trên — kết luận | Thẻ ĐK1 / ĐK2 / ĐK3 với tỷ lệ sử dụng %, màu ĐẠT / KHÔNG ĐẠT, kết luận cấu tạo, h\_c thiết kế; mọi thay đổi tính lại tức thì |
| Phải giữa — đề xuất | Khi không đạt: chỉ ra điều kiện vi phạm và các hướng chỉnh (tăng h\_c, tăng f\_r, đổi móng…) kèm mức thay đổi tối thiểu để đạt — tự động hóa đúng việc đã làm thủ công trong bảng tính |
| Phải dưới — chi tiết | Tab: Bảng truy vết công thức · Sơ đồ kết cấu áo đường vẽ theo tỷ lệ · Bố trí khe & thanh truyền lực · Chi phí |

### Các màn hình khác

- **Quy đổi N\_e**: bảng nhập phổ trục / thành phần xe kiểu bảng tính (dán từ Excel được), biểu đồ đóng góp của từng loại xe vào N\_e.
- **Tối ưu**: thanh trượt khoảng biến, ngưỡng tỷ lệ sử dụng; biểu đồ tán xạ chi phí – tỷ lệ sử dụng lớn nhất, đánh dấu đường Pareto; bảng top-N có nút "Lưu thành phương án".
- **So sánh**: bảng cột song song, tô chênh lệch so với phương án gốc; biểu đồ cột chi phí và tỷ lệ sử dụng.
- **Xuất**: thuyết minh DOCX (8 mục như sheet Thuyet Minh Kiem Toan, có bảng truy vết, sơ đồ kết cấu), PDF, file Excel kiểm tra có công thức để thẩm tra đối chiếu, **bảng khối lượng theo mẫu nhập của G8**, JSON dự án.

### Chi tiết trải nghiệm đáng làm từ đầu

- Nhập số theo kiểu Việt Nam (dấu phẩy thập phân) và kiểu quốc tế đều được; hiển thị thống nhất.
- Hoàn tác / làm lại; lịch sử phiên bản của phương án.
- Nhãn "Nhận định kỹ thuật" tách biệt với "Theo TCCS" ở mọi nơi hiển thị kết quả.
- Toàn bộ giao diện tiếng Việt; ký hiệu giữ đúng như tiêu chuẩn (σpr, k\_t, E\_t…).

### Bổ sung khi mở cho cộng đồng

- Đăng nhập; dự án lưu trên máy chủ, vẫn giữ được chế độ tính offline trên trình duyệt.
- Chia sẻ dự án bằng liên kết chỉ xem, phục vụ thẩm tra.
- File dự án, màn hình và Excel thẩm tra ghi phiên bản lõi, màn hình và file dự án ghi cả phiên bản bảng tra. Thuyết minh nộp chỉ ghi tiêu chuẩn áp dụng, không nhắc phần mềm (anh Yan, 27/12/2026).
- Điều khoản sử dụng và miễn trừ trách nhiệm hiển thị trước lần dùng đầu và in trên thuyết minh.
- Kênh góp ý / báo lỗi công thức có kèm file dự án để tái hiện.

## Kiểm thử và kiểm chứng

Đây là phần quyết định app có dùng được cho hồ sơ thật hay không. Nguyên tắc: **viết golden test trước, code sau** — Claude Code chỉ được coi một module là xong khi toàn bộ golden test của module đó đạt.

### Bộ golden test

| Nhóm | Nguồn | Nội dung so khớp | Dung sai |
| --- | --- | --- | --- |
| G1 | Ví dụ B.1 TCCS 39:2022 | Toàn bộ đại lượng trung gian và kết luận | ≤ 0,1% hoặc đúng số chữ số in trong ví dụ |
| G2 | Ví dụ B.2 TCCS 39:2022 (mô hình 8.4) | D\_b, r\_g, k\_n, σps, σbps, σtmax, k\_t, ĐK1–3 (giữ α\_c = 10·10⁻⁶ như ví dụ đã tính) | như G1 |
| G2b | Ví dụ B.2, α\_c tra Bảng 10 (11·10⁻⁶) | σtmax, k\_t, ĐK1, ĐK2 | 0,1% so với bảng tính |
| G3 | Bảng tính hiện hành (bản 07/12/2026 10:53) — cấp III, P\_m 180 kN | ĐK1 97,9%; ĐK2 90,7% (đạt); kèm biến thể G3b (BT nghèo + BTN cách ly), G3c (8.3 hai lớp hạt) | ≤ 0,1% |
| G3d | Trạng thái cũ của bảng tính (chờ file đầu vào) | ĐK1 96,9%; ĐK2 106,4% (không đạt) | ≤ 0,1% — thêm khi có file, không chặn P1 |
| G4 | Kich Ban Tai Trung Binh (revision 155) — 7 phương án TB-1…TB-7 + phương án đang nhập | Tỷ lệ sử dụng, chi phí /m² (TB-2: ĐK1 84,5%, ĐK2 76,5%; số 86,7% trước đây là trạng thái E_0 = 40) | ≤ 0,1%; chi phí ≤ 1 đ |
| G5 | Toi Uu h\_c — 18 dòng h\_c 0,18–0,35 | σpr, σtmax, k\_t, kết luận từng dòng, h\_min | ≤ 0,1% |
| G6 | Quy Doi Truc Xe (Ne) — cả hai cách tính | N\_s1, N\_e theo phổ trục và theo thành phần xe | ≤ 0,1% |

Cách lấy dữ liệu: xuất các sheet ra JSON một lần (đầu vào + toàn bộ ô kết quả trung gian), lưu vào `test/golden/`, ghi rõ ngày xuất và revision bảng tính. Khi sửa bảng tính hoặc phát hiện lỗi công thức, cập nhật golden kèm ghi chú lý do — không sửa golden để test "cho qua".

### Các lớp kiểm thử khác

- **Unit test từng công thức** (Vitest): mỗi CT (10)–(25) một test với giá trị tính tay; so sánh số thực bằng sai số tương đối (helper chung), không so bằng `===`.
- **Property test** (fast-check): tăng h\_c thì σpr không tăng; tăng E\_0 thì E\_t không giảm; k\_t luôn ≥ 0; tăng N\_e thì kf không giảm. Các tính chất này bắt lỗi dấu và lỗi đơn vị mà golden test có thể bỏ sót.
- **Kiểm tra biên**: h\_x = 0, σtmax ≤ 0, N\_e ở ranh giới giữa hai quy mô giao thông, đầu vào ngoài khoảng tiêu chuẩn (phải ném lỗi có tên, không tính tiếp).
- **Snapshot bảng truy vết** (Vitest snapshot): thay đổi bất kỳ dòng trace nào đều hiện rõ khi review.
- **Toán đồ (giai đoạn 2)**: mỗi toán đồ TCCS 38 đối chiếu với các giá trị tra trong Ví dụ D.1, D.2, dung sai ±3%; ghi sai số đo được vào dữ liệu toán đồ.
- **E2E (Playwright)**: nhập phương án G3 trên giao diện → kết quả hiển thị khớp; xuất DOCX/XLSX mở được và có số liệu đúng.
- **Đối chiếu chéo Excel**: file Excel xuất ra có công thức; mở bằng LibreOffice headless trong CI, tính lại và so với kết quả lõi.

### CI

GitHub Actions chạy ESLint, `tsc --noEmit`, Vitest và Playwright ở mỗi push. Nhánh `main` bị khóa nếu golden test đỏ. Độ phủ dòng lệnh (Vitest coverage) cho package `tccs39` mục tiêu ≥ 95%.

## Lộ trình triển khai theo giai đoạn

Thời lượng là ước tính thô cho một người làm bán thời gian cùng Claude Code. Mỗi giai đoạn kết thúc bằng một bản chạy được và một bộ test xanh; không chuyển giai đoạn khi tiêu chí hoàn thành chưa đạt.

| GĐ | Nội dung | Sản phẩm bàn giao | Tiêu chí hoàn thành | Ước tính |
| --- | --- | --- | --- | --- |
| **Giai đoạn 1 — áo đường cứng, nội bộ** |  |  |  |  |
| P0 | Chuẩn bị: monorepo pnpm, CI, trích golden và bảng tra, viết CLAUDE.md | Repo có CI xanh, `data/*.json`, `test/golden/*.json`, `docs/formulas.md` | Mọi hệ số tra bảng có nguồn; golden G1–G6 đủ đầu vào và kết quả | 3–5 ngày |
| P1 | Lõi tính KB1, KB2 | Package `tccs39`: traffic, materials, foundation, model83, model84, thermal, checks | G1, G2, G3, G5 đạt; property test đạt | 1–2 tuần |
| P2 | Cấu tạo, khe nối, N\_e đầy đủ, sổ đơn giá, chi phí | constructive, joints, traffic (2 cách); `pave-common` gồm sổ đơn giá có nguồn và cost | G4, G6 đạt; kết luận cấu tạo khớp bảng tính | 1 tuần |
| P3 | Giao diện MVP | Màn hình dự án → đoạn → phương án, nhập liệu, kết luận tức thì, lưu/mở JSON | E2E nhập G3 ra đúng kết quả; dùng thử với 1 dự án thật | 1–2 tuần |
| P4 | Tối ưu và so sánh | Package `optimizer` (tổng quát), chạy trong Web Worker; màn hình Tối ưu, So sánh, độ nhạy | Tìm lại được phương án rẻ nhất như sheet Kịch bản tải trung bình; lưới đầy đủ < 2 s | 1 tuần |
| P5 | Xuất hồ sơ | DOCX thuyết minh, PDF, XLSX có công thức, file nhập G8 | Thuyết minh đủ 8 mục; XLSX tính lại trong LibreOffice khớp lõi; file nhập được vào G8 thật | 1–1,5 tuần |
| P6 | Cải tạo (KB3), phát hành nội bộ | Nhánh đo võng → E\_t theo đoạn đồng nhất; triển khai; hướng dẫn sử dụng | Bộ số liệu đo võng (ví dụ đã công bố, không có thì giả định và ghi rõ) được agent độc lập tính lại từng bước theo tiêu chuẩn, không xem code, lệch phần mềm ≤ 0,1%; anh Yan xem báo cáo. KB3 gắn nhãn "chưa đối chiếu hồ sơ thực tế" đến khi có dự án đo võng thật (anh Yan, 27/12/2026) | 1–2 tuần |
| **Giai đoạn 2 — áo đường mềm** |  |  |  |  |
| P7 | Module TCCS 38:2022 | Package `nomograms` (toán đồ Hình 2, 4–8) và `tccs38`, màn hình nhập kết cấu áo đường mềm, thuyết minh riêng | Golden từ Ví dụ D.1, D.2, Bảng A.2, A.4.3; toán đồ lệch ≤ ±3% so với ví dụ; đã xử lý các phát hiện ở mục Rà soát bảng tính áo đường mềm | 3–5 tuần (ước tính thô) |
| **Giai đoạn 3 — cộng đồng, miễn phí** |  |  |  |  |
| P8 | Mở cho cộng đồng | `apps/server` (API + PostgreSQL), tài khoản, lưu và chia sẻ dự án, điều khoản sử dụng, kênh báo lỗi | Đã tham vấn pháp lý về trách nhiệm và bản quyền nội dung tiêu chuẩn; dự án cũ mở lại ra đúng số | Chưa ước tính |

Tổng giai đoạn 1: khoảng 7–10 tuần bán thời gian. Rủi ro trễ lớn nhất: P0 (trích golden đầy đủ), P6 (tiêu chuẩn thiếu quy định xử lý số liệu đo võng) và P7 (số hóa, kiểm định toán đồ).

### Prompt mẫu cho Claude Code theo từng giai đoạn

Dán nguyên văn, sửa phần trong ngoặc nhọn nếu cần. Mỗi prompt yêu cầu Claude Code lập kế hoạch trước (Plan mode) rồi mới code.

**P0 — Khởi tạo**

```text
Đọc CLAUDE.md và docs/plan.md. Khởi tạo monorepo pnpm KiemToanAoDuong: packages/pave-common, tccs39, optimizer, report, cli (TypeScript strict, Vitest, fast-check, Zod); apps/web (Next.js App Router, Tailwind, shadcn/ui). GitHub Actions chạy ESLint, tsc --noEmit, Vitest.
Từ file {đường dẫn xlsx} trích các bảng tra trong sheet Du Lieu Tham Khao ra packages/tccs39/data/*.json, mỗi bản ghi có source/version/note. Liệt kê những hệ số không xác định được nguồn thay vì tự điền. Chưa viết công thức nào.
```

**P1 — Lõi tính**

```text
Đọc CLAUDE.md và docs/formulas.md. Viết test trước cho các module foundation, model83, model84, thermal, checks trong packages/tccs39, dựa trên test/golden/G1, G2, G3, G5.
Sau đó cài đặt từng module cho đến khi test đạt, sai số tương đối 0,1%. Không any, không ép kiểu as trong lõi. Mỗi hàm ghi trace (ký hiệu, giá trị, đơn vị, công thức, điều khoản).
Không thêm hệ số ngoài data/. Nếu kết quả lệch golden, dừng lại và báo cáo đại lượng trung gian đầu tiên bị lệch, không sửa golden.
```

**P2 — Cấu tạo, khe nối, N\_e, sổ đơn giá**

```text
Cài đặt constructive (Bảng 2, 3, 5, 6), joints (Điều 6.2–6.4), traffic với 2 cách tính N_e trong tccs39. Trong pave-common: sổ đơn giá (mỗi dòng có nguồn, kỳ công bố, ngày hiệu lực, mã hiệu định mức, cờ giả định; mặc định nguồn Sở Xây dựng TP.HCM) và module cost.
Test với golden G4, G6 và các kết luận cấu tạo trong G3. Đánh dấu engineeringJudgment cho mọi quy tắc không trích được từ điều khoản cụ thể.
```

**P3 — Giao** **diện MVP**

```text
Đọc mục "Giao diện người dùng" trong docs/plan.md.
Dựng apps/web: danh sách dự án → đoạn tuyến → phương án; form nhập chia nhóm theo Zod schema của tccs39; panel kết luận ĐK1–3 cập nhật tức thì; lưu/mở dự án dạng JSON có ghi phiên bản lõi và bảng tra.
Toàn bộ giao diện tiếng Việt, nhận cả dấu phẩy thập phân. Viết test Playwright nhập case G3 và kiểm tra kết quả hiển thị.
```

**P4 — Tối ưu và so sánh**

```text
Cài đặt packages/optimizer dạng tổng quát: nhận hàm đánh giá một phương án (đạt/không, tỷ lệ sử dụng, chi phí) để sau này dùng cho cả tccs38. Cho tccs39: duyệt lưới f_r × h_c × h_b × h_sb, lọc ĐK1–3 và cấu tạo, ngưỡng tỷ lệ sử dụng tối đa, xếp hạng theo chi phí, kiểm tra bền vững với N_e cận trên và P_m tăng một bậc.
Chạy trong Web Worker. Màn hình Tối ưu có biểu đồ tán xạ chi phí – tỷ lệ sử dụng và đường Pareto; màn hình So sánh 2–6 phương án.
Test: tìm lại được phương án rẻ nhất của golden G4.
```

**P5 — Xuất hồ sơ**

```text
Tạo packages/report: sinh DOCX thuyết minh 8 mục từ PavementResult (thư viện docx), PDF, XLSX có công thức thật (exceljs) để thẩm tra.
Tránh hàm Excel không tương thích (LET, TEXT với định dạng địa phương). Trong CI, mở XLSX bằng LibreOffice headless, tính lại và so với lõi.
Xuất bảng khối lượng theo đúng mẫu nhập G8 trong file reference/{file mẫu G8}; nếu chưa có file mẫu thì dừng và hỏi, không tự đoán định dạng.
```

**P6 — Cải tạo**

```text
Trước khi code, tóm tắt cho tôi điều khoản TCCS 39:2022 về xác định E_t từ số liệu đo võng mà docs/formulas.md đang ghi; liệt kê chỗ còn thiếu căn cứ. Chỉ code sau khi tôi xác nhận.
Nhập số liệu đo võng thô theo lý trình, chia đoạn đồng nhất (cho kỹ sư chỉnh), thống kê đặc trưng, tính E_t và kiểm toán từng đoạn.
```

**P7 — Áo đường mềm** **TCCS 38:2022 (giai đoạn 2)**

```text
Đọc CLAUDE.md, docs/plan.md và bản TCCS 38:2022 trong reference/. Chưa code. Lập docs/formulas-tccs38.md: danh sách công thức, bảng tra, ví dụ tính toán có trong tiêu chuẩn; chỉ ra phần nào dùng lại được từ pave-common và optimizer, phần nào khác TCCS 39 (đặc biệt quy đổi trục xe). Đề xuất bộ golden cho tccs38 và kế hoạch chia giai đoạn như P0–P6.
Sau khi tôi duyệt: tạo packages/nomograms (chuyển dữ liệu toán đồ số hóa trong các sheet Tdo1, Tdo 2, Tdo 3 của reference/{file KCAD_MEM .xls} ra JSON có ghi nguồn, port các hàm nội suy ns_td_31, nsb2ch, TLOOKUP; test đối chiếu mọi giá trị tra toán đồ trong Ví dụ D.1, D.2, dung sai ±3%), rồi packages/tccs38. Đọc mục "Rà soát bảng tính áo đường mềm" trong docs/plan.md và không lặp lại các lỗi đã liệt kê.
```

## Thiết lập làm việc với Claude Code

### Bước chuẩn bị (làm một lần)

1. Cài Node.js bản LTS và pnpm; trong VS Code cài thêm ESLint, Prettier.
2. Tạo repo GitHub riêng tư `KiemToanAoDuong`, clone về máy, mở bằng VS Code hoặc Claude Code Desktop.
3. Đặt vào thư mục `reference/` (không commit nếu có bản quyền): bản PDF TCCS 39:2022 và TCCS 38:2022, file Excel kiểm toán áo đường cứng (bản có link) và áo đường mềm (V2.KCAD\_MEM\_A1\_TCCS\_38-2022.xls), file giá công bố Sở Xây dựng TP.HCM hoặc báo giá, file mẫu nhập của G8.
4. Copy tài liệu này vào `docs/plan.md` để Claude Code đọc được làm căn cứ.
5. Tạo `CLAUDE.md` theo mẫu dưới, sau đó chạy prompt P0.

### Mẫu CLAUDE.md

```markdown
# KiemToanAoDuong — Kiểm toán áo đường (TCCS 39:2022, sau đó TCCS 38:2022)

## Mục tiêu
Web app kiểm toán kết cấu áo đường. Giai đoạn 1: áo đường cứng BTXM theo TCCS 39:2022, kết quả phải trùng bảng tính gốc (sai số 0,1%).
Kế hoạch chi tiết: docs/plan.md. Truy vết công thức: docs/formulas.md. Quyết định kỹ thuật: docs/decisions/.

## Quy tắc miền (bắt buộc)
- Không tự đặt hệ số. Mọi giá trị tra bảng lấy từ packages/<tiêu chuẩn>/data/*.json, có source.
- Thiếu căn cứ → dừng và hỏi, không đoán. Không "làm cho test qua" bằng cách sửa golden.
- Đơn vị nội bộ: MPa, m, kN. Quy đổi đơn vị chỉ ở UI.
- Phân biệt: theo TCCS / kỹ sư chọn trong khoảng cho phép / engineeringJudgment (ngoài TCCS).
- Ký hiệu biến bám ký hiệu tiêu chuẩn: sigmaPr, sigmaTmax, kt, kf, kr, kc, Et, E0, hc, fr, Ne.
- Không làm tròn trong chuỗi tính. Không viết số dưới dạng chuỗi.
- Đơn giá luôn kèm nguồn, kỳ công bố, ngày hiệu lực; không có thì đánh dấu giả định.
- Toán đồ (TCCS 38) chỉ lấy từ packages/nomograms; mọi thay đổi dữ liệu toán đồ phải chạy lại test đối chiếu Ví dụ D.1, D.2.

## Quy ước code
- TypeScript strict, không any, không ép kiểu as trong các package lõi. Hàm thuần, không import từ apps/.
- Schema bằng Zod; lỗi nghệp vụ ném CalcError có mã.
- Test trước, code sau. Mỗi công thức có unit test; mỗi module có golden test.
- Commit nhỏ, mỗi commit một module/tính năng, message tiếng Anh dạng conventional commits.

## Lệnh
- pnpm test — toàn bộ test
- pnpm test:golden — chỉ golden
- pnpm dev — chạy web
- pnpm lint && pnpm typecheck
```

### Cách làm việc hiệu quả với Claude Code

- **Một giai đoạn = một phiên**. Bắt đầu bằng Plan mode, duyệt kế hoạch rồi mới cho code. Kết thúc phiên bằng commit và cập nhật mục "Trạng thái" ở cuối `docs/plan.md`.
- **Giao việc theo module**, không giao "làm cả app". Mỗi yêu cầu kèm test cần đạt.
- **Bắt Claude Code chỉ ra đại lượng lệch đầu tiên** khi test đỏ — đây là cách đã dùng để dò lỗi trong bảng tính và hiệu quả nhất.
- **Tự rà các file data/** sau P0: đây là nơi duy nhất lỗi số liệu có thể lọt vào mà test không bắt được (nếu golden cũng lấy từ cùng nguồn sai) — bảng tính áo đường mềm đã có một lỗi như vậy (c của cát mịn).
- Dùng subagent / phiên song song chỉ cho việc độc lập (ví dụ: UI P3 trong khi viết report P5), không cho hai phiên cùng sửa package `tccs39`.
- Nên tạo thêm slash command `/verify` chạy lint + typecheck + test:golden + test UI và tóm tắt kết quả.

## Rà soát bảng tính áo đường mềm TCCS 38:2022

Đối tượng: file V2.KCAD\_MEM\_A1\_TCCS\_38-2022.xls (sheet Ntt, I, II.1–II.3, Tham khao, Bang tra, Tdo1–3; dự án mẫu đường nội bộ KCN), đối chiếu với TCCS 38:2022/TCĐBVN (ban hành kèm QĐ 2243/QĐ-TCĐBVN ngày 12/05/2022). Cách làm: đọc công thức từng ô, trích macro VBA (TLOOKUP, ns\_td\_31, nsb2ch), chuyển sang Python và tính lại độc lập.

Kết luận chung:

- Khung tính đúng tiêu chuẩn: ba trạng thái giới hạn (độ võng (4), cắt trượt (7), kéo uốn (9)), đổi hệ 2 lớp theo (5), β theo Bảng 11, Eyc theo Bảng 9 và 10, hệ số an toàn theo Bảng 8. Tính lại độc lập ra đúng Ech = 174,7 MPa như bảng tính.
- Kết luận "đạt" của dự án mẫu không đứng được: 1 lỗi phương pháp về tải trọng, 2 lỗi số liệu tra bảng, 1 lỗi công thức phụ thuộc cài đặt vùng (locale). Sửa các điểm này thì kết cấu hiện tại **không đạt độ võng** (thiếu khoảng 5–11%).
- Mục 5 (thiết kế cấu tạo) và mục 10 (tăng cường, cải tạo) của TCCS 38 tôi chưa rà chi tiết; bảng tính cũng chưa có phần cải tạo.

### Phát hiện cần sửa

| # · Mức | Vị trí, hiện trạng | Theo TCCS 38:2022 | Ảnh hưởng |
| --- | --- | --- | --- |
| 1 · Nghiêm trọng | Ntt!E48:E65: quy đổi N\_tk về P\_tt = P\_n·k\_c = 174,4 kN (A.4), nhưng sheet I tra Eyc và tính ứng suất với tải tiêu chuẩn 120 kN | Biểu thức (1) quy đổi về trục tiêu chuẩn của Bảng 6 (100 hoặc 120 kN). A.4–A.5 là tải trục tính toán của xe nặng nhiều trục, dùng cho cắt trượt và kéo uốn với tải đặc biệt (9.1.4.4, k\_b = 1,0) | Ntt 28,6 → 146,5 trục/làn.ngđ (×5,1); Eyc 155 → 166,6 MPa; K·Eyc = 183,2 > Ech 174,7 → không đạt; K2 cắt trượt 1,0 → 0,8; Ne tăng ×5 |
| 2 · Cần quyết định | Ntt!F6:F10, I!D21: chọn 120 kN; P\_n = 160 kN, L\_m = 2,5 m nhập tay | 7.2: thông thường 100 kN; 7.3: 120 kN khi trục ≥ 120 kN chiếm > 5% tổng số trục; 7.4: đường KCN có tải đặc biệt → tải thiết kế do tư vấn đề xuất, CĐT chấp thuận | Với số liệu xe đang nhập, trục ≥ 120 kN chỉ có xe ben vượt tải (18/888 trục ≈ 2%) → theo 7.2 là 100 kN, trừ khi CĐT chấp thuận 120 kN theo 7.4. P\_n, L\_m không khớp số liệu xe (trục nặng nhất 140 kN, khoảng cách trục 1,36 m) |
| 3 · Nghiêm trọng | Tham khao!C57 (tên LD): cát mịn c = 0,05 MPa | Bảng B.4: cát mịn c = 0,005 MPa | Ctt nền lớn gấp 10 lần (0,09 → 0,009 MPa). Nền vẫn đạt cắt trượt (0,0043 < 0,0096) nhưng biên giảm từ khoảng 22 lần còn 2,2 lần |
| 4 · Nghiêm trọng | II.3!D313 và các ô k1 lớp dưới: k1 = ROUND("11.11"/Ne^"0.22") — số viết dạng chuỗi có dấu chấm | — | Máy cài định dạng số Việt Nam (dấu phẩy thập phân) trả #VALUE! → lớp BTN thứ 2 không có kết quả kéo uốn; file lưu đang là #VALUE!. Tính tay: Rttku/K = 1,68 > σku = 1,13 → đạt (với Ntt cũ) |
| 5 · Trung bình | I!D16: E0 = 45 MPa nhập tay cho "đất cát nhỏ" | Bảng B.4: cát mịn E = 40 MPa; lấy lớn hơn phải có thí nghiệm (9.2.5, TCVN 8861) | E0 = 40 → Ech 174,7 → 163,4 MPa: không đạt ngay cả với Ntt cũ (K·Eyc = 170,5) |
| 6 · Trung bình | I!D40:F40: CPĐD Dmax 37,5 (loại II) E = 260 nhập đè công thức | Bảng C.2: CPĐD loại II 200–250 MPa (loại I 250–300) | Vượt cận trên của bảng tra |
| 7 · Trung bình | VLMAT → I!E38: BTN C19 "chặt loại II (đá dăm ≥ 50%)" có E ở 60°C = 420 | Bảng C.1: đá dăm ≥ 50% có E60 = 300; ≥ 35% có E60 = 250. Bảng C.1 phân loại theo hàm lượng đá dăm, không theo "loại I/II" | E dùng cho cắt trượt quá cao → thiên không an toàn; tên vật liệu lệch phân loại (ảnh hưởng k2) |

| # · Mức | Vị trí, hiện trạng | Theo TCCS 38:2022 | Ảnh hưởng |
| --- | --- | --- | --- |
| 8 · Cần quyết định | II.2: cắt trượt nền dùng E của BTN ở 60°C | 9.1.5.2: cắt trượt nền lấy E BTN ở 30°C; 60°C chỉ khi kiểm toán trượt trong lớp BTN theo yêu cầu CĐT. Ví dụ D.1 (Bảng D.4) lại dùng E ở 60°C — tiêu chuẩn tự mâu thuẫn | App mặc định theo lời văn 9.1.5.2, cho phép chọn và ghi rõ trong thuyết minh |
| 9 · Thấp | II.3!D127: Ne tính với t = 20 năm cho mọi lớp BTN | 9.4.3: BTN chặt loại I, BTN polime 15 năm; BTN khác 10 năm | Thiên an toàn nhưng không đúng quy định |
| 10 · Thấp | Ntt!L48:L65: làm tròn từng N\_i | Biểu thức (1) không làm tròn | 52 so với 51,4 — nhỏ |
| 11 · Thấp | Rku BTN lấy cận trên 2,8 MPa | Bảng C.1: 2,4–2,8; 9.2.6.3: khi có thí nghiệm lấy giá trị nhỏ hơn | Ghi nguồn khi chọn cận trên |
| 12 · Lưu ý | Toán đồ số hóa (Tdo1–3) + nội suy tuyến tính | — | Đối chiếu Ví dụ D.1, D.2: Hình 2 lệch −2,1…+1,2% (Ech thiên nhỏ → an toàn); Hình 7 lệch −1,2…−1,9% (σku thiên nhỏ → không an toàn); Hình 6 khớp. Công thức E.1 lệch −6…−20% → chỉ dùng khi H/D > 2 (E.1.2) |
| 13 · Lưu ý | Logic dựa trên so khớp chuỗi tiếng Việt mã VNI ("Caáp cao", tên xe phải có chữ "Xe"), ẩn hàng, macro | — | App dùng kiểu liệt kê (enum), không so khớp chuỗi |

### Kiểm tra lại dự án mẫu

| Kịch bản | Ntt (trục/làn.ngđ) | K·Eyc (MPa) | Ech (MPa) | Kết quả |
| --- | --- | --- | --- | --- |
| Bảng tính hiện tại | 28,6 | 170,5 | 174,7 | Đạt, biên 2,5% |
| Quy đổi đúng về 120 kN | 146,5 | 183,2 | 174,7 | Không đạt, thiếu 4,6% |
| + E0 = 40, CPĐD loại II = 250 | 146,5 | 183,2 | 163,4 | Không đạt, thiếu 10,8% |

Tính bằng chính dữ liệu toán đồ của bảng tính (macro đã chuyển sang Python, khớp ô II.1!F125 = 0,493), vẫn giữ giả thiết P = 120 kN, D = 36 cm. Nếu theo 7.2 dùng 100 kN thì phải tính lại toàn bộ với D = 33 cm. Đây là kiểm tra nhanh, chưa phải thiết kế lại: kết cấu nhiều khả năng phải tăng chiều dày móng hoặc cải thiện nền.

### Hệ quả cho module TCCS 38 trong app

- **Toán đồ là phần khó nhất**: package `nomograms` riêng; dữ liệu số hóa lấy từ bảng tính (ghi nguồn, phiên bản), kiểm định bằng mọi giá trị tra trong Ví dụ D.1, D.2 với dung sai ±3%; về lâu dài số hóa lại độc lập từ bản PDF để không phụ thuộc một nguồn.
- **Tách hai loại tải**: trục tiêu chuẩn để quy đổi (100/120 kN, Bảng 6) và tải trục tính toán xe nặng P\_tt = P\_n·k\_c (A.4) cho cắt trượt, kéo uốn khi có tải đặc biệt (9.1.4.4). App tự đếm tỷ lệ trục ≥ 120 kN và cảnh báo khi lựa chọn trái 7.2–7.3.
- **Golden TCCS 38**: Bảng A.2 (N = 1032), A.4.3 (Ne = 11,97·10⁶), Ví dụ D.1 (A1, đủ 3 điều kiện), D.2 (A2). Ghi lại các chỗ in sai trong ví dụ để không ép app khớp lỗi: β 1,206/1,208; Ech 219,1/217,7; σku 0,352/0,35; Ntt 573/574; "Bảng 11" ở chỗ Eyc tối thiểu phải là Bảng 10; cột k ở Bảng D.4 ghi 6/57 thay vì 8/49; D.2 ghi "theo 6.9" thay vì 7.9; E2 116,1/115,5/115,4.
- **Dữ liệu vật liệu**: nhập đè bảng tra phải ghi nguồn; cảnh báo khi ngoài khoảng Bảng B.4, C.1, C.2; BTN phân loại theo hàm lượng đá dăm như Bảng C.1.
- **Ne cho kéo uốn** tính theo 15 năm (BTN chặt loại I, polime) hoặc 10 năm (BTN khác) như 9.4.3; thêm kiểm tra bề dày tối thiểu tầng mặt A1 theo Phụ lục F.
- Dữ liệu giao thông đầu vào (phổ trục, thành phần xe) dùng chung với TCCS 39; công thức quy đổi riêng (mũ 4,4, C1, C2, trục < 25 kN bỏ qua).

### Việc nên làm với bảng tính hiện tại

1. Sửa Tham khao!C57 thành 0,005.
2. Đã chốt 120 kN (10/12/2026) theo 7.4; xin văn bản CĐT chấp thuận; sửa Ntt!E48:E65 để quy đổi về đúng trục đó, không dùng P\_n·k\_c.
3. E0 theo thí nghiệm (hoặc 40 MPa theo Bảng B.4); CPĐD loại II ≤ 250 MPa; BTN C19 lấy theo hàm lượng đá dăm thực tế.
4. Sửa II.3: thay chuỗi "11.11", "2.86", "2.22", "0.22", "0.11" bằng số; Ne theo 15/10 năm.
5. Kiểm toán lại; nếu vẫn dùng kết cấu hiện tại cho hồ sơ dự án mẫu thì cần tăng chiều dày.

### Bảng tính đã sửa (`..._da sua 120kN.xls`, kiểm tra 10/12/2026)

File có sheet "Nhat ky sua" ghi từng ô trước/sau. Đối chiếu với bảng phát hiện:

| Phát hiện | Trạng thái |
| --- | --- |
| 1 Quy đổi N về trục tiêu chuẩn | Đã sửa: Ntt!E48:E65 = F19 = 120 kN; Ntt = 146,487 trục/làn.ngđ (khớp tính lại) |
| 3 Cát mịn c | Đã sửa: 0,005 MPa |
| 4 k1 dạng chuỗi | Đã sửa cả 6 ô II.3 (D131 trước đây còn dùng dấu phẩy "11,11") |
| 5 E0 | Đã sửa: 40 MPa |
| 6 CPĐD loại II | Đã sửa: 250 MPa |
| 7 E BTN tính trượt | Đã sửa Tham khao!F111:F129 theo Bảng C.1 (ví dụ 420 → 300) |
| 9 Ne kéo uốn 15/10 năm | Đã sửa công thức II.3 (Ne lớp 1 = 582.726, lớp 2 = 433.507 trục) |
| 10 Làm tròn N\_i | Đã bỏ |
| 2 P\_n = 160 kN, L\_m = 2,5 m | **Chưa sửa**: vẫn không khớp số liệu xe (trục nặng nhất 140 kN, khoảng cách trục 1,36 m) → P\_tt = 174,4 kN dùng cho cắt trượt và kéo uốn có tải đặc biệt |
| 8 E BTN 30°C hay 60°C cho cắt trượt nền | Chưa quyết định |
| 11 Rku cận trên 2,8 MPa | Chưa ghi nguồn |

**Kết quả sau khi anh tính lại bằng Excel có macro (10/12/2026, 14:25):**

| Đại lượng | Excel | Tính lại độc lập | Ghi chú |
| --- | --- | --- | --- |
| Ntt (trục/làn.ngđ) | 146,487 | 146,5 | Khớp |
| Eyc (MPa) | 167 (Bảng 9, làm tròn); Eyc min 155 | 166,6 | Lệch do ROUND(…,0) |
| Ech (MPa) | 163,3 | 163,4 | Khớp |
| Độ võng | K·Eyc = 183,7 > Ech 163,3 → **không đạt, thiếu 11,1%** | Thiếu 10,8% | Khớp kết luận |
| Cắt trượt nền | Tax+Tav = 0,00437 < Ctt/K = 0,0153 → đạt | — | **Sai C**, xem dưới |
| Kéo uốn BTN lớp 1 | σku 1,22 < 1,79 → đạt (Ne = 0,58·10⁶, k1 0,599) | — | |
| Kéo uốn BTN lớp 2 | σku 1,15 < 1,31 → đạt (Ne = 0,43·10⁶, k1 0,639, k2 0,8) | — | |

**Lỗi mới phát hiện, chưa sửa — Tham khao!K39** (tên `LD`, lực dính C nền): `=ROUND(tlookup(N57:V62,…),2)`. Bảng tra đã lấy đúng 0,005 từ C57 nhưng ROUND 2 chữ số làm thành **0,01** (gấp đôi). Sửa thành `ROUND(…,3)`. Hệ quả: Ctt 0,0144 → 0,0072 MPa; Ctt/K 0,0153 → 0,0077 > 0,00437 → vẫn đạt nhưng biên giảm từ 3,5 xuống 1,75 lần. Bài học cho app: không làm tròn hệ số tra bảng trước khi tính.

**Dùng làm golden**: được, với các giá trị trên (trừ cắt trượt nền, chờ sửa K39). Đây là case "bảng tính đã sửa", không độc lập với lõi toán đồ của chính bảng tính, nên chỉ xếp sau Ví dụ D.1, D.2.

## Rủi ro, tiêu chí nghiệm thu và việc cần chốt

### Rủi ro chính

| Rủi ro | Mức | Biểu hiện | Giảm thiểu |
| --- | --- | --- | --- |
| Lỗi chuyển đổi công thức từ bảng tính sang code | Cao | Kết quả lệch nhẹ, khó phát hiện bằng mắt | Golden test toàn bộ đại lượng trung gian, không chỉ kết luận cuối |
| Bảng tính gốc có sai sót | Cao (đã gặp ở bảng tính áo đường mềm) | App "đúng" theo bảng tính nhưng sai theo tiêu chuẩn | Golden lấy từ ví dụ của tiêu chuẩn trước, bảng tính sau; chênh lệch phải giải thích được (xem mục Rà soát) |
| Toán đồ số hóa (TCCS 38) | Cao | Sai số đọc toán đồ ±2–3%; Hình 7 cho σku thiên nhỏ (không an toàn) | Đo sai số trên Ví dụ D.1, D.2 và ghi vào dữ liệu; cảnh báo khi tỷ lệ sử dụng trong khoảng 97–100%; số hóa lại độc lập từ bản PDF |
| Tiêu chuẩn thay đổi hoặc bị thay thế | Trung bình | Thuyết minh viện dẫn văn bản hết hiệu lực | Bảng tra có trường version; kiểm tra hiệu lực TCCS 39:2022, TCCS 38:2022, TCVN 8858:2023 trước mỗi lần phát hành |
| Kết quả dự án cũ thay đổi sau khi cập nhật | Trung bình | Mở lại hồ sơ đã nộp ra số khác | File dự án ghi phiên bản lõi và bảng tra; mở lại tính theo phiên bản đã lưu, nâng cấp phải do người dùng chủ động |
| Đơn giá sai loại hoặc quá kỳ | Trung bình | Dùng giá vật liệu công bố thay cho đơn giá công tác; giá hết kỳ | Sổ đơn giá phân loại rõ ba loại giá; cảnh báo quá kỳ; đơn giá BTXM f\_r 5,0 và 5,5 hiện vẫn là giả định |
| Tham số mặc định hoặc nhập đè không có nguồn | Trung bình | E\_b = 1.300 MPa (Ví dụ B.2), E0, E của CPĐD nhập đè vượt bảng tra | Không đặt mặc định cho thông số vật liệu; nhập đè phải ghi nguồn; cảnh báo khi ngoài khoảng bảng tra |
| Người dùng tin máy móc vào kết quả | Cao | Dùng app thay cho trách nhiệm kỹ sư | Ghi rõ trên thuyết minh: công cụ hỗ trợ, kỹ sư thiết kế chịu trách nhiệm; hiển thị cảnh báo engineeringJudgment |
| Pháp lý khi mở cộng đồng (miễn phí vẫn có trách nhiệm) | Cao | Tranh chấp khi kết quả sai; vi phạm bản quyền nội dung tiêu chuẩn; lộ dữ liệu dự án | Điều khoản sử dụng + miễn trừ; chỉ trích số hiệu điều khoản và hệ số cần cho tính toán; tham vấn pháp lý trước P8; dữ liệu dự án riêng tư mặc định |
| Chi phí vận hành khi phục vụ miễn phí | Trung bình | Chi phí máy chủ, lưu trữ tăng theo số người dùng | Tính toán chạy trên trình duyệt; máy chủ chỉ lưu dự án; giới hạn dung lượng mỗi tài khoản |
| Nhánh cải tạo thiếu case kiểm chứng | Cao | KB3 cho kết quả không ai đối chiếu được | Agent độc lập tính lại từng bước, lệch ≤ 0,1%, mới phát hành; luôn hiện nhãn "chưa đối chiếu hồ sơ thực tế" đến khi có hồ sơ đo võng thật (anh Yan, 27/12/2026) |
| Phạm vi phình to | Trung bình | Làm TCCS 38 hoặc tính năng cộng đồng song song với giai đoạn 1 | TCCS 38 và cộng đồng chỉ bắt đầu sau khi giai đoạn 1 đạt tiêu chí nghiệm thu |

### Tiêu chí nghiệm thu v1

- [ ] Toàn bộ golden test G1–G6 đạt trong CI.
- [ ] Nhập lại ít nhất 2 dự án thật đã kiểm toán bằng bảng tính — kết quả trùng.
- [ ] Thuyết minh DOCX được một kỹ sư thẩm tra khác đọc và chấp nhận về hình thức.
- [ ] File XLSX xuất ra mở được trong Excel, không lỗi công thức, link nội bộ hoạt động.
- [x] Bộ tối ưu tìm được phương án không đắt hơn phương án rẻ nhất trong sheet Kịch bản tải trung bình.
- [ ] Mọi giá trị engineeringJudgment được liệt kê riêng trong thuyết minh.

### Việc còn cần chốt

Các quyết định đã chốt nằm ở mục 1. Còn lại:

1. ~~Tải trọng tiêu chuẩn cho đường KCN~~ — đã chốt 120 kN (10/12/2026), xem mục 1. Còn tồn: văn bản CĐT chấp thuận theo 7.4.
2. ~~File mẫu G8~~ — đã có `DT_1m2 BTXM.xls` (10/12/2026), định mức 38/2026/TT-BXD; xem mục Mẫu G8 đã nhận. Cách nhập (27/12/2026): File > Lấy công trình từ Excel, nhận .xlsx. Còn tồn: kỹ sư xác nhận mã hiệu cho BTXM mặt đường, bảo dưỡng và khe nối.
3. ~~Kỳ giá công bố Sở XD TP.HCM~~ — đã chốt (10/12/2026): GĐ1 **nhập giá thủ công trong dự toán trước**. Anh nhập giá vào dự toán G8 (sheet Giá tháng), app lấy đơn giá tổng hợp theo công tác (đ/m³, đ/m²) từ đó, hoặc nhập tay vào sổ đơn giá, ghi nguồn "Dự toán G8 <tên file, ngày>". Nạp file công bố của Sở hoặc trích bằng AI để sau P6.
4. ~~Mã nguồn mở hay đóng~~ — đã chốt mã nguồn mở (10/12/2026), xem mục 1. Còn tồn trước P8: chọn giấy phép và cách xử lý dữ liệu trích từ tiêu chuẩn.
5. **Dữ liệu kiểm chứng TCCS 38 thêm** — đã nhận `V2.KCAD_MEM_A1_TCCS_38-2022_da sua 120kN.xls` (10/12/2026), xem mục Bảng tính đã sửa. Vẫn nên gom thêm 1–2 hồ sơ đã thẩm tra độc lập (không cùng bảng tính gốc).

### Tiềm năng mở rộng

Các package lõi có golden test là tài sản dùng lại lâu dài: chạy CLI hàng loạt cho nhiều dự án, cung cấp API cho cộng đồng, hoặc chuyển sang ngôn ngữ khác (C# cho add-in Civil 3D, Python cho nghiên cứu) với bộ golden làm chuẩn đối chiếu. Package `nomograms` (toán đồ TCCS 38 số hóa có kiểm định sai số) và phần sổ đơn giá + trích giá công bố bằng AI đều có thể thành công cụ riêng. Bộ tối ưu kết cấu áo đường theo chi phí (cứng và mềm, cùng một khung) đủ nội dung cho một đề tài nghiên cứu ứng dụng.

## Trạng thái

Claude Code cập nhật mục này khi kết thúc mỗi phiên (giai đoạn, việc đã xong, golden đạt/chưa đạt, việc tồn).

| Ngày | Giai đoạn | Đã xong | Golden | Việc tồn / ghi chú |
| --- | --- | --- | --- | --- |
| 10/12/2026 | Chuẩn bị | Chốt kế hoạch, xuất `docs/plan.md` | Chưa có | Chạy P0 |
| 10/12/2026 | P0 | Monorepo pnpm + CI; `data/*.json` 11 bảng tra có nguồn; golden G1, G2 (ví dụ B.1, B.2), G3 (+2 biến thể), G5, G6 trích bằng LibreOffice từ bảng tính; CLAUDE.md; docs/formulas.md; ADR 0001, việc tồn 0002 | Unit xanh; golden đỏ có chủ đích (lõi chưa có) | G4 thiếu nguồn (sheet Kich Ban Tai Trung Binh); G3 chốt theo bảng tính hiện hành (97,9% / 90,7%), G3d (96,9% / 106,4%) chờ file đầu vào cũ; G2 giữ α_c override, thêm G2b; errata B.2 α_c; kỹ sư soát data/ |
| 10/12/2026 | P1 | Lõi `tccs39`: materials, foundation, model83, model84, thermal, checks, quét h_c; unit test từng công thức, property test (fast-check), snapshot trace; bỏ `continue-on-error` của job golden; bỏ enum móng `old-asphalt-deflection` | G1, G2, G2b, G3, G3b, G3c, G5 xanh (golden bảng tính trùng đến sai số máy; G1/G2 lệch số in ≤ 0,4%, ĐK1/ĐK2 < 0,1%) | U-10 đã chốt: chặn σ_tmax ≥ 0 trong ĐK2 (G5 h_c = 0,35 m cập nhật kèm lý do); U-12 (k_n móng BTN) chờ kỹ sư; G6 và cấu tạo/khe nối sang P2; bật branch protection cho main |
| 11/12/2026 | P2 | `tccs39`: traffic (N_e hai cách, n/3000 bắt buộc với phổ trục), constructive (Mục VII + chiều dày móng dưới Điều 5.2.6), joints (Mục VIII + mở rộng móng Điều 5.2.8), quantities (khối lượng /m²); `pave-common`: sổ đơn giá có nguồn/kỳ/ngày hiệu lực/mã định mức/cờ giả định, `computeCost`; golden G3m (8 case cấu tạo, khe nối trích từ bảng tính) | G6 xanh; cấu tạo và khe nối của G2b, G3, G3b, G3c, G3m khớp bảng tính; G4 chưa có nguồn | G4 (sheet Kich Ban Tai Trung Binh) vẫn thiếu; U-13 (xếp hạng móng), U-14 (f_r,min quy mô nhẹ) chờ kỹ sư; khối lượng BTXM theo h_c (kỹ sư chốt 11/12/2026); thép thanh truyền lực/liên kết và mở rộng móng chưa vào khối lượng |
| 12/12/2026 | P2 (bổ sung) | Golden G4 `G4-scenario-medium-load.json` từ sheet Kich Ban Tai Trung Binh (Claude Sheet, revision 155): 8 phương án, đơn giá trong sheet; `g4-cost.test.ts` so cường độ, khối lượng h_tk, chi phí /m², phương án rẻ nhất | G4 xanh: tỷ lệ ĐK1/ĐK2 khớp trong 0,1% (đo được ≤ 1·10⁻¹⁵), chi phí lệch ≤ 1 đ; phương án rẻ nhất TB-4 (TB-3 khi tỷ lệ ≤ 0,90, TB-2 khi ≤ 0,87) | U-15: anh Yan chọn phương án C (13/12/2026) – tách ván khuôn, màng dính bám, xoa mặt, bảo dưỡng vào lõi, phần nền do người dùng nhập, làm ở nhánh sau; đơn giá BTXM M400–M500 suy từ báo giá 30/11/2026 theo quy tắc cấp mác (13/12/2026), vẫn là giả định ngoài dải mác có giá; tiêu chí P4 chờ optimizer |
| 13/12/2026 | P2 (bổ sung) | U-15 phương án C (anh Yan chọn 13/12/2026): `rigidQuantities` sinh ván khuôn (h × chiều dài mép khuôn, mặc định (⌈W/B⌉ + 1)/W, người dùng sửa được), xoa mặt, bảo dưỡng, màng dính bám (móng gia cố xi măng không có lớp BTN cách ly); dòng người dùng nhập `user:…` (lu lèn nền, vải địa); tham số thứ hai nhận chuỗi cũ hoặc đối tượng tùy chọn; mọi cách gọi đều sinh các dòng mới nên bảng ánh xạ đơn giá cần thêm mã | G4 vẫn ≤ 1 đ (chiều dài mép khuôn 1, hạng mục cố định nhập như dòng `user:`); thứ tự rẻ nhất không đổi khi ván khuôn theo mặc định của lõi hoặc bằng 0 | Thanh truyền lực theo Bảng 6 (đợt sau); màng ngăn cho móng BT nghèo / BTN chưa có quyết định; khuôn ngang tại mạch ngừng chưa tính |
| 13/12/2026 | P2 (bổ sung) | U-15 bốn mục còn lại: `dowel-bars` (Bảng 6, Điều 6.2.2, 6.2.3), `separation-layer` trên móng CPĐD (Điều 5.2.4), ván khuôn ngang tại khe ngừng 1/L_đổ (tùy chọn `pourLengthPerDay`), khe dọc (⌈W/B⌉ − 1)/W | G4 vẫn ≤ 1 đ (thanh truyền lực bỏ như cắt khe – thuộc hạng mục cố định của sheet); test khối lượng mới | L_đổ = 100 m là giả định chờ anh Yan chốt; chưa tính thanh liên kết (Bảng 5), thanh ở khe dãn / vị trí đặc biệt, khe với lề gia cố |
| 14/12/2026 | P2 (rà soát) | Rà soát sau PR #8: PR #1–#8 đã merge, CI main xanh. Anh Yan chấp nhận L_đổ = 100 m/dải/ngày làm mặc định, chỉnh theo năng lực thi công | Không đổi | Chờ kỹ sư: U-12, U-06, U-04, soát 11 file data (đang lập phân tích, phương án đề xuất); GitHub Support chưa xóa commit cũ PR #1, #2 nên chưa chuyển public |
| 14/12/2026 | P2 (bổ sung) | Chốt U-12, U-06, U-04, U-05 (anh Yan, 14/12/2026): móng BTN luôn tính k_n theo BT (28), `asphaltInterlayer: true` trên móng BTN → INVALID_INPUT, ASPHALT-BASE-KN thành thông tin (E_b ở 10–15 °C, Điều 9.2); U-04, U-05, U-06 giữ quy tắc bảng tính, cảnh báo ghi đã chốt, vẫn gắn cờ nhận định | Thêm G3e (tính độc lập, không phải bảng tính): k_n 7899 MPa/m, ĐK1 98,02%, ĐK2 90,13%, dung sai 0,1%; các golden khác không đổi | Còn soát 11 file `data/*.json` (`reviewedByEngineer: false`) |
| 19/12/2026 | P2 (bổ sung) | Kỹ sư soát xong 11 file `data/*.json` (anh Yan, 19/12/2026): `reviewedByEngineer: true` + `reviewedBy`, `reviewedAt` (schema bắt buộc); cờ `assumption`/`outsideStandard`/`engineeringJudgment` cho L_đổ, khối lượng riêng thép, f_r,min; chốt f_r,min = 4,0 MPa cho cấp III–VI quy mô nhẹ không có trục > 100 kN | Không đổi (dataVersion tăng bản vá) | Đưa Điều 5.2.4, 6.2.2, 6.2.5, ngưỡng 4,5 m của 6.1.2 vào data; chiều sâu cắt khe ngừng (Hình 7) |
| 19/12/2026 | P3 (màn hình) | `apps/web`: Dự án → Đoạn → Phương án (hash, tự lưu trình duyệt), form nhập theo `pavementInputSchema` (kể cả vệt rải), kết luận ĐK1–3 + cấu tạo + khe nối + cảnh báo + truy vết tức thì, lưu/mở JSON ghi phiên bản lõi và 11 bảng tra, dự án mẫu G3; `CONSTRUCTIVE_STATUS` trong `packages/ui`; ADR 0004 | Không đổi; E2E nhập G3 qua giao diện: ĐK1 97,9%, ĐK2 90,7%, khớp golden trong 0,1% | Dùng thử với 1 dự án thật (anh Yan); màn hình quy đổi N_e, hoàn tác, đề xuất hướng chỉnh, sơ đồ kết cấu, chi phí để PR sau |
| 24/12/2026 | P3 (nghiệm thu), trước P4 | Anh Yan báo đã thử một dự án đã thực hiện, đạt; chốt làm màn quy đổi N_e và chi phí trước P4. `apps/web`: bảng quy đổi trục xe theo đoạn (thành phần xe hoặc phổ trục), phương án nối vào tự nhận N_e, t, η, trục đơn nặng nhất; sổ đơn giá của dự án có nguồn, kỳ, hiệu lực; chi phí trực tiếp /m² từng phương án; file dự án phiên bản 2 (đọc được phiên bản 1); ADR 0005 | Không đổi; qua đường giao diện: G6 cả hai cách trong 0,1%, G4 tám phương án lệch ≤ 1 đ | Hoàn tác, sơ đồ kết cấu, đề xuất hướng chỉnh; tiếp theo P4 tối ưu (dùng sổ đơn giá và ánh xạ công tác đã có) |
| 25/12/2026 | P4 | `packages/optimizer` tổng quát (lưới, xếp hạng theo chi phí, đường Pareto, bền vững, độ nhạy; không phụ thuộc tiêu chuẩn); `apps/web`: màn Tối ưu (Web Worker, tán xạ chi phí – tỷ lệ sử dụng, 10 phương án rẻ nhất, lưu thành phương án), màn So sánh 2–6 phương án, độ nhạy N_e, P_m, E_0, f_r; ADR 0006 | Thêm `packages/optimizer/test/golden/g4-optimizer.test.ts`: tìm lại TB-4, TB-3 (≤ 0,90), TB-2 (≤ 0,87) từ tám phương án của sheet; lưới 1.620 phương án không đắt hơn sheet ở cả ba ngưỡng, chạy khoảng 0,6 s. Golden cũ không đổi | Bốn điểm của ADR 0006 đã chốt 25/12/2026 (anh Yan). Chờ anh Yan dùng thử; `construction-lifts.json` anh Yan ghi nhận đã soát 27/12/2026 (theo báo cáo đối chiếu của agent) |
| 27/12/2026 | P5 (chưa gồm G8) | `packages/report`: thuyết minh 8 mục và phụ lục (nhận định kỹ thuật, truy vết, chi phí tùy chọn), Word, trang A4 để in PDF, sơ đồ kết cấu, Excel thẩm tra có công thức; `apps/web`: màn Xuất hồ sơ, file dự án phiên bản 3; job CI tính lại Excel bằng LibreOffice; ADR 0007 | Golden cũ không đổi; Excel tính lại trùng lõi ở mức 1·10⁻⁹, cả khi sửa ô nhập | File nhập G8: chờ đọc file mẫu trên máy anh Yan; anh Yan xem thử hồ sơ mẫu |
| 27/12/2026 | P5 (file nhập G8) | `packages/report/src/g8.ts`: sheet "Công trình" theo bố cục G8 xuất ra; `apps/web`: tải file nhập G8 theo diện tích ở màn Xuất hồ sơ, bộ đơn giá mẫu tạm tính trong phần Chi phí | File do phần mềm sinh nhập vào G8 với bộ định mức 38/2026: bản cuối đủ 8/8 công tác, tự nhận UNICODE | Giá vật tư 2023 chờ thay đồng bộ |
| 27/12/2026 | P5 (f_br tối thiểu) | `tccs39/constructive`: `fbrCheck`, f_br ≥ 2,5 MPa cho móng BT nghèo, BTĐL khi quy mô rất nặng, cực nặng (Bảng 3), thiếu là không đạt (U-16, anh Yan); thuyết minh, Excel thẩm tra, bộ tối ưu dùng cùng kết quả | Golden không đổi | Giá vật tư 2023 chờ thay đồng bộ |
| 28/12/2026 | P6 (KB3) | `tccs39/deflection`: xử lý số liệu cần Benkelman, FWD, gợi ý đoạn đồng nhất, đánh dấu sai số thô, E_t từng đoạn; móng `old-asphalt` kiểm toán mọi đoạn, lấy đoạn bất lợi nhất; `data/deflection-processing.json`; `apps/web`: màn Đo võng theo đoạn, nối vào phương án, so sánh, tối ưu; thuyết minh và Excel thẩm tra cho KB3; ADR 0008 | Thêm G7 (số liệu giả định, agent độc lập tính lại từ tiêu chuẩn, lệch ≤ 0,1%); golden cũ không đổi | `deflection-processing.json` anh Yan ghi nhận đã soát 28/12/2026; nhãn "chưa đối chiếu hồ sơ thực tế" giữ đến khi có dự án đo võng thật; phần phát hành nội bộ và hướng dẫn sử dụng của P6 chưa làm |
| 29/12/2026 | P6 (hướng dẫn, chuẩn bị phát hành) | Trang Hướng dẫn sử dụng trong app (`/huong-dan/`) có ảnh chụp từ dự án mẫu, test đối chiếu tên nút với giao diện; phiên bản 0.9.0 hiện ở cuối màn hình; `docs/release.md` (đánh số, việc trước khi phát hành, hiệu lực tài liệu viện dẫn); cảnh báo TCVN 8867:2011 đã có bản thay thế ở mọi kết quả cải tạo | Không đổi | Chờ anh Yan chọn cách phát hành; đối chiếu phần đo võng với TCVN 8867:2025 (chưa có bản PDF); chưa phát hành |
| 29/12/2026 | P6 (chuẩn bị phát hành web) | Anh Yan chọn phát hành web, đăng nhập bằng email; app mở ở thẻ mới thì thẻ cũ khóa, báo khi trình duyệt không lưu được và cho lưu file JSON; phiên bản 0.9.1 | Không đổi | Đã cài Cloudflare Access, `wrangler.jsonc`; đã nối Workers Builds, đưa bản 0.9.1 lên web 29/12/2026, anh Yan thử đạt; đối chiếu TCVN 8867:2025 |
| 29/12/2026 | P6 (TCVN 8867:2025) | Đối chiếu phần đo võng với bản 2025: chỉ hệ số nhiệt độ K_t đổi. Số hóa toán đồ Hình D.1, D.2, thêm ô móng trên của mặt đường cũ, dùng được cho lớp nhựa 5–30 cm; Excel, thuyết minh, hướng dẫn theo bản 2025; bỏ cảnh báo tiêu chuẩn cũ; phiên bản 0.10.0 | G7 trường hợp A tính lại (E_t đổi dưới 0,4%), thêm trường hợp C; golden khác không đổi | `deflection-processing.json` anh Yan ghi nhận đã soát 29/12/2026; đã đưa bản 0.10.0 lên web, anh Yan thử đạt 29/12/2026; Phụ lục H (nhiệt kế hồng ngoại) để sau |
