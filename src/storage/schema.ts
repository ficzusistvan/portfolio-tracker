/** Spreadsheet file name searched for / created in Google Drive. */
export const SPREADSHEET_NAME = "portfolio-tracker";

export const SHEET_NAMES = [
  "Components",
  "Transactions",
  "Prices",
  "PriceHistory",
  "Settings",
  "RebalanceHistory",
] as const;

export type SheetName = (typeof SHEET_NAMES)[number];

export const HEADERS = {
  Components: [
    "name",
    "type",
    "ticker",
    "currency",
    "broker",
    "target_percent",
    "fractional",
    "group",
  ],
  Transactions: [
    "date",
    "component",
    "units",
    "price",
    "currency",
    "note",
  ],
  Prices: [
    "component",
    "last_price",
    "currency",
    "price_eur",
    "source",
    "updated_at",
    "status",
  ],
  PriceHistory: ["date", "component", "value_eur", "total_eur"],
  Settings: ["key", "value"],
  RebalanceHistory: [
    "date",
    "deposit_eur",
    "plan_json",
    "leftover_eur",
    "note",
  ],
} as const satisfies Record<SheetName, readonly string[]>;

export type HeaderMap = typeof HEADERS;

export const SETTINGS_KEYS = [
  "base_currency",
  "default_deposit",
  "schedule_day",
  "schedule_time",
  "min_order_eur",
  "bitcoin_rule_enabled",
  "bitcoin_boost_threshold_1",
  "bitcoin_boost_mult_1",
  "bitcoin_boost_threshold_2",
  "bitcoin_boost_mult_2",
  "bitcoin_boost_cap",
  "bitcoin_average_200d",
  "notify_channel",
  "notify_email",
  "notify_telegram_chat_id",
] as const;

export type SettingsKey = (typeof SETTINGS_KEYS)[number];

export const DEFAULT_SETTINGS: Record<SettingsKey, string> = {
  base_currency: "EUR",
  default_deposit: "500",
  schedule_day: "1",
  schedule_time: "09:00",
  min_order_eur: "10",
  bitcoin_rule_enabled: "FALSE",
  bitcoin_boost_threshold_1: "0.15",
  bitcoin_boost_mult_1: "1.5",
  bitcoin_boost_threshold_2: "0.30",
  bitcoin_boost_mult_2: "2.0",
  bitcoin_boost_cap: "2.0",
  bitcoin_average_200d: "",
  notify_channel: "none",
  notify_email: "",
  notify_telegram_chat_id: "",
};

/** Clearly labeled example seed — only written when the spreadsheet is first created. */
export const EXAMPLE_COMPONENTS = [
  {
    name: "iShares Core S&P 500",
    type: "etf",
    ticker: "CSPX.L",
    currency: "USD",
    broker: "",
    target_percent: "25",
    fractional: "FALSE",
    group: "Equities",
  },
  {
    name: "iShares Core MSCI World",
    type: "etf",
    ticker: "IWDA.AS",
    currency: "EUR",
    broker: "",
    target_percent: "25",
    fractional: "FALSE",
    group: "Equities",
  },
  {
    name: "iShares Core MSCI EM IMI",
    type: "etf",
    ticker: "EIMI.L",
    currency: "USD",
    broker: "",
    target_percent: "25",
    fractional: "FALSE",
    group: "Equities",
  },
  {
    name: "TVBETETF",
    type: "etf",
    ticker: "TVBETETF.RO",
    currency: "RON",
    broker: "",
    target_percent: "10",
    fractional: "FALSE",
    group: "Equities",
  },
  {
    name: "Bitcoin",
    type: "crypto",
    ticker: "bitcoin",
    currency: "USD",
    broker: "",
    target_percent: "15",
    fractional: "TRUE",
    group: "Crypto",
  },
] as const;

export class SchemaValidationError extends Error {
  constructor(
    message: string,
    readonly details: string[],
  ) {
    super(message);
    this.name = "SchemaValidationError";
  }
}

/**
 * Validate that each tab's first row matches the expected headers exactly
 * (order and spelling). Does not guess or remap renamed columns.
 */
export function validateHeaders(
  found: Partial<Record<SheetName, string[]>>,
): void {
  const details: string[] = [];

  for (const sheet of SHEET_NAMES) {
    const expected = HEADERS[sheet];
    const actual = found[sheet];
    if (!actual) {
      details.push(`Missing sheet "${sheet}".`);
      continue;
    }
    if (actual.length < expected.length) {
      details.push(
        `Sheet "${sheet}": expected columns [${expected.join(", ")}] but found [${actual.join(", ")}].`,
      );
      continue;
    }
    for (let i = 0; i < expected.length; i++) {
      if (normalizeHeader(actual[i]) !== expected[i]) {
        details.push(
          `Sheet "${sheet}" column ${i + 1}: expected "${expected[i]}" but found "${actual[i] ?? ""}".`,
        );
      }
    }
  }

  if (details.length > 0) {
    throw new SchemaValidationError(
      "portfolio-tracker sheet schema is invalid. Fix the headers in Google Sheets (do not rename columns) or restore the expected layout.",
      details,
    );
  }
}

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase();
}

/**
 * Columns removed from the schema. A sheet may still contain them when every
 * expected header is present, in order. Those columns can be dropped.
 * Any other extra or renamed header is not an upgrade.
 */
const OBSOLETE_HEADERS: Partial<Record<SheetName, readonly string[]>> = {
  Transactions: ["fees"],
};

/**
 * Sheets created before a column was added have a shorter header row that still
 * matches the start of the expected headers. Those columns can be appended.
 * A renamed column is not an upgrade — the caller must keep rejecting it.
 */
export function sheetsMissingTrailingColumns(
  found: Partial<Record<SheetName, string[]>>,
): SheetName[] {
  const sheets: SheetName[] = [];
  for (const sheet of SHEET_NAMES) {
    const expected = HEADERS[sheet];
    const actual = found[sheet];
    if (!actual || actual.length === 0 || actual.length >= expected.length) {
      continue;
    }
    const prefixMatches = expected
      .slice(0, actual.length)
      .every((header, index) => normalizeHeader(actual[index] ?? "") === header);
    if (prefixMatches) sheets.push(sheet);
  }
  return sheets;
}

export function sheetsWithObsoleteColumns(
  found: Partial<Record<SheetName, string[]>>,
): SheetName[] {
  const sheets: SheetName[] = [];
  for (const sheet of SHEET_NAMES) {
    const expected = HEADERS[sheet];
    const obsolete = new Set(OBSOLETE_HEADERS[sheet] ?? []);
    const actual = found[sheet];
    if (!actual || actual.length === 0 || obsolete.size === 0) continue;

    let expectedIndex = 0;
    let dropped = false;
    let foreign = false;
    for (const header of actual) {
      const name = normalizeHeader(header);
      if (name === expected[expectedIndex]) {
        expectedIndex += 1;
        continue;
      }
      if (obsolete.has(name)) {
        dropped = true;
        continue;
      }
      foreign = true;
      break;
    }
    if (!foreign && dropped && expectedIndex === expected.length) {
      sheets.push(sheet);
    }
  }
  return sheets;
}
