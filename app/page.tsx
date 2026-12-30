import Link from "next/link";
import { Demo } from "./demo";
import { Header } from "./header";
import { Replay } from "./replay";

const REQUESTS = [
  "Part numbers and quantities",
  "The title, date and revision",
  "The total and due date",
  "Wire colours and lengths",
  "Every price on this page",
  "Who approved it",
  "The serial number",
];

export default function Home() {
  return (
    <>
      <Header />
      <main className="home">
        <section className="split hero">
          <div>
            <h1>Get the tables <span className="measured">out of a drawing.</span></h1>
            <p>
              Upload a drawing, scan or photo and say what you need. You get rows you can check, correct and open in
              Excel.
            </p>
            <p className="actions">
              <Link className="button main" href="/scan">Try it free</Link>
              <Link className="button" href="/scan?example=1">Open a saved example</Link>
            </p>
          </div>
          <Replay />
        </section>

        <section className="requests" aria-labelledby="requests">
          <h2 id="requests">Ask for what you need</h2>
          <div className="belt">
            {[false, true].map((copy) => (
              <ul key={String(copy)} aria-hidden={copy || undefined}>
                {REQUESTS.map((text) => (
                  <li key={text}>
                    <Link href={`/scan?need=${encodeURIComponent(text)}`} prefetch={false} tabIndex={copy ? -1 : undefined}>{text}</Link>
                  </li>
                ))}
              </ul>
            ))}
          </div>
        </section>

        <section className="result">
          <div className="intro rise">
            <h2>What you walk away with</h2>
            <p>Every table on the page, copied into rows. Pick one on the drawing to see its rows beside it.</p>
          </div>
          <Demo />
        </section>

        <section className="how" id="how">
          <h2 className="rise">How it works</h2>
          <ol>
            <li className="rise">
              <h3>Read</h3>
              <p>The AI looks at the whole page and copies every table, wherever it sits.</p>
            </li>
            <li className="rise">
              <h3>Enlarge</h3>
              <p>Small tables are cut from the full-size image and read again, so small print stays sharp.</p>
            </li>
            <li className="rise">
              <h3>Check</h3>
              <p>Plain rules look for blanks, gaps, repeats and letters where numbers belong.</p>
            </li>
            <li className="rise">
              <h3>Look again</h3>
              <p>An agent zooms in on flagged rows. It can fix a cell, confirm the row or ask you.</p>
            </li>
            <li className="rise">
              <h3>You decide</h3>
              <p>Correct any cell and download the table for Excel.</p>
            </li>
          </ol>
        </section>

        <section className="split doubt">
          <div className="rise">
            <h2>It tells you where to look</h2>
            <p>
              The gasket on this drawing has no quantity. The checks flag it, so you can decide what it should be. When
              the agent changes a cell, you see the old value, the new value and the reason.
            </p>
            <p>
              A wrong number that looks normal can still get through. Compare important values with the page.
            </p>
          </div>
          <div className="window closeup rise">
            <div className="crop" role="img" aria-label="Close view of the parts list, where the gasket has no quantity" />
            <p><strong>Item 6</strong> No quantity was read.</p>
          </div>
        </section>

        <section className="split library">
          <h2 className="rise">Look a part up in the manuals</h2>
          <div className="rise">
            <p>
              Four public US Army truck manuals, 21,000 parts. Ask in your own words or type a part number. Each answer
              shows the pages it came from, and is held back if it names a part number that isn’t on them.
            </p>
            <Link className="button" href="/manuals">Ask the manuals</Link>
          </div>
        </section>

        <section className="last">
          <div className="rise">
            <h2>Try it on a page of your own.</h2>
            <p>Three free scans a day. No account needed.</p>
            <Link className="button main" href="/scan">Try it free</Link>
          </div>
        </section>
      </main>
      <footer className="foot">
        <p>Built by <a href="https://abhijeet70.github.io">Abhijeet Dhali</a> with LangGraph, LangChain, Hugging Face, Upstash and Next.js.</p>
        <p>The practice drawing is made up. It is not a real product.</p>
      </footer>
    </>
  );
}
