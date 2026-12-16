import { strToU8, zipSync } from "fflate";

export type ChatReportExcelRow = {
  cells: string[];
  kind?: "heading" | "table-header" | "table-body";
};

function cleanText(value: string) {
  return value.replace(/\u00a0/g, " ").replace(/[ \t]+/g, " ").trim();
}

/** Converts the rendered answer into rows without changing the report's values. */
export function chatReportExcelRows(content: HTMLElement): ChatReportExcelRow[] {
  const rows: ChatReportExcelRow[] = [];
  const blocks = content.querySelectorAll("h1, h2, h3, h4, h5, h6, p, li, tr, pre");

  const blankRow = () => {
    if (rows.length > 0 && rows[rows.length - 1]?.cells.length !== 0) {
      rows.push({ cells: [] });
    }
  };

  blocks.forEach((element) => {
    if (element.closest("button, [role='button']")) return;

    if (element.tagName === "TR") {
      const cells = Array.from(element.children)
        .filter((cell) => cell.tagName === "TH" || cell.tagName === "TD")
        .map((cell) => cleanText((cell as HTMLElement).innerText));
      if (cells.length > 0) {
        rows.push({
          cells,
          kind: element.closest("thead") ? "table-header" : "table-body",
        });
      }
      return;
    }

    if (element.closest("table")) return;
    if (element.tagName !== "LI" && element.closest("li")) return;

    const text = cleanText((element as HTMLElement).innerText);
    if (!text) return;
    rows.push({
      cells: [text],
      kind: /^H[1-6]$/.test(element.tagName) ? "heading" : undefined,
    });
    blankRow();
  });

  while (rows[rows.length - 1]?.cells.length === 0) rows.pop();
  if (rows.length === 0) throw new Error("O relatório não possui conteúdo para exportar.");
  return rows;
}

function xml(value: string) {
  return value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function columnName(index: number) {
  let name = "";
  let value = index + 1;
  while (value > 0) {
    name = String.fromCharCode(65 + ((value - 1) % 26)) + name;
    value = Math.floor((value - 1) / 26);
  }
  return name;
}

function styleForRow(row: ChatReportExcelRow) {
  if (row.kind === "table-header") return 1;
  if (row.kind === "heading") return 2;
  if (row.kind === "table-body") return 3;
  return 0;
}

/** Builds a genuine XLSX workbook; the visible menu still calls it simply Excel. */
export function createChatReportExcel(rows: ChatReportExcelRow[]) {
  const columnCount = Math.max(1, ...rows.map((row) => row.cells.length));
  const widths = Array.from({ length: columnCount }, (_, column) => {
    const longest = Math.max(
      8,
      ...rows.map((row) => Math.min(60, (row.cells[column] ?? "").length + 2)),
    );
    return `<col min="${column + 1}" max="${column + 1}" width="${longest}" customWidth="1"/>`;
  }).join("");

  const sheetRows = rows
    .map((row, rowIndex) => {
      const cells = row.cells
        .map((value, columnIndex) => {
          const reference = `${columnName(columnIndex)}${rowIndex + 1}`;
          const style = styleForRow(row);
          return `<c r="${reference}" t="inlineStr" s="${style}"><is><t xml:space="preserve">${xml(value.slice(0, 32767))}</t></is></c>`;
        })
        .join("");
      return `<row r="${rowIndex + 1}">${cells}</row>`;
    })
    .join("");

  const lastCell = `${columnName(columnCount - 1)}${Math.max(1, rows.length)}`;
  const worksheet = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:${lastCell}"/><cols>${widths}</cols><sheetData>${sheetRows}</sheetData></worksheet>`;
  const workbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Relatório" sheetId="1" r:id="rId1"/></sheets></workbook>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FF25684D"/><sz val="14"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF25684D"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFB9C9C0"/></left><right style="thin"><color rgb="FFB9C9C0"/></right><top style="thin"><color rgb="FFB9C9C0"/></top><bottom style="thin"><color rgb="FFB9C9C0"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

  return zipSync(
    {
      "[Content_Types].xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`),
      "_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
      "xl/workbook.xml": strToU8(workbook),
      "xl/_rels/workbook.xml.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`),
      "xl/worksheets/sheet1.xml": strToU8(worksheet),
      "xl/styles.xml": strToU8(styles),
    },
    { level: 6 },
  );
}

function reportFilename(extension: "pdf" | "xlsx") {
  return `relatorio-golfield-${new Date().toISOString().slice(0, 10)}.${extension}`;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function downloadChatReportExcel(content: HTMLElement) {
  const bytes = createChatReportExcel(chatReportExcelRows(content));
  const buffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  downloadBlob(blob, reportFilename("xlsx"));
}

/** Generates a text-based PDF with native tables, repeating headers across pages. */
export async function downloadChatReportPdf(content: HTMLElement) {
  const rows = chatReportExcelRows(content);
  const landscape = rows.some(
    (row) => row.kind === "table-header" && row.cells.length > 5,
  );
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);
  const documentForPdf = new jsPDF({
    unit: "mm",
    format: "a4",
    orientation: landscape ? "landscape" : "portrait",
  });
  const pageWidth = documentForPdf.internal.pageSize.getWidth();
  const pageHeight = documentForPdf.internal.pageSize.getHeight();

  documentForPdf.setFont("helvetica", "bold");
  documentForPdf.setFontSize(18);
  documentForPdf.setTextColor(37, 104, 77);
  documentForPdf.text("GolField IA", 14, 18);
  documentForPdf.setFont("helvetica", "normal");
  documentForPdf.setFontSize(8);
  documentForPdf.setTextColor(89, 102, 95);
  documentForPdf.text(
    `Relatório — Gerado em ${new Date().toLocaleString("pt-BR")}`,
    pageWidth - 14,
    18,
    { align: "right" },
  );
  documentForPdf.setDrawColor(37, 104, 77);
  documentForPdf.setLineWidth(0.8);
  documentForPdf.line(14, 24, pageWidth - 14, 24);

  let y = 34;
  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 14) {
      documentForPdf.addPage();
      y = 18;
    }
  };

  for (let index = 0; index < rows.length; index += 1) {
    const row = rows[index];
    if (!row) continue;
    if (row.cells.length === 0) {
      y += 3;
      continue;
    }

    if (row.kind === "table-header") {
      const body: string[][] = [];
      let next = index + 1;
      while (rows[next]?.kind === "table-body") {
        body.push(rows[next]?.cells ?? []);
        next += 1;
      }
      autoTable(documentForPdf, {
        head: [row.cells],
        body,
        startY: y,
        margin: { left: 14, right: 14, bottom: 14 },
        theme: "grid",
        showHead: "everyPage",
        rowPageBreak: "avoid",
        styles: {
          font: "helvetica",
          fontSize: 8,
          cellPadding: 2.2,
          textColor: [24, 53, 42],
          lineColor: [185, 201, 192],
          lineWidth: 0.1,
          overflow: "linebreak",
        },
        headStyles: {
          fillColor: [37, 104, 77],
          textColor: [255, 255, 255],
          fontStyle: "bold",
        },
        alternateRowStyles: { fillColor: [245, 248, 246] },
      });
      y = (
        documentForPdf as unknown as { lastAutoTable: { finalY: number } }
      ).lastAutoTable.finalY + 8;
      index = next - 1;
      continue;
    }

    const heading = row.kind === "heading";
    const text = row.cells.join(row.kind === "table-body" ? " | " : " ");
    documentForPdf.setFont("helvetica", heading ? "bold" : "normal");
    documentForPdf.setFontSize(heading ? 14 : 10);
    if (heading) documentForPdf.setTextColor(37, 104, 77);
    else documentForPdf.setTextColor(24, 53, 42);
    const lines = documentForPdf.splitTextToSize(text, pageWidth - 28) as string[];
    const lineHeight = heading ? 7 : 5;
    ensureSpace(lines.length * lineHeight + 4);
    documentForPdf.text(lines, 14, y);
    y += lines.length * lineHeight + (heading ? 5 : 3);
  }

  const blob = documentForPdf.output("blob");
  if (blob.size === 0) throw new Error("O PDF foi gerado vazio.");
  downloadBlob(blob, reportFilename("pdf"));
}
