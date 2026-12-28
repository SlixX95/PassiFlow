export type SortKey = "az" | "za" | "newest" | "oldest";

export const SORT_LABEL_KEYS: Record<SortKey, string> = {
  az: "dictionary.shared.sort.az",
  za: "dictionary.shared.sort.za",
  newest: "dictionary.shared.sort.newest",
  oldest: "dictionary.shared.sort.oldest",
};

export interface DictionaryRow {
  key: string;
  word: string;
}

const wordCollator = new Intl.Collator(undefined, { sensitivity: "base" });

/** One row per word; the dictionary keeps the order words were added, which newest and oldest use. */
export function dictionaryRows(words: string[], sort: SortKey): DictionaryRow[] {
  // Keyed by the exact spelling: case variants are separate words.
  const rows = words.map((word) => ({ key: `personal:${word}`, word }));
  switch (sort) {
    case "az":
      return rows.sort((left, right) => wordCollator.compare(left.word, right.word));
    case "za":
      return rows.sort((left, right) => wordCollator.compare(right.word, left.word));
    case "newest":
      return rows.reverse();
    case "oldest":
      return rows;
  }
}

// A case-insensitive substring match; run over sorted rows, it keeps their order.
export function filterRows(rows: DictionaryRow[], search: string): DictionaryRow[] {
  const needle = search.trim().toLowerCase();
  return needle ? rows.filter((row) => row.word.toLowerCase().includes(needle)) : rows;
}
