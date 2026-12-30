import Link from "next/link";

export function Header() {
  return (
    <header className="top">
      <Link className="brand" href="/">
        <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
          <path d="M3 3h26v26H3z" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M15 16h14v13H15z" fill="#e4571b" />
          <path d="M15 22.5h14M22 16v13" stroke="#fff" strokeWidth="1.5" />
        </svg>
        Blueprint Scanner
      </Link>
      <nav aria-label="Main">
        <Link className="extra" href="/#how">How it works</Link>
        <a className="extra" href="https://github.com/AbhiJeet70/Blueprint-Scanner">Code</a>
        <Link href="/manuals">Manuals</Link>
        <Link className="button" href="/scan" aria-label="Scan an image">Scan<span className="extra">&nbsp;an image</span></Link>
      </nav>
    </header>
  );
}
