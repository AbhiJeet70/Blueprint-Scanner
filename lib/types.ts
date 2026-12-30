/** What a column holds. Parts lists get extra checks; every other column is "other". */
export const ROLES = ["item", "part_number", "description", "quantity", "other"] as const;
export type Role = (typeof ROLES)[number];

/** A region in thousandths of the page, starting at the top left. */
export type Box = { left: number; top: number; right: number; bottom: number };

export type Column = { name: string; role: Role };
/** Row ids are unique across the whole page. */
export type Row = { id: number; cells: string[] };
export type Table = { id: number; title: string; box: Box | null; columns: Column[]; rows: Row[] };

/** `column` is a position in the row, or null when the whole row is in doubt. */
export type Issue = { rowId: number; column: number | null; message: string };

/** What the agent decided about a row after looking closer. */
export type Decision =
  | { kind: "changed"; rowId: number; column: number; from: string; to: string; reason: string }
  | { kind: "confirmed"; rowId: number; reason: string }
  | { kind: "ask"; rowId: number; reason: string };

export type Step = { title: string; detail?: string; crop?: string };

export type Result = {
  tables: Table[];
  issues: Issue[];
  decisions: Decision[];
  requests: number;
};

export type StreamEvent =
  | { type: "step"; step: Step }
  | { type: "result"; result: Result }
  | { type: "error"; message: string };
