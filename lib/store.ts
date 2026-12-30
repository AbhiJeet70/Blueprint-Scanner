import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Index } from "@upstash/vector";
import { DIMENSIONS } from "./embed.ts";
import type { Passage } from "./manuals.ts";

/** Each page has two vectors: one for its title and one for the parts on it. */
export const KINDS = ["title", "parts"] as const;
export type Kind = (typeof KINDS)[number];

export type VectorStore = {
  name: string;
  /** Page ids, closest first. */
  nearest: (kind: Kind, vector: number[], manual: string | null, count: number) => Promise<string[]>;
};

export const hasUpstash = () =>
  Boolean(process.env.UPSTASH_VECTOR_REST_URL && process.env.UPSTASH_VECTOR_REST_TOKEN);

/** The hosted vector database. */
export function upstash(): VectorStore {
  const index = new Index(); // Reads its address and token from the environment.
  return {
    name: "Upstash Vector",
    async nearest(kind, vector, manual, count) {
      // `manual` is one of our own ids, never text from a visitor.
      const found = await index
        .namespace(kind)
        .query({ vector, topK: count, ...(manual && { filter: `manual = '${manual}'` }) });
      return found.map(({ id }) => String(id));
    },
  };
}

const FILE = join(/* turbopackIgnore: true */ process.cwd(), "data", "vectors.bin");
export const hasLocalVectors = () => existsSync(FILE);

/** The same search over a local file, for running the app without an account. */
export function local(passages: Passage[], file = FILE): VectorStore {
  const bytes = readFileSync(/* turbopackIgnore: true */ file);
  const numbers = new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  if (numbers.length !== passages.length * KINDS.length * DIMENSIONS)
    throw new Error("The search file does not match the manuals. Run: npm run index");
  return {
    name: "local file",
    async nearest(kind, vector, manual, count) {
      const start = KINDS.indexOf(kind) * passages.length * DIMENSIONS;
      const scores: [id: string, score: number][] = [];
      passages.forEach((passage, i) => {
        if (manual && passage.manual !== manual) return;
        let score = 0;
        for (let d = 0; d < DIMENSIONS; d++) score += vector[d]! * numbers[start + i * DIMENSIONS + d]!;
        scores.push([passage.id, score]);
      });
      return scores.sort((a, b) => b[1] - a[1]).slice(0, count).map(([id]) => id);
    },
  };
}
