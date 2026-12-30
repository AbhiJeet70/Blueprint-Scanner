import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FeatureExtractionPipeline } from "@huggingface/transformers";

/** A small open model from Hugging Face (MIT licence). It runs inside this app. */
const MODEL = "Xenova/bge-small-en-v1.5";
const REVISION = "ea104dacec62c0de699686887e3f920caeb4f3e3";
export const DIMENSIONS = 384;

let loading: Promise<FeatureExtractionPipeline> | undefined;

function load(): Promise<FeatureExtractionPipeline> {
  loading ??= import("@huggingface/transformers")
    .then(({ env, pipeline }) => {
      // On Vercel, only the temporary folder can be written to.
      if (process.env.VERCEL) env.cacheDir = join(tmpdir(), "models");
      return pipeline("feature-extraction", MODEL, { revision: REVISION, dtype: "q8" });
    })
    .catch((error: unknown) => {
      loading = undefined; // Let the next question try again.
      throw error;
    });
  return loading;
}

/** Turn texts into vectors of length one, so that a dot product measures how close two meanings are. */
export async function embed(texts: string[]): Promise<number[][]> {
  const model = await load();
  const output = await model(texts, { pooling: "cls", normalize: true });
  return output.tolist() as number[][];
}

/** This model expects questions, but not passages, to start with an instruction. */
export async function embedQuestion(question: string): Promise<number[]> {
  const [vector] = await embed([`Represent this sentence for searching relevant passages: ${question}`]);
  return vector!;
}
