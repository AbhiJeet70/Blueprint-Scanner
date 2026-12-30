import type { Row, Table } from "@/lib/types";
import { toCsv } from "@/lib/csv";

export function TableEditor(props: {
  table: Table;
  doubt: (row: Row) => string | null;
  onEdit: (rowId: number, column: number, value: string) => void;
  onApprove: (rowId: number) => void;
}) {
  const { table, doubt, onEdit, onApprove } = props;
  const names = table.columns.map((column, i) => column.name || `Column ${i + 1}`);

  function download() {
    // The byte order mark tells Excel that the file is UTF-8.
    const url = URL.createObjectURL(new Blob(["\ufeff", toCsv(table)], { type: "text/csv;charset=utf-8" }));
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
            <tr>{names.map((name, i) => <th key={i} scope="col">{name}</th>)}</tr>
          </thead>
          <tbody>
            {table.rows.map((row, r) => {
              const reason = doubt(row);
              return [
                <tr key={row.id} id={`row-${row.id}`} className={reason ? "flag" : undefined}>
                  {table.columns.map((column, i) => (
                    <td key={i} className={column.role}>
                      <input
                        value={row.cells[i] ?? ""}
                        size={Math.min(44, Math.max(4, (row.cells[i] ?? "").length + 1))}
                        aria-label={`${names[i]}, row ${r + 1}`}
                        onChange={(event) => onEdit(row.id, i, event.target.value)}
                      />
                    </td>
                  ))}
                </tr>,
                reason && (
                  <tr key={`${row.id}-why`} className="why">
                    <td colSpan={table.columns.length}>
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
        <button type="button" onClick={download}>Download CSV</button>
      </div>
    </>
  );
}
