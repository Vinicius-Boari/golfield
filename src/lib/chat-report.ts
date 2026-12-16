import Papa from "papaparse";

const CSV_FENCE = /```[ \t]*(csv|tsv)[ \t]*\r?\n([\s\S]*?)```/gi;

function markdownCell(value: string) {
  return value
    .trim()
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    .replace(/\r?\n/g, "<br>");
}

/** Turns AI-generated CSV fences into real tables, including in saved messages. */
export function formatChatReport(text: string) {
  return text.replace(CSV_FENCE, (block, _language: string, source: string) => {
    const parsed = Papa.parse<string[]>(source.trim(), { skipEmptyLines: true });
    if (parsed.errors.length > 0 || parsed.data.length === 0) return block;

    const width = Math.max(...parsed.data.map((row) => row.length));
    if (width < 2) return block;

    const [header = [], ...rows] = parsed.data;
    const headings = Array.from(
      { length: width },
      (_, index) => header[index]?.trim() || `Coluna ${index + 1}`,
    );
    const lines = [
      `| ${headings.map(markdownCell).join(" | ")} |`,
      `| ${Array.from({ length: width }, () => "---").join(" | ")} |`,
      ...rows.map(
        (row) =>
          `| ${Array.from({ length: width }, (_, index) => markdownCell(row[index] ?? "")).join(" | ")} |`,
      ),
    ];

    return `\n\n${lines.join("\n")}\n\n`;
  });
}

/** Prints only one rendered answer, without the conversation navigation or composer. */
export function printChatReport(content: HTMLElement) {
  const printWindow = window.open("", "_blank");
  if (!printWindow) return false;

  const report = content.cloneNode(true) as HTMLElement;
  report.querySelectorAll("button, [role='button']").forEach((element) => element.remove());
  const landscape = Array.from(report.querySelectorAll("table")).some(
    (table) => (table.querySelector("tr")?.children.length ?? 0) > 5,
  );
  const date = new Date().toLocaleString("pt-BR");

  printWindow.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>GolField IA - Relatório</title>
<style>
@page{size:A4 ${landscape ? "landscape" : "portrait"};margin:14mm}
:root{--ink:#18352a;--accent:#25684d;--line:#b9c9c0;--heading:#e8f1ec;--stripe:#f5f8f6;--muted:#59665f}
*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0;padding:24px;color:var(--ink);font-family:Arial,Helvetica,sans-serif;background:#fff}
@media print{body{padding:0}}
header{display:flex;justify-content:space-between;align-items:flex-end;gap:20px;border-bottom:3px solid var(--accent);padding-bottom:12px;margin-bottom:24px}
header h1{margin:0;color:var(--accent);font-size:22px}
header p{margin:4px 0 0;color:var(--muted);font-size:10px;text-align:right}
main h1,main h2,main h3,main h4{color:var(--accent);break-after:avoid;margin:22px 0 8px;line-height:1.25}
main h1{font-size:20px}main h2{font-size:17px;border-bottom:1px solid var(--line);padding-bottom:6px}main h3{font-size:14px}
p,li{font-size:11px;line-height:1.55}p{margin:8px 0}ul,ol{padding-left:22px}li{margin:4px 0}
strong{font-weight:700}a{color:var(--accent);text-decoration:none}
table{width:100%;border-collapse:collapse;margin:14px 0 22px;font-size:10px;line-height:1.35}
thead{display:table-header-group}tr{break-inside:avoid}
th,td{border:1px solid var(--line);padding:7px 8px;text-align:left;vertical-align:top;overflow-wrap:anywhere}
th{background:var(--heading);color:var(--ink);font-weight:700}
tbody tr:nth-child(even) td{background:var(--stripe)}
pre{white-space:pre-wrap;overflow-wrap:anywhere;border:1px solid var(--line);padding:10px;font-size:9px}
code{font-family:Consolas,monospace}img{max-width:100%}
</style></head><body>
<header><h1>GolField IA</h1><p>Relatório<br>Gerado em ${date}</p></header>
<main>${report.innerHTML}</main>
<script>window.onafterprint=function(){window.close()};window.onload=function(){window.focus();window.print()}</script>
</body></html>`);
  printWindow.document.close();
  return true;
}
