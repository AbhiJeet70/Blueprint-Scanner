import { useState } from "react";
import { itemOf, type Callouts } from "@/lib/callouts";
import type { Row, Table } from "@/lib/types";
import { toCsv } from "@/lib/csv";

export function TableEditor(props: {
  table: Table;
  /** Names of the columns the person asked for, if any. */
  wanted?: string[];
  doubt: (row: Row) => string | null;
  onEdit: (rowId: number, column: number, value: string) => void;
  onApprove: (rowId: number) => void;
  /** Look a part number up in the manuals. */
  onFind: (number: string) => void;
  /** Item numbers on the drawing, if they are known, and the one that is circled. */
  callouts?: Callouts;
  item: string;
  onItem: (item: string) => void;
}) {
  const { table, doubt, onEdit, onApprove, onFind, callouts, item, onItem } = props;
  const [all, setAll] = useState(false);
  const names = table.columns.map((column, i) => column.name || `Column ${i + 1}`);
  const every = table.columns.map((_, i) => i);
  const asked = every.filter((i) => props.wanted?.includes(table.columns[i]!.name));
  const canNarrow = asked.length > 0 && asked.length < every.length;
  const shown = canNarrow && !all ? asked : every;

  function download() {
    // The byte order mark tells Excel that the file is UTF-8.
    const url = URL.createObjectURL(new Blob(["\ufeff", toCsv(table, shown)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${table.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "table"}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <>
      <div className="scroll" tabIndex={0} role="region" aria-label={table.title}>
        <table>
          <thead>
            <tr>{shown.map((i) => <th key={i} scope="col">{names[i]}</th>)}</tr>
          </thead>
          <tbody>
            {table.rows.map((row, r) => {
              const reason = doubt(row);
              const own = itemOf(row, table);
              const drawn = Boolean(callouts?.[own]);
              return [
                <tr key={row.id} id={`row-${row.id}`} className={[reason && "flag", drawn && own === item && "picked"].filter(Boolean).join(" ") || undefined}>
                  {shown.map((i) => (
                    <td key={i} className={table.columns[i]!.role}>
                      <input
                        value={row.cells[i] ?? ""}
                        size={Math.min(44, Math.max(4, (row.cells[i] ?? "").length + 1))}
                        aria-label={`${names[i]}, row ${r + 1}`}
                        onChange={(event) => onEdit(row.id, i, event.target.value)}
                      />
                      {table.columns[i]!.role === "item" && drawn && (
                        <button type="button" aria-label={`Show item ${own} in the drawing`} aria-pressed={own === item} onClick={() => onItem(own)}>Show</button>
                      )}
                      {table.columns[i]!.role === "part_number" && row.cells[i]?.trim() && (
                        <button type="button" aria-label={`Find ${row.cells[i]} in the manuals`} onClick={() => onFind(row.cells[i]!.trim())}>Find</button>
                      )}
                    </td>
                  ))}
                </tr>,
                reason && (
                  <tr key={`${row.id}-why`} className="why">
                    <td colSpan={shown.length}>
                      <div>
                        <span>{reason}</span>
                        <button type="button" onClick={() => onApprove(row.id)}>Looks right</button>
                      </div>
                    </td>
                  </tr>
                ),
              ];
            })}
          </tbody>
        </table>
      </div>
      <div className="under">
        <p>{table.rows.length} {table.rows.length === 1 ? "row" : "rows"}. Click any cell to correct it.</p>
        {canNarrow && (
          <button type="button" onClick={() => setAll(!all)}>{all ? "Only what I asked for" : "Show all columns"}</button>
        )}
        <button type="button" onClick={download}>Download CSV</button>
      </div>
    </>
  );
}
