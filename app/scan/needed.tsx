import { differsFromTable } from "@/lib/checks";
import type { Needed, Table } from "@/lib/types";

/** What the person asked for. Picking a value shows where it is on the page. */
export function NeededPanel(props: {
  need: string;
  needed: Needed | null | undefined;
  tables: Table[];
  picked: number | null;
  onPick: (fact: number | null) => void;
}) {
  const { need, needed, tables, picked, onPick } = props;
  const facts = needed?.facts ?? [];
  const nothing = !facts.length && !needed?.tables.length;
  return (
    <div className="needed" role="region" aria-label="What you asked for">
      <h2>{need}</h2>
      {facts.length > 0 && (
        <ul>
          {facts.map((fact, i) => (
            <li key={i}>
              <span className="name">{fact.name || "Value"}</span>
              <strong>{fact.value}</strong>
              {fact.box && (
                <button type="button" aria-pressed={picked === i} onClick={() => onPick(picked === i ? null : i)}>
                  {picked === i ? "Hide" : "Show on page"}
                </button>
              )}
              {differsFromTable(fact, tables) && <em>This is not the same in the table below. Check the page.</em>}
            </li>
          ))}
        </ul>
      )}
      {!needed && <p>The AI could not answer this. {tables.length > 0 && "The tables it read are below."}</p>}
      {needed && nothing && !needed.missing && <p>The AI did not find this on the page.</p>}
      {needed?.missing && <p>Not found on this page: {needed.missing}</p>}
      {facts.length > 0 && <p className="care">Read by AI. Compare each value with the page.</p>}
    </div>
  );
}
