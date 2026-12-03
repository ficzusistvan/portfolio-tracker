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
