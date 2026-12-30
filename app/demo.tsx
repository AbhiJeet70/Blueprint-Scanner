"use client";

import { useState } from "react";
import practice from "@/lib/practice-tables.json";
import type { Table } from "@/lib/types";
import { Sheet, Tabs } from "./sheet";

const tables = practice as Table[];

export function Demo() {
  const [active, setActive] = useState(3);
  const table = tables.find(({ id }) => id === active)!;
  return (
    <figure className="demo">
      <Sheet
        src="/samples/practice-drawing.png"
        alt="A drawing of a junction box with a revision table, a wire list and a parts list"
        tables={tables}
        active={active}
        onPick={setActive}
      />
      <div className="paper">
        <Tabs tables={tables} active={active} onPick={setActive} />
        <div className="scroll" tabIndex={0} role="region" aria-label={table.title}>
          <table className="plain">
            <thead>
              <tr>{table.columns.map(({ name }) => <th key={name} scope="col">{name}</th>)}</tr>
            </thead>
            <tbody>
              {table.rows.map((row) => (
                <tr key={row.id}>
                  {row.cells.map((cell, i) => <td key={i} className={table.columns[i]!.role}>{cell}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <figcaption>Pick a table on the drawing. These are its correct values, shown as an example of the output.</figcaption>
    </figure>
  );
}
