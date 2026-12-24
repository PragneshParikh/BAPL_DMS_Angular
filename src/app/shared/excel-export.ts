import * as XLSX from 'xlsx';

type ExcelCell = string | number | boolean | Date | null | undefined;

export function exportExcelFile(
  headers: readonly string[],
  rows: readonly (readonly ExcelCell[])[],
  fileName: string,
  sheetName: string
): void {
  const worksheet = XLSX.utils.aoa_to_sheet([
    [...headers],
    ...rows.map(row => [...row])
  ]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
  const safeFileName = fileName.replace(/[<>:"/\\|?*]+/g, '_');
  XLSX.writeFile(workbook, safeFileName.toLowerCase().endsWith('.xlsx') ? safeFileName : `${safeFileName}.xlsx`);
}
