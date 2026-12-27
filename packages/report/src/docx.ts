import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeightRule,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  LineRuleType,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  type ITableCellBorders,
  TableRow,
  TextRun,
  VerticalAlignTable,
  WidthType,
  convertMillimetersToTwip,
  type ISectionOptions
} from "docx";
import { BRAND, FALLBACK_FONT, FONT, PT, logoSize, readLogo, splitSymbols } from "./brand.js";
import { parseInline, verbatim, type Block, type Cell, type ReportDocument, type TableBlock, type Tone } from "./document.js";

/*
 * Mô hình tài liệu → DOCX. Khổ A4 đứng, màu, phông, đầu trang, chân trang theo brand guideline (brand.ts, 27/12/2026).
 * Lề trái 30 mm để đóng tập; lề trên, dưới chừa chỗ cho đầu trang có logo và dải chân trang.
 */

/** docx tính cỡ chữ theo nửa điểm. */
const half = (pt: number): number => pt * 2;
const TABLE_SIZE = half(PT.small);
const MARGIN = { top: 32, right: 15, bottom: 22, left: 30 };
const HEADER_TOP = 10;
const FOOTER_BAND = 11;
const AUTO = LineRuleType.AUTO;
const LINE = 336; // giãn dòng 1,4
const TABLE_LINE = 276; // 1,15 trong bảng
const PAGE_TWIP = { width: 11906, height: 16838 }; // A4
const CONTENT_TWIP = convertMillimetersToTwip(210 - MARGIN.left - MARGIN.right);
const CONTENT_PX = ((210 - MARGIN.left - MARGIN.right) / 25.4) * 96;

const isBold = (tone: Tone | undefined): boolean => tone !== undefined && tone !== "normal";

interface RunStyle {
  bold?: boolean;
  size?: number;
  color?: string;
}

function runs(text: string, { bold = false, size, color }: RunStyle = {}): TextRun[] {
  return parseInline(text).flatMap((r) =>
    splitSymbols(r.text).map(
      (part) =>
        new TextRun({
          text: part.text,
          bold,
          ...(part.symbol ? { font: FALLBACK_FONT } : {}),
          ...(size === undefined ? {} : { size }),
          ...(color === undefined ? {} : { color }),
          ...(r.pos === "sub" ? { subScript: true } : r.pos === "sup" ? { superScript: true } : {})
        })
    )
  );
}

/** Kết luận không đạt là chỗ duy nhất trong nội dung dùng chữ đỏ. */
const toneStyle = (tone: Tone | undefined): RunStyle => ({ bold: isBold(tone), ...(tone === "fail" ? { color: BRAND.red } : tone === "pass" ? { color: BRAND.navy } : {}) });

const GRID = { style: BorderStyle.SINGLE, size: 2, color: BRAND.steel };
const ALIGN = { left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT };

function table(block: TableBlock): Table {
  const widths = block.widths.map((w) => Math.round((CONTENT_TWIP * w) / 100));
  const cell = (c: string | Cell, i: number, head = false): TableCell => {
    const { text, tone, align = "left" }: Cell = typeof c === "string" ? { text: c } : c;
    return new TableCell({
      width: { size: widths[i] ?? 0, type: WidthType.DXA },
      verticalAlign: VerticalAlignTable.CENTER,
      margins: { top: 40, bottom: 40, left: 70, right: 70 },
      ...(head ? { shading: { fill: BRAND.navy } } : {}),
      children: [
        new Paragraph({
          alignment: head ? AlignmentType.CENTER : ALIGN[align],
          spacing: { line: TABLE_LINE, lineRule: AUTO },
          children: runs(text, { ...(head ? { bold: true, color: BRAND.white } : toneStyle(tone)), size: TABLE_SIZE })
        })
      ]
    });
  };
  return new Table({
    width: { size: CONTENT_TWIP, type: WidthType.DXA },
    columnWidths: widths,
    layout: TableLayoutType.FIXED,
    borders: { top: GRID, bottom: GRID, left: GRID, right: GRID, insideHorizontal: GRID, insideVertical: GRID },
    rows: [
      new TableRow({ tableHeader: true, cantSplit: true, children: block.head.map((c, i) => cell(c, i, true)) }),
      ...block.rows.map((r) => new TableRow({ cantSplit: true, children: r.map((c, i) => cell(c, i)) }))
    ]
  });
}

const NONE = { style: BorderStyle.NONE, size: 0, color: "auto" };
const NO_BORDERS = { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE };

function plainTable(widthsPct: readonly number[], rows: ReadonlyArray<readonly Paragraph[][]>): Table {
  const widths = widthsPct.map((w) => Math.round((CONTENT_TWIP * w) / 100));
  return new Table({
    width: { size: CONTENT_TWIP, type: WidthType.DXA },
    columnWidths: widths,
    layout: TableLayoutType.FIXED,
    borders: NO_BORDERS,
    rows: rows.map((r) => new TableRow({ cantSplit: true, children: r.map((children, i) => new TableCell({ width: { size: widths[i] ?? 0, type: WidthType.DXA }, children })) }))
  });
}

/** Vẽ SVG thành PNG (trình duyệt làm bằng canvas). Không có thì hình được thay bằng dòng ghi chú, không bỏ im lặng. */
export type Rasterize = (svg: string, widthPx: number, heightPx: number) => Promise<Uint8Array>;

/** `keepNext`: giữ dòng cuối của khối cùng trang với khối sau (khối chữ ký không đứng một mình một trang). */
async function blockChildren(b: Block, rasterize: Rasterize | undefined, keepNext: boolean): Promise<Array<Paragraph | Table>> {
  switch (b.kind) {
    case "heading":
      return [
        new Paragraph({
          heading: b.level === 1 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2,
          keepNext: true,
          pageBreakBefore: b.pageBreakBefore ?? false,
          children: runs(b.text, { bold: true, color: BRAND.navy })
        })
      ];
    case "paragraph":
      return [new Paragraph({ spacing: { before: 80, after: 80 }, children: runs(b.text, toneStyle(b.tone)) })];
    case "bullets":
      return b.items.map((text, i) => new Paragraph({ keepNext: keepNext && i === b.items.length - 1, numbering: { reference: "bullets", level: 0 }, spacing: { before: 40, after: 40 }, children: runs(text) }));
    case "table":
      return [table(b), new Paragraph({ spacing: { before: 0, after: 60 }, children: [] })];
    case "figure": {
      const caption = new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 120 }, children: runs(b.caption, { size: TABLE_SIZE, color: BRAND.steel }) });
      if (rasterize === undefined) return [new Paragraph({ alignment: AlignmentType.CENTER, children: runs("(Hình không nhúng được, xem bản in PDF)") }), caption];
      const scale = Math.min(1, (CONTENT_PX * 0.95) / b.widthPx);
      return [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          keepNext: true,
          spacing: { before: 120 },
          children: [
            new ImageRun({
              type: "png",
              data: await rasterize(b.svg, b.widthPx, b.heightPx),
              transformation: { width: Math.round(b.widthPx * scale), height: Math.round(b.heightPx * scale) },
              altText: { name: b.caption, title: b.caption, description: b.alt }
            })
          ]
        }),
        caption
      ];
    }
    case "signatures": {
      const center = (text: string, bold: boolean, before = 0) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before }, children: runs(text, { bold }) });
      return [new Paragraph({ keepNext: true, spacing: { before: 200 }, children: [] }), plainTable(b.columns.map(() => 100 / b.columns.length), [b.columns.map((c) => [center(c.role, true), center(verbatim(c.name), true, 1300)])])];
    }
  }
}

function letterhead({ name, logo: dataUrl }: ReportDocument["letterhead"]): Header {
  const logo = readLogo(dataUrl);
  const mark =
    logo === null
      ? runs(verbatim(name), { bold: true, color: BRAND.navy })
      : [new ImageRun({ type: "png", data: logo.bytes, transformation: logoSize(logo), altText: { name: "Logo", title: name, description: `Logo ${name}`.trim() } })];
  return new Header({
    children: [new Paragraph({ spacing: { line: 240, lineRule: AUTO }, border: { bottom: { style: BorderStyle.SINGLE, size: 12, space: 6, color: BRAND.red } }, children: mark })]
  });
}

/** Dải chân trang navy tràn hết bề ngang giấy, chữ thẳng lề nội dung. */
function footerBand(text: string): Footer {
  const left = convertMillimetersToTwip(MARGIN.left);
  const right = convertMillimetersToTwip(MARGIN.right);
  const widths = [PAGE_TWIP.width - right - 2000, 2000 + right];
  const style = { size: TABLE_SIZE, color: BRAND.white };
  const borders: ITableCellBorders = { top: NONE, bottom: NONE, left: NONE, right: NONE };
  const cell = (i: number, margins: { left?: number; right?: number }, alignment: (typeof AlignmentType)[keyof typeof AlignmentType], children: TextRun[]) =>
    new TableCell({
      width: { size: widths[i] ?? 0, type: WidthType.DXA },
      shading: { fill: BRAND.navy },
      borders,
      margins: { left: 0, right: 0, ...margins },
      verticalAlign: VerticalAlignTable.CENTER,
      children: [new Paragraph({ alignment, spacing: { line: 240, lineRule: AUTO }, children })]
    });
  return new Footer({
    children: [
      new Table({
        width: { size: PAGE_TWIP.width, type: WidthType.DXA },
        columnWidths: widths,
        indent: { size: -left, type: WidthType.DXA },
        layout: TableLayoutType.FIXED,
        borders: NO_BORDERS,
        rows: [
          new TableRow({
            height: { value: convertMillimetersToTwip(FOOTER_BAND), rule: HeightRule.EXACT },
            children: [
              cell(0, { left }, AlignmentType.LEFT, runs(text, style)),
              cell(1, { right }, AlignmentType.RIGHT, [new TextRun({ ...style, children: ["Trang ", PageNumber.CURRENT, "/", PageNumber.TOTAL_PAGES] })])
            ]
          })
        ]
      }),
      // Word bắt buộc có đoạn văn sau bảng: để cao 1 pt cho dải màu sát mép giấy.
      new Paragraph({ spacing: { before: 0, after: 0, line: 20, lineRule: LineRuleType.EXACT }, children: [] })
    ]
  });
}

export interface DocxOptions {
  rasterize?: Rasterize;
  /** File TTF của phông thương hiệu để nhúng vào Word; không có thì máy chưa cài phông sẽ hiện phông thay thế. */
  fonts?: { regular: Uint8Array; bold: Uint8Array };
}

export async function buildDocx(doc: ReportDocument, options: DocxOptions = {}): Promise<Document> {
  const children: Array<Paragraph | Table> = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: runs(doc.title, { bold: true, color: BRAND.navy }) }),
    new Paragraph({ spacing: { after: 160 }, children: runs(doc.subtitle, { color: BRAND.steel }) }),
    plainTable([32, 68], doc.meta.map(([label, value]) => [[new Paragraph({ children: runs(`${label}:`, { bold: true }) })], [new Paragraph({ children: runs(verbatim(value)) })]]))
  ];
  for (const [i, b] of doc.blocks.entries()) children.push(...(await blockChildren(b, options.rasterize, doc.blocks[i + 1]?.kind === "signatures")));

  const section: ISectionOptions = {
    properties: {
      page: {
        size: PAGE_TWIP,
        margin: {
          top: convertMillimetersToTwip(MARGIN.top),
          right: convertMillimetersToTwip(MARGIN.right),
          bottom: convertMillimetersToTwip(MARGIN.bottom),
          left: convertMillimetersToTwip(MARGIN.left),
          header: convertMillimetersToTwip(HEADER_TOP),
          footer: 0
        }
      }
    },
    headers: { default: letterhead(doc.letterhead) },
    footers: { default: footerBand(doc.footer) },
    children
  };
  const heading = (pt: number, before: number, after = 80) => ({ run: { font: FONT, size: half(pt), bold: true, color: BRAND.navy }, paragraph: { spacing: { before, after, line: 288, lineRule: AUTO } } });
  const { fonts } = options;
  return new Document({
    title: doc.title,
    creator: "KiemToanAoDuong",
    description: doc.subtitle,
    ...(fonts === undefined ? {} : { fonts: [{ name: FONT, data: Buffer.from(fonts.regular), bold: Buffer.from(fonts.bold) }] }),
    styles: {
      default: {
        document: { run: { font: FONT, size: half(PT.body), color: BRAND.ink }, paragraph: { spacing: { line: LINE, lineRule: AUTO } } },
        title: heading(PT.title, 0, 100),
        heading1: heading(PT.heading, 280),
        heading2: heading(PT.body, 160)
      }
    },
    numbering: { config: [{ reference: "bullets", levels: [{ level: 0, format: LevelFormat.BULLET, text: "–", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360, hanging: 260 } } } }] }] },
    sections: [section]
  });
}

/** DOCX dạng Blob (trình duyệt) – tải xuống trực tiếp. */
export async function docxBlob(doc: ReportDocument, options?: DocxOptions): Promise<Blob> {
  return Packer.toBlob(await buildDocx(doc, options));
}

/** DOCX dạng byte (Node: test, CLI). */
export async function docxBytes(doc: ReportDocument, options?: DocxOptions): Promise<Uint8Array> {
  return new Uint8Array(await Packer.toArrayBuffer(await buildDocx(doc, options)));
}
