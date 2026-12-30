import { COPY_RULES, show } from "./graph.ts";
import { cropImage, FULL_PAGE } from "./image.ts";
import type { Models } from "./model.ts";
import { parseTables } from "./parse.ts";
import { explain } from "./run.ts";
import type { StreamEvent } from "./types.ts";

const PROMPT = `Copy every table on this page exactly. Tables can be anywhere on the page.
Do not copy drawings, plain notes or a title block that is not a grid of repeated rows.
Reply with one JSON object and nothing else:
{"tables":[{"columns":[{"name":"","role":""}],"rows":[["",""]]}]}
${COPY_RULES}`;

/** The simple way to compare the agent with: one AI call on the whole page, with no checks. */
export async function* readOnce(image: Buffer, models: Models): AsyncGenerator<StreamEvent> {
  try {
    const reply = await models.read(show(PROMPT, await cropImage(image, FULL_PAGE)));
    const model = (reply.response_metadata as { model_name?: string } | undefined)?.model_name;
    let read;
    try {
      read = parseTables(reply.text);
    } catch {
      yield { type: "error", message: "The AI's reply could not be read as tables." };
      return;
    }
    let rowId = 0;
    const tables = read.map(({ columns, rows }, i) => ({
      id: i + 1, title: "", box: FULL_PAGE, columns, rows: rows.map((cells) => ({ id: ++rowId, cells })),
    }));
    yield { type: "step", step: { title: "Read the page", detail: model ? `Read by ${model}` : undefined } };
    yield { type: "result", result: { tables, issues: [], decisions: [], requests: 1 } };
  } catch (error) {
    yield { type: "error", message: explain(error) };
  }
}
