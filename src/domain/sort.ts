/** Case-insensitive name order, with numeric chunks compared as numbers. */
export function compareNames(a: string, b: string): number {
  return a.localeCompare(b, undefined, { sensitivity: "base", numeric: true });
}

export function sortByName<T>(
  items: readonly T[],
  nameOf: (item: T) => string,
): T[] {
  return [...items].sort((a, b) => compareNames(nameOf(a), nameOf(b)));
}

/** Transactions list: component name, then date. */
export function compareNameThenDate(
  a: { name: string; date: string },
  b: { name: string; date: string },
): number {
  return compareNames(a.name, b.name) || a.date.localeCompare(b.date);
}

/** Value history: date, then component name. */
export function compareDateThenName(
  a: { date: string; name: string },
  b: { date: string; name: string },
): number {
  return a.date.localeCompare(b.date) || compareNames(a.name, b.name);
}
