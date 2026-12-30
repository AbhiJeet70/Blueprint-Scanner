import type { Passage } from "./manuals.ts";
import type { VectorStore } from "./store.ts";

export const squash = (text: string) => text.toUpperCase().replace(/[^A-Z0-9]/g, "");
const DEPTH = 100;

/** Things in a text that look like part numbers: at least five letters and digits, with two digits or more. */
export function partNumbers(text: string): string[] {
  const words = text.toUpperCase().match(/[A-Z0-9](?:[A-Z0-9./-]*[A-Z0-9])?/g) ?? [];
  return [...new Set(words.filter((word) => squash(word).length >= 5 && (word.match(/\d/g)?.length ?? 0) >= 2))];
}

const words = (text: string) =>
  (text.toLowerCase().match(/[a-z0-9]+/g) ?? []).map((word) => (word.length > 3 ? word.replace(/s$/, "") : word));

/** Ordinary word search (BM25): rare words count for more, and long pages do not win by length. */
function wordIndex(passages: Passage[]) {
  const pages = passages.map((passage) => {
    const all = words(`${passage.title} ${passage.title} ${passage.parts.map((part) => part[2]).join(" ")}`);
    const counts = new Map<string, number>();
    for (const word of all) counts.set(word, (counts.get(word) ?? 0) + 1);
    return { passage, counts, length: all.length };
  });
  const average = pages.reduce((sum, page) => sum + page.length, 0) / (pages.length || 1);
  const spread = new Map<string, number>();
  for (const { counts } of pages) for (const word of counts.keys()) spread.set(word, (spread.get(word) ?? 0) + 1);

  return (question: string, manual: string | null): string[] => {
    const asked = [...new Set(words(question))].filter((word) => spread.has(word));
    return pages
      .filter(({ passage }) => !manual || passage.manual === manual)
      .map(({ passage, counts, length }) => {
        let score = 0;
        for (const word of asked) {
          const count = counts.get(word);
          if (!count) continue;
          const rarity = Math.log(1 + (pages.length - spread.get(word)! + 0.5) / (spread.get(word)! + 0.5));
          score += (rarity * count * 2.2) / (count + 1.2 * (0.25 + (0.75 * length) / average));
        }
        return { id: passage.id, score };
      })
      .filter(({ score }) => score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, DEPTH)
      .map(({ id }) => id);
  };
}

/** Join ranked lists. A page that is near the top of several lists comes first. */
export function merge(lists: string[][]): string[] {
  const scores = new Map<string, number>();
  for (const list of lists) list.forEach((id, i) => scores.set(id, (scores.get(id) ?? 0) + 1 / (60 + i)));
  return [...scores].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

/** `total` counts every page that lists the part, when the question names one. */
export type Found = { passages: Passage[]; exact: string[]; total: number };

export function createSearch(
  passages: Passage[],
  store: VectorStore,
  embedQuestion: (question: string) => Promise<number[]>,
) {
  const byId = new Map(passages.map((passage) => [passage.id, passage]));
  const byWords = wordIndex(passages);
  const byNumber = new Map<string, string[]>();
  for (const { id, parts } of passages)
    for (const number of new Set(parts.map((part) => squash(part[1])))) {
      const ids = byNumber.get(number);
      if (ids) ids.push(id);
      else byNumber.set(number, [id]);
    }

  return async function search(question: string, manual: string | null, count = 5): Promise<Found> {
    // A part number has to match exactly: a number that is only similar is a different part.
    const exact = partNumbers(question).filter((number) => byNumber.has(squash(number)));
    const known = exact
      .flatMap((number) => byNumber.get(squash(number))!)
      .filter((id) => !manual || byId.get(id)!.manual === manual);
    let ids = [...new Set(known)];
    if (!ids.length) {
      const vector = await embedQuestion(question);
      ids = merge(
        await Promise.all([
          store.nearest("parts", vector, manual, DEPTH),
          store.nearest("title", vector, manual, DEPTH),
          byWords(question, manual),
        ]),
      );
    }
    const passages = ids.slice(0, count).flatMap((id) => byId.get(id) ?? []);
    return known.length ? { passages, exact, total: ids.length } : { passages, exact: [], total: passages.length };
  };
}
export type Search = ReturnType<typeof createSearch>;
