import { parseInline, type Block, type Cell, type ReportDocument } from "@kiemtoan/report";
import { LOGO_BOX_MM } from "@kiemtoan/report/brand";
import { cn } from "@kiemtoan/ui";

/* Mô hình tài liệu của packages/report → trang A4 (CSS .report-page của packages/ui). Cùng nội dung với bản Word. */

function Inline({ text }: { text: string }) {
  return parseInline(text).map((r, i) => (r.pos === "sub" ? <sub key={i}>{r.text}</sub> : r.pos === "sup" ? <sup key={i}>{r.text}</sup> : <span key={i}>{r.text}</span>));
}

function TableCell({ cell }: { cell: string | Cell }) {
  const { text, tone = "normal", align = "left" }: Cell = typeof cell === "string" ? { text: cell } : cell;
  return (
    <td data-align={align} data-strong={tone !== "normal"} data-tone={tone}>
      <Inline text={text} />
    </td>
  );
}

function BlockView({ block: b }: { block: Block }) {
  switch (b.kind) {
    case "heading": {
      const Tag = b.level === 1 ? "h2" : "h3";
      return (
        <Tag className={cn(b.pageBreakBefore === true && "report-new-page")}>
          <Inline text={b.text} />
        </Tag>
      );
    }
    case "paragraph":
      return (
        <p data-strong={b.tone !== undefined && b.tone !== "normal"} data-tone={b.tone}>
          <Inline text={b.text} />
        </p>
      );
    case "bullets":
      return (
        <ul>
          {b.items.map((t, i) => (
            <li key={i}>
              <Inline text={t} />
            </li>
          ))}
        </ul>
      );
    case "table":
      return (
        <table>
          <colgroup>
            {b.widths.map((w, i) => (
              <col key={i} style={{ width: `${w}%` }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {b.head.map((t, i) => (
                <th key={i} scope="col">
                  <Inline text={t} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {b.rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, k) => (
                  <TableCell key={k} cell={c} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    case "figure":
      return (
        <figure>
          {/* SVG do packages/report dựng, chữ đã được thoát ký tự (section-drawing.ts). */}
          <div role="img" aria-label={b.alt} dangerouslySetInnerHTML={{ __html: b.svg }} />
          <figcaption>
            <Inline text={b.caption} />
          </figcaption>
        </figure>
      );
    case "signatures":
      return (
        <div className="report-signatures">
          {b.columns.map((c) => (
            <div key={c.role}>
              <p>{c.role}</p>
              <p>{c.name}</p>
            </div>
          ))}
        </div>
      );
  }
}

/** Chuỗi CSS: mọi ký tự ngoài chữ, số viết dạng mã để chữ người dùng nhập không phá được cú pháp. */
const cssString = (text: string): string => `"${text.replace(/[^\p{L}\p{N}]/gu, (c) => `\\${(c.codePointAt(0) ?? 32).toString(16)} `)}"`;

/** Đầu trang, chân trang lặp lại ở mọi trang in: CSS chỉ nhận qua ô lề của @page, định dạng ở report.css. */
function pageMarginCss({ letterhead: { name, logo }, footer }: ReportDocument): string {
  const top = logo === "" ? `content: ${cssString(name)};` : `content: ""; background: url("${logo}") no-repeat left top / auto; background-size: contain; background-origin: content-box; padding: 0 calc(100% - ${LOGO_BOX_MM.width}mm) 2mm 0;`;
  return `@page { @top-left { ${top} } @bottom-left { content: ${cssString(footer)}; } }`;
}

export function ReportPage({ document: d }: { document: ReportDocument }) {
  return (
    <article className="report-page" data-testid="report-page">
      <style>{pageMarginCss(d)}</style>
      <div className="report-letterhead" data-testid="report-letterhead">
        {/* Ảnh data URL người dùng nhập; bản xuất tĩnh không tối ưu ảnh nên dùng <img>. */}
        {d.letterhead.logo === "" ? d.letterhead.name : <img src={d.letterhead.logo} alt={`Logo ${d.letterhead.name}`.trim()} />}
      </div>
      <h1>{d.title}</h1>
      <p className="report-subtitle">{d.subtitle}</p>
      <dl>
        {d.meta.map(([label, value]) => (
          <div key={label} className="contents">
            <dt>{label}:</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {d.blocks.map((b, i) => (
        <BlockView key={i} block={b} />
      ))}
    </article>
  );
}
