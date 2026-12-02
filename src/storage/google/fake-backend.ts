import {
  HEADERS,
  SHEET_NAMES,
  type SheetName,
} from "../schema";
import type { SheetsBackend } from "./backend";

interface FakeSheet {
  headers: string[];
  rows: string[][];
}

/**
 * In-process SheetsBackend for unit tests (no network).
 */
export class FakeSheetsBackend implements SheetsBackend {
  private spreadsheets = new Map<
    string,
    { title: string; sheets: Map<SheetName, FakeSheet> }
  >;
  private nextId = 1;
  failNextWrites = 0;

  async findSpreadsheetByName(name: string): Promise<string | null> {
    for (const [id, ss] of this.spreadsheets) {
      if (ss.title === name) return id;
    }
    return null;
  }

  async createSpreadsheet(
    title: string,
    sheetTitles: string[],
  ): Promise<string> {
    const id = `fake-${this.nextId++}`;
    const sheets = new Map<SheetName, FakeSheet>();
    for (const name of sheetTitles) {
      const sheetName = name as SheetName;
      sheets.set(sheetName, {
        headers: [...(HEADERS[sheetName] ?? [])],
        rows: [],
      });
    }
    this.spreadsheets.set(id, { title, sheets });
    return id;
  }

  async getHeaders(
    spreadsheetId: string,
    sheets: SheetName[],
  ): Promise<Partial<Record<SheetName, string[]>>> {
    const ss = this.require(spreadsheetId);
    const out: Partial<Record<SheetName, string[]>> = {};
    for (const name of sheets) {
      const sheet = ss.sheets.get(name);
      if (sheet) out[name] = [...sheet.headers];
    }
    return out;
  }

  async readRows(
    spreadsheetId: string,
    sheet: SheetName,
  ): Promise<Record<string, string>[]> {
    const s = this.requireSheet(spreadsheetId, sheet);
    return s.rows.map((row) => {
      const obj: Record<string, string> = {};
      s.headers.forEach((h, i) => {
        obj[h] = row[i] ?? "";
      });
      return obj;
    });
  }

  async writeSheet(
    spreadsheetId: string,
    sheet: SheetName,
    headers: readonly string[],
    rows: Record<string, string>[],
  ): Promise<void> {
    this.maybeFail();
    const s = this.requireSheet(spreadsheetId, sheet);
    s.headers = [...headers];
    s.rows = rows.map((r) => headers.map((h) => r[h] ?? ""));
  }

  async appendRows(
    spreadsheetId: string,
    sheet: SheetName,
    headers: readonly string[],
    rows: Record<string, string>[],
  ): Promise<void> {
    this.maybeFail();
    const s = this.requireSheet(spreadsheetId, sheet);
    for (const r of rows) {
      s.rows.push(headers.map((h) => r[h] ?? ""));
    }
  }

  /** Test helper */
  getSpreadsheetIdByTitle(title: string): string | null {
    for (const [id, ss] of this.spreadsheets) {
      if (ss.title === title) return id;
    }
    return null;
  }

  private maybeFail(): void {
    if (this.failNextWrites > 0) {
      this.failNextWrites -= 1;
      const err = Object.assign(new Error("simulated rate limit"), {
        code: 429,
      });
      throw err;
    }
  }

  private require(spreadsheetId: string) {
    const ss = this.spreadsheets.get(spreadsheetId);
    if (!ss) throw new Error(`Unknown spreadsheet ${spreadsheetId}`);
    return ss;
  }

  private requireSheet(spreadsheetId: string, sheet: SheetName): FakeSheet {
    const ss = this.require(spreadsheetId);
    let s = ss.sheets.get(sheet);
    if (!s) {
      s = { headers: [...HEADERS[sheet]], rows: [] };
      ss.sheets.set(sheet, s);
    }
    // Ensure all expected sheets exist for validation tests
    for (const name of SHEET_NAMES) {
      if (!ss.sheets.has(name)) {
        ss.sheets.set(name, { headers: [...HEADERS[name]], rows: [] });
      }
    }
    return ss.sheets.get(sheet)!;
  }
}
