import type { SheetName } from "../schema";

/** Low-level Google Drive/Sheets operations — inject a fake in tests. */
export interface SheetsBackend {
  /** Find spreadsheet by exact name; return id or null. */
  findSpreadsheetByName(name: string): Promise<string | null>;

  /** Create spreadsheet with the given sheet titles; return id. */
  createSpreadsheet(title: string, sheetTitles: string[]): Promise<string>;

  /** Read first row (headers) for each sheet. */
  getHeaders(spreadsheetId: string, sheets: SheetName[]): Promise<
    Partial<Record<SheetName, string[]>>
  >;

  /** Read all data rows (excluding header) as objects keyed by header. */
  readRows(
    spreadsheetId: string,
    sheet: SheetName,
  ): Promise<Record<string, string>[]>;

  /** Replace all rows including header (full sheet rewrite). */
  writeSheet(
    spreadsheetId: string,
    sheet: SheetName,
    headers: readonly string[],
    rows: Record<string, string>[],
  ): Promise<void>;

  /** Append data rows (no header). */
  appendRows(
    spreadsheetId: string,
    sheet: SheetName,
    headers: readonly string[],
    rows: Record<string, string>[],
  ): Promise<void>;
}
