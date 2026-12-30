"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { PartPlaces } from "@/lib/find-part";
import { MANUALS, pdfLink } from "@/lib/manuals";

/** Where a scanned part appears in the manuals. */
export function PartPanel({ number, onClose }: { number: string; onClose: () => void }) {
  const [found, setFound] = useState<PartPlaces | null>(null);
  const [problem, setProblem] = useState(false);

  useEffect(() => {
    const control = new AbortController();
    fetch(`/api/part?number=${encodeURIComponent(number)}`, { signal: control.signal })
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error())))
      .then(setFound)
      .catch(() => {
        if (!control.signal.aborted) setProblem(true);
      });
    return () => control.abort();
  }, [number]);

  return (
    <div className="needed part-panel" role="region" aria-label="Part in the manuals">
      <div className="part-head">
        <h2>{number}</h2>
        <button type="button" onClick={onClose}>Close</button>
      </div>
      <div aria-live="polite">
        {!found && !problem && <p>Looking in the manuals…</p>}
        {problem && <p>The manuals could not be searched. Please try again.</p>}
        {found?.total === 0 && <p>This exact number was not found. Our copy of the manuals has some gaps, so it may still be in one. Also check the number against the page.</p>}
        {found && found.total > 0 && (
          <p>
            On {found.total} {found.total === 1 ? "page" : "pages"}:{" "}
            {found.trucks.map(({ name, pages }) => `${name} (${pages})`).join(", ")}.
          </p>
        )}
      </div>
      {found && found.total > 0 && (
        <>
          <ul>
            {found.places.map(({ manual, page, figure, title, description, quantity }) => (
              <li key={`${manual}-${page}`}>
                <span className="name">{MANUALS.find(({ id }) => id === manual)!.name}</span>
                <span>{title || `Figure ${figure}`}<small>{description}. Quantity {quantity || "not listed"}.</small></span>
                <a href={pdfLink(manual)} target="_blank" rel="noreferrer">PDF page {page}</a>
              </li>
            ))}
          </ul>
          {found.total > found.places.length && <p className="care">These are the first {found.places.length}.</p>}
          <p><Link href={`/manuals?q=${encodeURIComponent(number)}`}>Ask a question about this part</Link></p>
        </>
      )}
    </div>
  );
}
