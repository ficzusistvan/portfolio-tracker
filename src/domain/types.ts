export type ComponentType = "etf" | "stock" | "index_fund" | "crypto";

export type PriceStatus = "ok" | "manual" | "stale" | "error";

export type NotifyChannel = "none" | "browser";

export interface Component {
  name: string;
  type: ComponentType;
  ticker: string;
  currency: string;
  broker: string;
  /** Sleeve label such as "Equities". Empty means ungrouped. */
  group: string;
  targetPercent: number;
  fractional: boolean;
}

export interface Transaction {
  date: string;
  component: string;
  units: number;
  /** Price paid per unit. 0 means it was left blank. */
  price: number;
  currency: string;
  note: string;
}

export interface PriceQuote {
  component: string;
  lastPrice: number;
  currency: string;
  priceEur: number;
  source: string;
  updatedAt: string;
  status: PriceStatus;
}

export interface PriceHistoryRow {
  date: string;
  component: string;
  valueEur: number;
  totalEur: number;
}

export interface BitcoinRuleSettings {
  enabled: boolean;
  /** Fraction below 200DMA for first boost, e.g. 0.15 = 15% below */
  threshold1: number;
  multiplier1: number;
  threshold2: number;
  multiplier2: number;
  /** Cap on the multiplier */
  cap: number;
}

export interface Settings {
  baseCurrency: string;
  defaultDeposit: number;
  scheduleDay: number;
  scheduleTime: string;
  minOrderEur: number;
  bitcoinRule: BitcoinRuleSettings;
  /** Latest fetched Bitcoin 200-day moving average in baseCurrency, if known. */
  bitcoinAverage200d?: number | null;
  notifyChannel: NotifyChannel;
}

export interface HoldingLot {
  component: string;
  broker: string;
  units: number;
  valueEur: number;
}

export interface Holding {
  component: string;
  units: number;
  priceEur: number;
  valueEur: number;
  targetPercent: number;
  fractional: boolean;
  type: ComponentType;
  group: string;
  ticker: string;
  broker: string;
  /** Other component names that share this ticker. */
  alsoHeldAt: string[];
  lots: HoldingLot[];
}

export interface AllocationRow {
  component: string;
  group: string;
  ticker: string;
  alsoHeldAt: string[];
  lots: HoldingLot[];
  units: number;
  priceEur: number;
  valueEur: number;
  currentPercent: number;
  targetPercent: number;
  /** currentPercent - targetPercent (pp) */
  diffPp: number;
  /** EUR needed at current total to hit target (can be negative if over) */
  eurToTarget: number;
  underTarget: boolean;
  overTarget: boolean;
}

export interface BuyPlanLine {
  component: string;
  /** Symbol shared by every lot this line covers. Empty when the component has no ticker. */
  ticker: string;
  /** Other component names that share this ticker and this target. */
  alsoHeldAt: string[];
  amountEur: number;
  units: number;
  priceEur: number;
  resultingPercent: number;
  targetPercent: number;
  skippedForMinOrder: boolean;
}

export interface BitcoinBoostInfo {
  applied: boolean;
  price: number;
  average200d: number;
  discountFraction: number;
  multiplier: number;
  bitcoinAmountBefore: number;
  bitcoinAmountAfter: number;
}

export interface RebalancePlan {
  depositEur: number;
  currentTotalEur: number;
  newTotalEur: number;
  lines: BuyPlanLine[];
  leftoverEur: number;
  bitcoinBoost: BitcoinBoostInfo | null;
  baseCurrency?: string;
  warnings?: string[];
}

export interface RebalanceHistoryRecord {
  date: string;
  depositEur: number;
  planJson: BuyPlanLine[];
  leftoverEur: number;
  note: string;
}

export interface BitcoinBoostInput {
  bitcoinComponentName: string;
  price: number;
  average200d: number;
  settings: BitcoinRuleSettings;
}
