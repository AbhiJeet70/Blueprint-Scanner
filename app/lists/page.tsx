import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { allLists } from "@/lib/lists";
import { whoIs } from "@/lib/member";
import { Header } from "../header";
import { Account, DeleteList } from "./account";

export const metadata: Metadata = { title: "My lists | PartsScribe" };

export default async function Page() {
  const person = await whoIs(await headers());
  if (!person?.ready) redirect("/sign-in");
  const lists = await allLists(person.id);
  const day = new Intl.DateTimeFormat("en-CA", { dateStyle: "medium", timeZone: "UTC" });
  return (
    <>
      <Header />
      <main className="lists">
        <div className="lists-head">
          <h1>My lists</h1>
          <Link className="button main" href="/scan">Scan a page</Link>
        </div>
        {lists.length === 0 ? (
          <p className="card">Nothing saved yet. Scan a page, and its parts list will appear here.</p>
        ) : (
          <ul className="card">
            {lists.map((list) => (
              <li key={list.id}>
                <Link href={`/lists/${list.id}`}>{list.name}</Link>
                <span>{list.rows} {list.rows === 1 ? "row" : "rows"}</span>
                <time dateTime={list.updated.toISOString()}>{day.format(list.updated)}</time>
                <DeleteList id={list.id} name={list.name} />
              </li>
            ))}
          </ul>
        )}
        <Account email={person.email} any={lists.length > 0} />
      </main>
    </>
  );
}
