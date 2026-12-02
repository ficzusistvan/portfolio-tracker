import type {
  Component,
  PriceHistoryRow,
  PriceQuote,
  RebalanceHistoryRecord,
  Settings,
  Transaction,
} from "@/src/domain/types";
import {
  EXAMPLE_COMPONENTS,
  HEADERS,
  SHEET_NAMES,
  type SheetName,
  validateHeaders,
} from "./schema";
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
} from "./mappers";
import type { Storage } from "./types";

/**
 * In-memory Storage for tests and local dry-runs.
 * Seeds example components on first ensureReady().
 */
export class InMemoryStorage implements Storage {
  private ready = false;
  private components: Component[] = [];
  private transactions: Transaction[] = [];
  private prices: PriceQuote[] = [];
  private priceHistory: PriceHistoryRow[] = [];
  private settings: Settings = settingsFromKeyValues({});
  private rebalanceHistory: RebalanceHistoryRecord[] = [];
  private queueSize = 0;

  /** Expose raw header map for schema tests. */
  getHeaderSnapshot(): Record<SheetName, string[]> {
    return Object.fromEntries(
      SHEET_NAMES.map((name) => [name, [...HEADERS[name]]]),
    ) as Record<SheetName, string[]>;
  }

  async ensureReady(): Promise<void> {
    validateHeaders(this.getHeaderSnapshot());
    if (!this.ready) {
      this.components = EXAMPLE_COMPONENTS.map((row) =>
        rowToComponent({ ...row }),
      );
      this.ready = true;
    }
  }

  async listComponents(): Promise<Component[]> {
    return this.components.map((c) => ({ ...c }));
  }

  async saveComponents(components: Component[]): Promise<void> {
    this.components = components.map((c) => ({ ...c }));
    // Round-trip through row shape to catch mapper issues early in tests
    this.components = this.components.map((c) =>
      rowToComponent(componentToRow(c)),
    );
  }

  async listTransactions(): Promise<Transaction[]> {
    return this.transactions.map((t) => ({ ...t }));
  }

  async appendTransaction(tx: Transaction): Promise<void> {
    this.transactions.push(rowToTransaction(transactionToRow(tx)));
  }

  async listPrices(): Promise<PriceQuote[]> {
    return this.prices.map((p) => ({ ...p }));
  }

  async upsertPrices(prices: PriceQuote[]): Promise<void> {
    const map = new Map(this.prices.map((p) => [p.component, p]));
    for (const p of prices) {
      map.set(p.component, rowToPrice(priceToRow(p)));
    }
    this.prices = [...map.values()];
  }

  async listPriceHistory(): Promise<PriceHistoryRow[]> {
    return this.priceHistory.map((r) => ({ ...r }));
  }

  async appendPriceHistory(rows: PriceHistoryRow[]): Promise<void> {
    for (const r of rows) {
      this.priceHistory.push(rowToPriceHistory(priceHistoryToRow(r)));
    }
  }

  async getSettings(): Promise<Settings> {
    return {
      ...this.settings,
      bitcoinRule: { ...this.settings.bitcoinRule },
    };
  }

  async saveSettings(settings: Settings): Promise<void> {
    this.settings = settingsFromKeyValues(settingsToKeyValues(settings));
  }

  async listRebalanceHistory(): Promise<RebalanceHistoryRecord[]> {
    return this.rebalanceHistory.map((r) => ({
      ...r,
      planJson: r.planJson.map((l) => ({ ...l })),
    }));
  }

  async appendRebalanceHistory(record: RebalanceHistoryRecord): Promise<void> {
    this.rebalanceHistory.push(
      rowToRebalanceHistory(rebalanceHistoryToRow(record)),
    );
  }

  pendingWriteCount(): number {
    return this.queueSize;
  }

  /** Test helper: simulate a queued failed write. */
  setPendingWriteCount(n: number): void {
    this.queueSize = n;
  }
}
