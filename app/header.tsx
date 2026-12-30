import { headers } from "next/headers";
import Link from "next/link";
import { accountsOn } from "@/lib/auth";
import { memberId } from "@/lib/member";

export async function Header() {
  const accounts = accountsOn();
  const member = accounts && (await memberId(await headers()));
  return (
    <header className="top">
      <Link className="brand" href="/">PartsScribe</Link>
      <nav aria-label="Main">
        <Link className="extra" href="/#how">How it works</Link>
        <Link className={accounts ? "extra" : undefined} href="/manuals">Manuals</Link>
        {accounts && (member ? <Link href="/lists">My lists</Link> : <Link href="/sign-in">Sign in</Link>)}
        <Link className="button" href="/scan">Scan</Link>
      </nav>
    </header>
  );
}
