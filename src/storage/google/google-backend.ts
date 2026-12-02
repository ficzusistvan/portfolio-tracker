import { google, type drive_v3, type sheets_v4 } from "googleapis";
import type { OAuth2Client } from "google-auth-library";
import type { SheetName } from "../schema";
import type { SheetsBackend } from "./backend";
import { withRetry } from "./retry";

export class GoogleApiBackend implements SheetsBackend {
  private readonly sheets: sheets_v4.Sheets;
  private readonly drive: drive_v3.Drive;

  constructor(auth: OAuth2Client) {
    this.sheets = google.sheets({ version: "v4", auth });
    this.drive = google.drive({ version: "v3", auth });
  }

  async findSpreadsheetByName(name: string): Promise<string | null> {
    return withRetry(async () => {
      const q = [
        "mimeType='application/vnd.google-apps.spreadsheet'",
        `name='${name.replace(/'/g, "\\'")}'`,
        "trashed=false",
      ].join(" and ");

      const res = await this.drive.files.list({
        q,
        spaces: "drive",
        fields: "files(id, name)",
        pageSize: 10,
      });

      const files = res.data.files ?? [];
      const exact = files.find((f) => f.name === name);
      return exact?.id ?? null;
    });
  }

  async createSpreadsheet(
    title: string,
    sheetTitles: string[],
  ): Promise<string> {
    return withRetry(async () => {
      const res = await this.sheets.spreadsheets.create({
        requestBody: {
          properties: { title },
          sheets: sheetTitles.map((sheetTitle, index) => ({
            properties: {
              title: sheetTitle,
              index,
            },
          })),
        },
        fields: "spreadsheetId",
      });
      const id = res.data.spreadsheetId;
      if (!id) throw new Error("Google Sheets create returned no spreadsheetId");
      return id;
    });
  }

  async getHeaders(
    spreadsheetId: string,
    sheets: SheetName[],
  ): Promise<Partial<Record<SheetName, string[]>>> {
    return withRetry(async () => {
      const ranges = sheets.map((s) => `${s}!1:1`);
      const res = await this.sheets.spreadsheets.values.batchGet({
        spreadsheetId,
        ranges,
        majorDimension: "ROWS",
      });

      const out: Partial<Record<SheetName, string[]>> = {};
      const valueRanges = res.data.valueRanges ?? [];
      sheets.forEach((name, i) => {
        const row = valueRanges[i]?.values?.[0] ?? [];
        out[name] = row.map((cell) => String(cell));
      });
      return out;
    });
  }

  async readRows(
    spreadsheetId: string,
    sheet: SheetName,
  ): Promise<Record<string, string>[]> {
    return withRetry(async () => {
      const res = await this.sheets.spreadsheets.values.get({
        spreadsheetId,
        range: `${sheet}!A:Z`,
        majorDimension: "ROWS",
      });
      const values = res.data.values ?? [];
      if (values.length === 0) return [];
      const headers = values[0].map((h) => String(h));
      return values.slice(1).map((row) => {
        const obj: Record<string, string> = {};
        headers.forEach((h, i) => {
          obj[h] = row[i] != null ? String(row[i]) : "";
        });
        return obj;
      });
    });
  }

  async writeSheet(
    spreadsheetId: string,
    sheet: SheetName,
    headers: readonly string[],
    rows: Record<string, string>[],
  ): Promise<void> {
    await withRetry(async () => {
      await this.sheets.spreadsheets.values.clear({
        spreadsheetId,
        range: sheet,
      });

      const values = [
        [...headers],
        ...rows.map((r) => headers.map((h) => r[h] ?? "")),
      ];

      await this.sheets.spreadsheets.values.update({
        spreadsheetId,
        range: `${sheet}!A1`,
        valueInputOption: "USER_ENTERED",
        requestBody: { values },
      });
    });
  }

  async appendRows(
    spreadsheetId: string,
    sheet: SheetName,
    headers: readonly string[],
    rows: Record<string, string>[],
  ): Promise<void> {
    if (rows.length === 0) return;
    await withRetry(async () => {
      const values = rows.map((r) => headers.map((h) => r[h] ?? ""));
      await this.sheets.spreadsheets.values.append({
        spreadsheetId,
        range: `${sheet}!A:A`,
        valueInputOption: "USER_ENTERED",
        insertDataOption: "INSERT_ROWS",
        requestBody: { values },
      });
    });
  }
}
