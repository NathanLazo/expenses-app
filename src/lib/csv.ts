import { localeFor } from "~/lib/format";

type Cell = string | number | null;

/** Una hoja de cálculo ejecuta como fórmula lo que empieza así. */
const FORMULA = /^[=+\-@\t\r]/;

/**
 * CSV que Excel abre bien según la moneda: donde el decimal es coma, las
 * columnas se separan con punto y coma.
 */
export function toCsv(rows: readonly Cell[][], currency: string) {
  const decimal =
    new Intl.NumberFormat(localeFor(currency))
      .formatToParts(0.5)
      .find(({ type }) => type === "decimal")?.value ?? ".";
  const separator = decimal === "," ? ";" : ",";

  const write = (cell: Cell) => {
    if (cell === null) return "";
    if (typeof cell === "number") return cell.toFixed(2).replace(".", decimal);
    const text = FORMULA.test(cell) ? `'${cell}` : cell;
    return /[",;\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };

  return rows.map((row) => row.map(write).join(separator)).join("\r\n");
}

export function downloadCsv(fileName: string, csv: string) {
  // La marca inicial le dice a Excel que los acentos vienen en UTF-8.
  const url = URL.createObjectURL(
    new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}
