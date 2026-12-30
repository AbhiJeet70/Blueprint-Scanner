/**
 * Turns every manual page into two vectors. Saves them in data/vectors.bin and, if Upstash is
 * set up, sends them there too.
 */
import { writeFileSync } from "node:fs";
import { Index } from "@upstash/vector";
import { DIMENSIONS, embed } from "../lib/embed.ts";
import { loadPassages } from "../lib/library.ts";
import type { Passage } from "../lib/manuals.ts";
import { hasUpstash, KINDS } from "../lib/store.ts";

const passages = loadPassages();
const texts = {
  title: ({ title, figure }: Passage) => title || `Figure ${figure}`,
  parts: ({ title, parts }: Passage) => {
    const names = new Set(parts.map((part) => part[2].replace(/PART OF KIT.*/, "").trim()));
    return `${title}. ${[...names].join("; ")}`.slice(0, 1500);
  },
};

const numbers = new Float32Array(KINDS.length * passages.length * DIMENSIONS);
for (const [k, kind] of KINDS.entries()) {
  const all = passages.map(texts[kind]);
  // Texts of similar length go together, which is much faster.
  const order = all.map((_, i) => i).sort((a, b) => all[a]!.length - all[b]!.length);
  for (let i = 0; i < order.length; i += 16) {
    const group = order.slice(i, i + 16);
    const vectors = await embed(group.map((j) => all[j]!));
    group.forEach((j, n) => numbers.set(vectors[n]!, (k * passages.length + j) * DIMENSIONS));
  }
}
writeFileSync("data/vectors.bin", numbers);
console.log(`Saved ${passages.length * KINDS.length} vectors in data/vectors.bin`);

if (hasUpstash()) {
  const index = new Index();
  for (const [k, kind] of KINDS.entries()) {
    for (let i = 0; i < passages.length; i += 200)
      await index.namespace(kind).upsert(
        passages.slice(i, i + 200).map(({ id, manual }, n) => {
          const start = (k * passages.length + i + n) * DIMENSIONS;
          return { id, vector: [...numbers.subarray(start, start + DIMENSIONS)], metadata: { manual } };
        }),
      );
    console.log(`Sent ${passages.length} ${kind} vectors to Upstash`);
  }
}
