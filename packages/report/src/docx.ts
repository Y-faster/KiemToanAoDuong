import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlignTable,
  WidthType,
  convertMillimetersToTwip,
  type ISectionOptions
} from "docx";
import { parseInline, verbatim, type Block, type Cell, type ReportDocument, type TableBlock, type Tone } from "./document.js";

/*
 * Mô hình tài liệu → DOCX. Khổ A4 đứng, Times New Roman 13, lề 20/15/20/30 mm (design system duyệt 10/12/2026), đen trắng.
 */

const FONT = "Times New Roman";
const SIZE = 26; // nửa điểm: 13 pt
const TABLE_SIZE = 22; // 11 pt
const MARGIN = { top: 20, right: 15, bottom: 20, left: 30 };
const CONTENT_TWIP = convertMillimetersToTwip(210 - MARGIN.left - MARGIN.right);
const CONTENT_PX = ((210 - MARGIN.left - MARGIN.right) / 25.4) * 96;

const isBold = (tone: Tone | undefined): boolean => tone !== undefined && tone !== "normal";

function runs(text: string, opts: { bold?: boolean; size?: number } = {}): TextRun[] {
  return parseInline(text).map(
    (r) => new TextRun({ text: r.text, bold: opts.bold ?? false, ...(opts.size === undefined ? {} : { size: opts.size }), ...(r.pos === "sub" ? { subScript: true } : r.pos === "sup" ? { superScript: true } : {}) })
  );
}

const ALIGN = { left: AlignmentType.LEFT, center: AlignmentType.CENTER, right: AlignmentType.RIGHT };

function table(block: TableBlock): Table {
  const widths = block.widths.map((w) => Math.round((CONTENT_TWIP * w) / 100));
  const cell = (c: string | Cell, i: number, head = false): TableCell => {
    const { text, tone, align = "left" }: Cell = typeof c === "string" ? { text: c } : c;
    return new TableCell({
      width: { size: widths[i] ?? 0, type: WidthType.DXA },
      verticalAlign: VerticalAlignTable.CENTER,
      margins: { top: 40, bottom: 40, left: 70, right: 70 },
      ...(head ? { shading: { fill: "E7E7E7" } } : {}),
      children: [new Paragraph({ alignment: head ? AlignmentType.CENTER : ALIGN[align], children: runs(text, { bold: head || isBold(tone), size: TABLE_SIZE }) })]
    });
  };
  return new Table({
    width: { size: CONTENT_TWIP, type: WidthType.DXA },
    columnWidths: widths,
    layout: TableLayoutType.FIXED,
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

async function blockChildren(b: Block, rasterize: Rasterize | undefined): Promise<Array<Paragraph | Table>> {
  switch (b.kind) {
    case "heading":
      return [
        new Paragraph({
          heading: b.level === 1 ? HeadingLevel.HEADING_1 : HeadingLevel.HEADING_2,
          keepNext: true,
          pageBreakBefore: b.pageBreakBefore ?? false,
          children: runs(b.text, { bold: true })
        })
      ];
    case "paragraph":
      return [new Paragraph({ spacing: { before: 80, after: 80 }, children: runs(b.text, { bold: isBold(b.tone) }) })];
    case "bullets":
      return b.items.map((text) => new Paragraph({ numbering: { reference: "bullets", level: 0 }, spacing: { before: 40, after: 40 }, children: runs(text) }));
    case "table":
      return [table(b), new Paragraph({ spacing: { before: 0, after: 60 }, children: [] })];
    case "figure": {
      const caption = new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 120 }, children: runs(b.caption, { bold: true }) });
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
      return [new Paragraph({ spacing: { before: 200 }, children: [] }), plainTable(b.columns.map(() => 100 / b.columns.length), [b.columns.map((c) => [center(c.role, true), center(verbatim(c.name), true, 1300)])])];
    }
  }
}

export async function buildDocx(doc: ReportDocument, options: { rasterize?: Rasterize } = {}): Promise<Document> {
  const children: Array<Paragraph | Table> = [
    new Paragraph({ heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER, children: runs(doc.title, { bold: true }) }),
    new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 160 }, children: [new TextRun({ text: doc.subtitle, italics: true })] }),
    plainTable([32, 68], doc.meta.map(([label, value]) => [[new Paragraph({ children: [new TextRun({ text: `${label}:`, bold: true })] })], [new Paragraph({ children: [new TextRun(value)] })]]))
  ];
  for (const b of doc.blocks) children.push(...(await blockChildren(b, options.rasterize)));

  const section: ISectionOptions = {
    properties: {
      page: {
        size: { width: 11906, height: 16838 } /* A4, twip */,
        margin: {
          top: convertMillimetersToTwip(MARGIN.top),
          right: convertMillimetersToTwip(MARGIN.right),
          bottom: convertMillimetersToTwip(MARGIN.bottom),
          left: convertMillimetersToTwip(MARGIN.left)
        }
      }
    },
    footers: {
      default: new Footer({
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            children: [new TextRun({ size: 18, children: [`${doc.footer}. Trang `, PageNumber.CURRENT, "/", PageNumber.TOTAL_PAGES] })]
          })
        ]
      })
    },
    children
  };
  const heading = (size: number, before: number) => ({ run: { font: FONT, size, bold: true, color: "000000" }, paragraph: { spacing: { before, after: 80 } } });
  return new Document({
    title: doc.title,
    creator: "KiemToanAoDuong",
    description: doc.subtitle,
    styles: { default: { document: { run: { font: FONT, size: SIZE } }, title: { run: { font: FONT, size: 30, bold: true, color: "000000" }, paragraph: { spacing: { after: 60 } } }, heading1: heading(SIZE, 240), heading2: heading(SIZE, 140) } },
    numbering: { config: [{ reference: "bullets", levels: [{ level: 0, format: LevelFormat.BULLET, text: "–", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 360, hanging: 260 } } } }] }] },
    sections: [section]
  });
}

/** DOCX dạng Blob (trình duyệt) – tải xuống trực tiếp. */
export async function docxBlob(doc: ReportDocument, options?: { rasterize?: Rasterize }): Promise<Blob> {
  return Packer.toBlob(await buildDocx(doc, options));
}

/** DOCX dạng byte (Node: test, CLI). */
export async function docxBytes(doc: ReportDocument, options?: { rasterize?: Rasterize }): Promise<Uint8Array> {
  return new Uint8Array(await Packer.toArrayBuffer(await buildDocx(doc, options)));
}
