"use client";

import Link from "next/link";
import { useState } from "react";
import { checkTables } from "@/lib/checks";
import type { Saved } from "@/lib/lists";
import { doubtOf, type Row, withCell } from "@/lib/types";
import { PartPanel } from "../../scan/part-panel";
import { TableEditor } from "../../scan/table-editor";
import { Tabs } from "../../sheet";
import { useKeep } from "../keep";

/** A saved parts list. The page image was never saved, so there is only the table. */
export function SavedList({ list }: { list: Saved }) {
  const [tables, setTables] = useState(list.data.tables);
  const [approved, setApproved] = useState(() => new Set(list.data.approved));
  const [active, setActive] = useState<number | null>(list.data.tables[0]?.id ?? null);
  const [part, setPart] = useState<string | null>(null);
  const { decisions } = list.data;
  const note = useKeep(true, list.name, { tables, decisions }, approved, list.id);

  const issues = checkTables(tables);
  const doubt = (row: Row) => doubtOf(row, { decisions, issues }, approved);
  const counts = new Map(tables.map((table) => [table.id, table.rows.filter((row) => doubt(row)).length]));
  const shown = tables.find((table) => table.id === active);
  return (
    <>
      <div className="lists-head">
        <h1>{list.name}</h1>
        <Link className="button" href="/lists">All lists</Link>
      </div>
      <p className="kept" aria-live="polite">{note || "The page image isn’t saved, so check any change against your own copy."}</p>
      {part && <PartPanel key={part} number={part} onClose={() => setPart(null)} />}
      {shown && (
        <div className="paper">
          <Tabs tables={tables} active={active} counts={counts} onPick={setActive} />
          <TableEditor
            key={shown.id}
            table={shown}
            doubt={doubt}
            onEdit={(row, column, value) => setTables(withCell(tables, row, column, value))}
            onApprove={(row) => setApproved(new Set(approved).add(row))}
            onFind={setPart}
            item=""
            onItem={() => {}}
          />
        </div>
      )}
    </>
  );
}
