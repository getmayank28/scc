import type { MisReader } from "../types";
import { kiwiReader } from "./kiwi";

/**
 * Every bank report we can read. To add a bank: write `readers/<bank>.ts`
 * implementing `MisReader` and list it here; nothing else changes.
 */
export const READERS: MisReader[] = [kiwiReader];

/** The reader whose `detect` accepts these headers. Never guesses between two. */
export function pickReader(headers: string[]): MisReader | null {
  const hits = READERS.filter((r) => r.detect(headers));
  return hits.length === 1 ? hits[0] : null;
}

export const READER_LABELS = READERS.map((r) => r.label).join(", ");
