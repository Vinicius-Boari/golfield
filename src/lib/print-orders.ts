// Clean, standalone print layout for orders (opens a print-only window).
import { displayBooleanValue } from "@/lib/boolean-labels";

const esc = (v: string) =>
  v.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );

export function printOrders(
  title: string,
  headers: string[],
  rows: Record<string, string>[],
  subtitle: string,
) {
  const w = window.open("", "_blank");
  if (!w) return false;
  const cols = headers.filter((h) => !h.startsWith("__"));
  const head = cols.map((h, i) => `<th>${esc(i === 0 ? "Pedido" : h)}</th>`).join("");
  const body = rows
    .map((r) => `<tr>${cols.map((h) => `<td>${esc(displayBooleanValue(r[h] ?? "").trim())}</td>`).join("")}</tr>`)
    .join("");
  const date = new Date().toLocaleString("pt-BR");
  w.document
    .write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>GolField - ${esc(title)}</title>
<style>
@page{size:A4 landscape;margin:10mm}
*{box-sizing:border-box}
body{font-family:Arial,Helvetica,sans-serif;color:#111;margin:0;padding:12px}
header{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:2px solid #0e7490;padding-bottom:6px;margin-bottom:10px}
h1{font-size:16px;margin:0;color:#0e7490}
.meta{font-size:10px;color:#444;text-align:right}
table{width:100%;border-collapse:collapse;table-layout:fixed}
th,td{border:1px solid #999;padding:4px 5px;font-size:9px;text-align:left;vertical-align:middle;word-wrap:break-word;overflow-wrap:anywhere;line-height:1.25}
th{background:#e0f2fe;font-weight:700;text-transform:uppercase;font-size:8px}
td:first-child,th:first-child{font-weight:700}
tbody tr:nth-child(even) td{background:#f6f8fa}
thead{display:table-header-group}
tr{break-inside:avoid}
*{-webkit-print-color-adjust:exact;print-color-adjust:exact}
</style></head><body>
<header><h1>GolField · ${esc(title)}</h1><div class="meta">${esc(subtitle)} · ${rows.length} pedido(s)<br>${esc(date)}</div></header>
<table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
<script>window.onload=function(){window.focus();window.print();setTimeout(function(){window.close()},300)}</script>
</body></html>`);
  w.document.close();
  return true;
}
