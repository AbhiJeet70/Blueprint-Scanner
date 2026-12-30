import { isBusy, isOwnLimit } from "./retry.ts";
import { buildGraph, UnreadableReply } from "./graph.ts";
import type { Models } from "./model.ts";
import type { Result, Step, StreamEvent } from "./types.ts";

export function explain(error: unknown): string {
  if (error instanceof UnreadableReply) return error.message;
  const status = (error as { status?: number } | null)?.status;
  if (isOwnLimit(error))
    return "The free AI limit has been reached. Please try again later, or open the saved example.";
  if (isBusy(error))
    return "The free AI models are busy right now. Please try again in a few minutes, or open the saved example.";
  if (status === 401 || status === 403) return "The AI service did not accept this app's key.";
  return "The AI service did not answer. Please try again.";
}

/** Run the agent and report each step. Rows already read survive a later failure. */
export async function* run(image: Buffer, models: Models): AsyncGenerator<StreamEvent> {
  const result: Result = { tables: [], issues: [], decisions: [], requests: 0 };
  try {
    const stream = await buildGraph(models).stream({ image }, { streamMode: "updates", recursionLimit: 25 });
    for await (const update of stream) {
      for (const part of Object.values(update) as (Partial<Result> & { steps?: Step[] })[]) {
        if (part.tables) result.tables = part.tables;
        if (part.issues) result.issues = part.issues;
        result.decisions.push(...(part.decisions ?? []));
        result.requests += part.requests ?? 0;
        for (const step of part.steps ?? []) yield { type: "step", step };
      }
    }
  } catch (error) {
    console.error("[agent]", (error as Error)?.name, (error as { status?: number })?.status ?? "");
    if (!result.tables.length) {
      yield { type: "error", message: explain(error) };
      return;
    }
    yield { type: "step", step: { title: "The AI stopped early", detail: explain(error) } };
  }
  yield { type: "result", result };
}
