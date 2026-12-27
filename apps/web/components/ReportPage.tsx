import { parseInline, type Block, type Cell, type ReportDocument } from "@kiemtoan/report";
import { cn } from "@kiemtoan/ui";

/* Mô hình tài liệu của packages/report → trang A4 (CSS .report-page của packages/ui). Cùng nội dung với bản Word. */

function Inline({ text }: { text: string }) {
  return parseInline(text).map((r, i) => (r.pos === "sub" ? <sub key={i}>{r.text}</sub> : r.pos === "sup" ? <sup key={i}>{r.text}</sup> : <span key={i}>{r.text}</span>));
}

function TableCell({ cell }: { cell: string | Cell }) {
  const { text, tone = "normal", align = "left" }: Cell = typeof cell === "string" ? { text: cell } : cell;
  return (
    <td data-align={align} data-strong={tone !== "normal"}>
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
        <p data-strong={b.tone !== undefined && b.tone !== "normal"}>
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

export function ReportPage({ document: d }: { document: ReportDocument }) {
  return (
    <article className="report-page" data-testid="report-page">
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
