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

/** The longest request for information, in characters. */
export const MAX_NEED = 200;

/** One value the person asked for, copied from the page. */
export type Fact = { name: string; value: string; box: Box | null };

/** What was found for the person's own request. Columns are named, because a second reading can move them. */
export type Needed = {
  facts: Fact[];
  tables: { id: number; columns: string[] }[];
  missing: string;
};

export type Step = { title: string; detail?: string; crop?: string };

export type Result = {
  tables: Table[];
  issues: Issue[];
  decisions: Decision[];
  requests: number;
  /** Null when nothing was asked for, or when the request could not be answered. */
  needed?: Needed | null;
};

export type StreamEvent =
  | { type: "step"; step: Step }
  | { type: "result"; result: Result }
  /** `refund`: the AI service failed, so this should not count as one of the visitor's scans. */
  | { type: "error"; message: string; refund?: boolean };
