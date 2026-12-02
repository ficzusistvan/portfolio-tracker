import type {
  BuyPlanLine,
  Component,
  PriceHistoryRow,
  PriceQuote,
  RebalanceHistoryRecord,
  Settings,
  Transaction,
} from "@/src/domain/types";

export interface Storage {
  /** Ensure spreadsheet exists and schema is valid. Creates with example data if missing. */
  ensureReady(): Promise<void>;

  listComponents(): Promise<Component[]>;
  saveComponents(components: Component[]): Promise<void>;

  listTransactions(): Promise<Transaction[]>;
  appendTransaction(tx: Transaction): Promise<void>;

  listPrices(): Promise<PriceQuote[]>;
  upsertPrices(prices: PriceQuote[]): Promise<void>;

  listPriceHistory(): Promise<PriceHistoryRow[]>;
  appendPriceHistory(rows: PriceHistoryRow[]): Promise<void>;

  getSettings(): Promise<Settings>;
  saveSettings(settings: Settings): Promise<void>;

  listRebalanceHistory(): Promise<RebalanceHistoryRecord[]>;
  appendRebalanceHistory(record: RebalanceHistoryRecord): Promise<void>;

  /** Queued writes that failed and have not been flushed yet. */
  pendingWriteCount(): number;
}

export interface QueuedWrite {
  id: string;
  description: string;
  createdAt: string;
  retry: () => Promise<void>;
}
