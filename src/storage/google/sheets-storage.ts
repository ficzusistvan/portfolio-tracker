import type {
  Component,
  PriceHistoryRow,
  PriceQuote,
  RebalanceHistoryRecord,
  Settings,
  Transaction,
} from "@/src/domain/types";
import {
  DEFAULT_SETTINGS,
  EXAMPLE_COMPONENTS,
  HEADERS,
  SETTINGS_KEYS,
  SHEET_NAMES,
  SPREADSHEET_NAME,
  sheetsMissingTrailingColumns,
  sheetsWithObsoleteColumns,
  type SettingsKey,
  type SheetName,
  validateHeaders,
} from "../schema";
import {
  componentToRow,
  priceHistoryToRow,
  priceToRow,
  rebalanceHistoryToRow,
  rowToComponent,
  rowToPrice,
  rowToPriceHistory,
  rowToRebalanceHistory,
  rowToTransaction,
  settingsFromKeyValues,
  settingsToKeyValues,
  transactionToRow,
} from "../mappers";
import type { Storage } from "../types";
import type { SheetsBackend } from "./backend";
import { sheetRowsInOrder, sortSheetRows } from "../sheet-order";
import { WriteQueue } from "./write-queue";

export interface GoogleSheetsStorageOptions {
  backend: SheetsBackend;
  spreadsheetName?: string;
  /** Pin an existing spreadsheet id (skips name search). */
  spreadsheetId?: string;
  writeQueue?: WriteQueue;
}

export class GoogleSheetsStorage implements Storage {
  private readonly backend: SheetsBackend;
  private readonly spreadsheetName: string;
  private readonly pinnedId?: string;
  private readonly queue: WriteQueue;
  private spreadsheetId: string | null = null;
  private ready = false;
  private orderNormalized = false;

  constructor(options: GoogleSheetsStorageOptions) {
    this.backend = options.backend;
    this.spreadsheetName = options.spreadsheetName ?? SPREADSHEET_NAME;
    this.pinnedId = options.spreadsheetId;
    this.queue = options.writeQueue ?? new WriteQueue();
  }

  getSpreadsheetId(): string | null {
    return this.spreadsheetId;
  }

  pendingWriteCount(): number {
    return this.queue.size();
  }

  listPendingWrites() {
    return this.queue.list();
  }

  async flushPendingWrites() {
    return this.queue.flush();
  }

  async ensureReady(): Promise<void> {
    if (this.ready && this.spreadsheetId) {
      await this.validateSchema(this.spreadsheetId);
      await this.normalizeRowOrder(this.spreadsheetId);
      return;
    }

    let id = this.pinnedId ?? null;
    if (!id) {
      id = await this.backend.findSpreadsheetByName(this.spreadsheetName);
    }

    if (!id) {
      id = await this.backend.createSpreadsheet(this.spreadsheetName, [
        ...SHEET_NAMES,
      ]);
      await this.seedNewSpreadsheet(id);
    } else {
      await this.validateSchema(id);
    }

    this.spreadsheetId = id;
    this.ready = true;
    await this.normalizeRowOrder(id);
  }

  async listComponents(): Promise<Component[]> {
    const rows = await this.read("Components");
    return rows
      .map(rowToComponent)
      .filter((c) => c.name.length > 0);
  }

  async saveComponents(components: Component[]): Promise<void> {
    const rows = components.map(componentToRow);
    await this.replace("Components", rows, "save components");
  }

  async listTransactions(): Promise<Transaction[]> {
    const rows = await this.read("Transactions");
    return rows
      .map(rowToTransaction)
      .filter((t) => t.component.length > 0);
  }

  async appendTransaction(tx: Transaction): Promise<void> {
    await this.append("Transactions", [transactionToRow(tx)], "append transaction");
  }

  async listPrices(): Promise<PriceQuote[]> {
    const rows = await this.read("Prices");
    return rows.map(rowToPrice).filter((p) => p.component.length > 0);
  }

  async upsertPrices(prices: PriceQuote[]): Promise<void> {
    const existing = await this.listPrices();
    const map = new Map(existing.map((p) => [p.component, p]));
    for (const p of prices) {
      map.set(p.component, p);
    }
    const rows = [...map.values()].map(priceToRow);
    await this.replace("Prices", rows, "upsert prices");
  }

  async listPriceHistory(): Promise<PriceHistoryRow[]> {
    const rows = await this.read("PriceHistory");
    return rows
      .map(rowToPriceHistory)
      .filter((r) => r.date.length > 0);
  }

  async appendPriceHistory(rows: PriceHistoryRow[]): Promise<void> {
    if (rows.length === 0) return;
    await this.append(
      "PriceHistory",
      rows.map(priceHistoryToRow),
      "append price history",
    );
  }

  async getSettings(): Promise<Settings> {
    const rows = await this.read("Settings");
    const entries: Partial<Record<SettingsKey, string>> = {};
    for (const row of rows) {
      const key = (row.key ?? "").trim() as SettingsKey;
      if ((SETTINGS_KEYS as readonly string[]).includes(key)) {
        entries[key] = row.value ?? "";
      }
    }
    return settingsFromKeyValues(entries);
  }

  async saveSettings(settings: Settings): Promise<void> {
    const kv = settingsToKeyValues(settings);
    const rows = SETTINGS_KEYS.map((key) => ({
      key,
      value: kv[key],
    }));
    await this.replace("Settings", rows, "save settings");
  }

  async listRebalanceHistory(): Promise<RebalanceHistoryRecord[]> {
    const rows = await this.read("RebalanceHistory");
    return rows
      .map(rowToRebalanceHistory)
      .filter((r) => r.date.length > 0);
  }

  async appendRebalanceHistory(record: RebalanceHistoryRecord): Promise<void> {
    await this.append(
      "RebalanceHistory",
      [rebalanceHistoryToRow(record)],
      "append rebalance history",
    );
  }

  private async seedNewSpreadsheet(id: string): Promise<void> {
    for (const sheet of SHEET_NAMES) {
      await this.backend.writeSheet(id, sheet, HEADERS[sheet], []);
    }

    await this.backend.writeSheet(
      id,
      "Components",
      HEADERS.Components,
      sortSheetRows(
        "Components",
        EXAMPLE_COMPONENTS.map((r) => ({ ...r })),
      ),
    );

    const settingsRows = SETTINGS_KEYS.map((key) => ({
      key,
      value: DEFAULT_SETTINGS[key],
    }));
    await this.backend.writeSheet(
      id,
      "Settings",
      HEADERS.Settings,
      settingsRows,
    );
  }

  private async validateSchema(id: string): Promise<void> {
    let headers = await this.backend.getHeaders(id, [...SHEET_NAMES]);
    const upgrades = [
      ...new Set([
        ...sheetsMissingTrailingColumns(headers),
        ...sheetsWithObsoleteColumns(headers),
      ]),
    ];
    for (const sheet of upgrades) {
      const rows = await this.backend.readRows(id, sheet);
      await this.backend.writeSheet(
        id,
        sheet,
        HEADERS[sheet],
        rows.map(canonicalizeRow),
      );
    }
    if (upgrades.length > 0) {
      headers = await this.backend.getHeaders(id, [...SHEET_NAMES]);
    }
    validateHeaders(headers);
  }

  private requireId(): string {
    if (!this.spreadsheetId) {
      throw new Error("Storage not ready — call ensureReady() first.");
    }
    return this.spreadsheetId;
  }

  private async read(sheet: SheetName): Promise<Record<string, string>[]> {
    await this.ensureReady();
    return this.backend.readRows(this.requireId(), sheet);
  }

  /**
   * Rewrite tabs whose row order differs from the app tables.
   * Cell values are moved, not regenerated. Runs once per process.
   */
  private async normalizeRowOrder(id: string): Promise<void> {
    if (this.orderNormalized) return;
    for (const sheet of SHEET_NAMES) {
      if (sheet === "Settings") continue;
      const rows = await this.backend.readRows(id, sheet);
      if (sheetRowsInOrder(sheet, rows)) continue;
      await this.backend.writeSheet(id, sheet, HEADERS[sheet], sortSheetRows(sheet, rows));
    }
    this.orderNormalized = true;
  }

  private async replace(
    sheet: SheetName,
    rows: Record<string, string>[],
    description: string,
  ): Promise<void> {
    await this.ensureReady();
    const id = this.requireId();
    const sorted = sortSheetRows(sheet, rows);
    await this.queue.run(description, async () => {
      await this.backend.writeSheet(id, sheet, HEADERS[sheet], sorted);
    });
  }

  private async append(
    sheet: SheetName,
    rows: Record<string, string>[],
    description: string,
  ): Promise<void> {
    await this.ensureReady();
    const id = this.requireId();
    const existing = await this.backend.readRows(id, sheet);
    const sorted = sortSheetRows(sheet, [...existing, ...rows]);
    await this.queue.run(description, async () => {
      await this.backend.writeSheet(id, sheet, HEADERS[sheet], sorted);
    });
  }
}

/** Header cells are matched case-insensitively, so rewrite keys in that form. */
function canonicalizeRow(row: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(row)) {
    const header = key.trim().toLowerCase();
    if (header) out[header] = value;
  }
  return out;
}
