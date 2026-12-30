import Link from "next/link";

export function Header() {
  return (
    <header className="top">
      <Link className="brand" href="/">Blueprint Scanner</Link>
      <nav aria-label="Main">
        <Link className="extra" href="/#how">How it works</Link>
        <Link href="/manuals">Manuals</Link>
        <Link className="button" href="/scan">Scan</Link>
      </nav>
    </header>
  );
}
