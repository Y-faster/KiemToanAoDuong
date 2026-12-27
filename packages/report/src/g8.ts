import ExcelJS from "exceljs";

/*
 * File Excel để nhập vào G8 (File > Lấy công trình từ Excel, kiểu "Dự toán G8 - phiên bản 2020, từ 09/11/2024. Unicode").
 * Chỉ sinh sheet "Công trình"; hao phí, giá và tổng hợp do G8 tính. Bố cục theo file G8 xuất ra, đã nhập thử vào G8
 * Enterprise 2026 ngày 27/12/2026, gồm cả dòng tạm tính "TT" kèm đơn giá nhân công. Sau lần nhập đó chỉ đổi
 * phông (xem FONT) và tên công tác.
 */

export interface G8Line {
  /** Mã công tác trong G8; "TT" = tạm tính, chưa có định mức. */
  code: string;
  /** Mã định mức gốc và mã vữa, nếu khác mã công tác. */
  normCode?: string;
  mortarCode?: string;
  name: string;
  /** Đơn vị định mức đúng chuỗi của G8, ví dụ "100m3", "tấn". */
  unit: string;
  /** Khối lượng theo đơn vị định mức. */
  quantity: number;
  /** Diễn giải, ví dụ "1000*0,24 = 240". */
  expression: string;
  /** Đơn giá nhân công tạm tính (đ/đơn vị), chỉ cho dòng "TT". */
  laborPrice?: number;
  note?: string;
}

export interface G8Sheet {
  project: string;
  item: string;
  lines: readonly G8Line[];
}

export const G8_SHEET = "Công trình";
/** G8 đoán bảng mã theo phông: file phông Calibri bị nhận nhầm là TCVN3, file phông Times New Roman nhận đúng Unicode. */
const FONT = "Times New Roman";
const FIRST_LINE_ROW = 7;
const QUANTITY_FORMAT = "#,##0.0######";

const HEAD: ReadonlyArray<[string, string]> = [
  ["A4", "STT"],
  ["B4", "Ký hiệu\nbản vẽ"],
  ["C4", "Mã hiệu\nđịnh mức"],
  ["D4", "Mã hiệu\nvữa"],
  ["E4", "Mã hiệu\ncông tác"],
  ["F4", "Danh mục công tác/ Diễn giải KL"],
  ["G4", "Đơn vị\ntính"],
  ["H4", "Số\nC.K"],
  ["I4", "Kích thước"],
  ["L4", "Hệ số\nphụ"],
  ["M4", "Tổng\ndài"],
  ["N4", "D.tích\n(M2)"],
  ["O4", "K.L\nC.Kiện"],
  ["P4", "Khối lượng"],
  ["Q4", "Đơn giá (đ)"],
  ["U4", "Thành tiền (đ)"],
  ["Y4", "Hệ số điều chỉnh"],
  ["AB4", "Ghi chú, Nguồn gốc xuất xứ"],
  ["AC4", "Dữ liệu đã dùng"],
  ["AE4", "Hao phí định mức"],
  ["AH4", "Hệ số định mức"],
  ["AK4", "Thời điểm thi công"],
  ["AM4", "Tỉnh TP / Chuyên ngành"],
  ["I5", "Dài"],
  ["J5", "Rộng"],
  ["K5", "Cao"],
  ["Q5", "Vật liệu"],
  ["R5", "V.L phụ"],
  ["S5", "Nhân công"],
  ["T5", "Máy T.C"],
  ["U5", "Vật liệu"],
  ["V5", "V.L phụ"],
  ["W5", "Nhân công"],
  ["X5", "Máy thi công"],
  ["Y5", "V.L"],
  ["Z5", "N.C"],
  ["AA5", "Máy"],
  ["AC5", "Đơn giá"],
  ["AD5", "Giá máy"],
  ["AE5", "V.L"],
  ["AF5", "N.C"],
  ["AG5", "Máy"],
  ["AH5", "V.L"],
  ["AI5", "N.C"],
  ["AJ5", "Máy"],
  ["AK5", "Bắt đầu"],
  ["AL5", "Kết thúc"]
];
const MERGES = (
  "A1:X1 A2:X2 A3:X3 A4:A5 B4:B5 C4:C5 D4:D5 E4:E5 F4:F5 G4:G5 H4:H5 I4:K4 L4:L5 M4:M5 N4:N5 O4:O5 P4:P5 " +
  "Q4:T4 U4:X4 Y4:AA4 AB4:AB5 AC4:AD4 AE4:AG4 AH4:AJ4 AK4:AL4 AM4:AM5"
).split(" ");

export function buildG8Workbook(sheet: G8Sheet): ExcelJS.Workbook {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(G8_SHEET);
  ws.getCell("A1").value = "BẢNG DỰ TOÁN HẠNG MỤC CÔNG TRÌNH";
  ws.getCell("AM1").value = "(đ)";
  ws.getCell("A2").value = `CÔNG TRÌNH: ${sheet.project}`;
  ws.getCell("A3").value = sheet.item;
  for (const [address, text] of HEAD) ws.getCell(address).value = text;
  for (const range of MERGES) ws.mergeCells(range);
  for (const r of [1, 2, 3, 4, 5]) {
    ws.getRow(r).alignment = { horizontal: "center", vertical: "middle", wrapText: true };
  }
  for (const [col, width] of [["A", 6], ["B", 9], ["C", 12], ["D", 9], ["E", 12], ["F", 60], ["G", 9], ["O", 13], ["P", 13], ["AB", 40]] as const) ws.getColumn(col).width = width;
  ws.getCell("E6").value = "HM";
  ws.getCell("F6").value = sheet.item;

  let row = FIRST_LINE_ROW;
  sheet.lines.forEach((l, i) => {
    ws.getCell(`A${row}`).value = i + 1;
    if (l.normCode !== undefined) ws.getCell(`C${row}`).value = l.normCode;
    if (l.mortarCode !== undefined) ws.getCell(`D${row}`).value = l.mortarCode;
    ws.getCell(`E${row}`).value = l.code;
    ws.getCell(`F${row}`).value = l.name;
    ws.getCell(`G${row}`).value = l.unit;
    const total = ws.getCell(`P${row}`);
    total.value = { formula: `ROUND(SUM(O${row}:O${row + 1}),7)`, result: l.quantity };
    total.numFmt = QUANTITY_FORMAT;
    if (l.laborPrice !== undefined) {
      ws.getCell(`S${row}`).value = l.laborPrice;
      ws.getCell(`S${row}`).numFmt = "#,##0";
    }
    if (l.note !== undefined) ws.getCell(`AB${row}`).value = l.note;
    ws.getCell(`F${row + 1}`).value = `KL: ${l.expression}`;
    const part = ws.getCell(`O${row + 1}`);
    part.value = l.quantity;
    part.numFmt = QUANTITY_FORMAT;
    for (const r of [row, row + 1]) ws.getCell(`F${r}`).alignment = { wrapText: true, vertical: "top" };
    row += 2;
  });
  ws.getCell(`E${row}`).value = "THM";
  ws.getCell(`F${row}`).value = `Tổng cộng: ${sheet.item}`;
  ws.eachRow((r, n) => r.eachCell((c) => (c.font = { name: FONT, size: 11, bold: n < FIRST_LINE_ROW || n === row })));
  ws.views = [{ state: "frozen", ySplit: 5 }];
  return wb;
}

export async function g8Bytes(sheet: G8Sheet): Promise<Uint8Array> {
  return new Uint8Array(await buildG8Workbook(sheet).xlsx.writeBuffer());
}
