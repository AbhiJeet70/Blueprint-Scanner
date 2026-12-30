import Link from "next/link";
import { Demo } from "./demo";
import { Header } from "./header";

export default function Home() {
  return (
    <>
      <Header />
      <main className="home">
        <section className="hero">
          <h1>Get the tables out of a drawing.</h1>
          <div>
            <p>
              Upload a drawing, scan or photo. Blueprint Scanner finds each table, copies it into rows, and marks the
              ones you should check.
            </p>
            <p className="actions">
              <Link className="button main" href="/scan">Scan an image</Link>
              <Link className="button" href="/scan?example=1">Open a saved example</Link>
            </p>
          </div>
        </section>

        <Demo />

        <section className="how" id="how">
          <h2>How it works</h2>
          <ol>
            <li>
              <h3>Read</h3>
              <p>The AI looks at the whole page and copies every table, wherever it sits.</p>
            </li>
            <li>
              <h3>Enlarge</h3>
              <p>Small tables are cut from the full-size image and read again, so small print stays sharp.</p>
            </li>
            <li>
              <h3>Check</h3>
              <p>Plain rules look for blanks, gaps, repeats and letters where numbers belong.</p>
            </li>
            <li>
              <h3>Look again</h3>
              <p>An agent zooms in on flagged rows. It can fix a cell, confirm the row or ask you.</p>
            </li>
            <li>
              <h3>You decide</h3>
              <p>Correct any cell and download the table for Excel.</p>
            </li>
          </ol>
        </section>

        <section className="doubt">
          <div>
            <h2>It tells you where to look</h2>
            <p>
              The gasket on this drawing has no quantity. The checks flag it, so you can decide what it should be. When
              the agent changes a cell, you see the old value, the new value and the reason.
            </p>
            <p>
              A wrong number that looks normal can still get through. Compare important values with the page.
            </p>
          </div>
          <div className="closeup">
            <div className="crop" role="img" aria-label="Close view of the parts list, where the gasket has no quantity" />
            <p><strong>Item 6</strong> No quantity was read.</p>
          </div>
        </section>

        <section className="library">
          <h2>Look a part up in the manuals</h2>
          <p>
            Four public US Army truck manuals, 21,000 parts. Ask in your own words or type a part number. Each answer
            shows the pages it came from, and is held back if it names a part number that isn’t on them.
          </p>
          <Link className="button main" href="/manuals">Ask the manuals</Link>
        </section>
      </main>
      <footer className="foot">
        <p>Built by <a href="https://abhijeet70.github.io">Abhijeet Dhali</a> with LangGraph, LangChain, Hugging Face, Upstash and Next.js.</p>
        <p>The practice drawing is made up. It is not a real product.</p>
      </footer>
    </>
  );
}
