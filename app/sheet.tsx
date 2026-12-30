import type { Box, Table } from "@/lib/types";

export const at = (box: Box) => ({
  left: `${box.left / 10}%`,
  top: `${box.top / 10}%`,
  width: `${(box.right - box.left) / 10}%`,
  height: `${(box.bottom - box.top) / 10}%`,
});

/** A page image with a numbered mark on each table that was found. */
export function Sheet(props: {
  src: string;
  alt: string;
  tables: Table[];
  active: number | null;
  onPick: (id: number) => void;
  /** One value to point at. */
  point?: Box | null;
}) {
  return (
    <div className="sheet">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={props.src} alt={props.alt} />
      {props.tables.map(
        ({ id, title, box }, index) =>
          box && (
            <button
              key={id}
              type="button"
              className="spot"
              aria-label={`Show ${title}`}
              aria-pressed={id === props.active}
              onClick={() => props.onPick(id)}
              style={at(box)}
            >
              <span>{index + 1}</span>
            </button>
          ),
      )}
      {props.point && <div className="point" id="point" style={at(props.point)} />}
    </div>
  );
}

/** Buttons that switch between tables. `counts` holds the rows that need a look. */
export function Tabs(props: {
  tables: Table[];
  active: number | null;
  counts?: Map<number, number>;
  onPick: (id: number) => void;
}) {
  return (
    <div className="tabs" role="group" aria-label="Tables">
      {props.tables.map(({ id, title }, index) => {
        const count = props.counts?.get(id) ?? 0;
        return (
          <button key={id} type="button" aria-pressed={id === props.active} onClick={() => props.onPick(id)}>
            <span className="number">{index + 1}</span>
            {title}
            {count > 0 && <span className="count">{count} to check</span>}
          </button>
        );
      })}
    </div>
  );
}
