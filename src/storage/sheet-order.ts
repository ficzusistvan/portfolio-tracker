import { compareComponentsByGroup } from "@/src/domain/groups";
import {
  compareDateThenName,
  compareNameThenDate,
  compareNames,
} from "@/src/domain/sort";
import type { SheetName } from "./schema";

type Row = Record<string, string>;
type Compare = (a: Row, b: Row) => number;

/**
 * Sheet row order, matching the on-screen tables:
 * - Components: group A–Z, ungrouped last, then name (components page)
 * - Transactions: component name, then date (transactions page)
 * - Prices: component name (dashboard allocation)
 * - PriceHistory: date, then component name (value chart, then allocation)
 * - RebalanceHistory: date (chronological log)
 * Settings keep their fixed key order.
 */
const ROW_ORDER: Partial<Record<SheetName, Compare>> = {
  Components: (a, b) =>
    compareComponentsByGroup(
      { name: a.name ?? "", group: a.group ?? "" },
      { name: b.name ?? "", group: b.group ?? "" },
    ),
  Transactions: (a, b) =>
    compareNameThenDate(
      { name: a.component ?? "", date: a.date ?? "" },
      { name: b.component ?? "", date: b.date ?? "" },
    ),
  Prices: (a, b) => compareNames(a.component ?? "", b.component ?? ""),
  PriceHistory: (a, b) =>
    compareDateThenName(
      { date: a.date ?? "", name: a.component ?? "" },
      { date: b.date ?? "", name: b.component ?? "" },
    ),
  RebalanceHistory: (a, b) => (a.date ?? "").localeCompare(b.date ?? ""),
};

export function sortSheetRows(sheet: SheetName, rows: readonly Row[]): Row[] {
  const compare = ROW_ORDER[sheet];
  if (!compare) return [...rows];
  return [...rows].sort(compare);
}

export function sheetRowsInOrder(sheet: SheetName, rows: readonly Row[]): boolean {
  const compare = ROW_ORDER[sheet];
  if (!compare) return true;
  for (let i = 1; i < rows.length; i++) {
    if (compare(rows[i - 1]!, rows[i]!) > 0) return false;
  }
  return true;
}
