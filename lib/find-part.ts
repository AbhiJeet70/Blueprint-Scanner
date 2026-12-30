import { MANUALS, type Passage } from "./manuals.ts";
import { squash } from "./search.ts";

const MOST = 12;

export type Place = { manual: string; page: number; figure: string; title: string; description: string; quantity: string };
export type PartPlaces = {
  /** Pages that list this exact part number. */
  total: number;
  /** How many of those pages are in each manual. */
  trucks: { manual: string; name: string; pages: number }[];
  /** The first few pages, taking turns between the manuals. */
  places: Place[];
};

/** Find the pages that list a part number. Only an exact match counts, whatever the spaces and dashes. */
export function findPart(number: string, passages: Passage[]): PartPlaces {
  const wanted = squash(number);
  const byManual = new Map<string, Place[]>();
  let total = 0;
  if (wanted)
    for (const { manual, page, figure, title, parts } of passages) {
      const part = parts.find((candidate) => squash(candidate[1]) === wanted);
      if (!part) continue;
      total++;
      const place = { manual, page, figure, title, description: part[2], quantity: part[3] };
      byManual.set(manual, [...(byManual.get(manual) ?? []), place]);
    }

  const lists = MANUALS.map(({ id }) => byManual.get(id) ?? []);
  const places: Place[] = [];
  for (let turn = 0; places.length < Math.min(MOST, total); turn++)
    for (const list of lists) if (list[turn] && places.length < MOST) places.push(list[turn]!);

  return {
    total,
    trucks: MANUALS.filter(({ id }) => byManual.has(id)).map(({ id, name }) => ({ manual: id, name, pages: byManual.get(id)!.length })),
    places,
  };
}
