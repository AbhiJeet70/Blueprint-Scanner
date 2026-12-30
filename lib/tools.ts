import { tool } from "@langchain/core/tools";
import { z } from "zod";

const edge = z.number().min(0).max(1000);
const reason = z.string().min(1).max(300);
const row_id = z.number().int();

export const schemas = {
  zoom: z
    .object({ left: edge, top: edge, right: edge, bottom: edge })
    .refine((box) => box.right > box.left && box.bottom > box.top, "The box is empty."),
  fix_cell: z.object({ row_id, column_number: z.number().int().min(1), value: z.string().max(500), reason }),
  confirm_row: z.object({ row_id, reason }),
  ask_person: z.object({ row_id, question: reason }),
};
export type ToolName = keyof typeof schemas;

const descriptions: Record<ToolName, string> = {
  zoom: "See an enlarged part of the page. Edges run from 0 to 1000, starting at the page's top left.",
  fix_cell: "Correct one cell of a flagged row, after zooming in and reading it. Columns count from 1.",
  confirm_row: "Say that a flagged row matches the page after zooming in, including cells left blank on the page.",
  ask_person: "Leave a flagged row for a person because the page is unclear.",
};

/** Tool definitions for the model. The graph runs them, because they need its state. */
export const toolDefinitions = (Object.keys(schemas) as ToolName[]).map((name) =>
  tool(async () => "handled by the graph", {
    name,
    description: descriptions[name],
    schema: schemas[name],
  }),
);
