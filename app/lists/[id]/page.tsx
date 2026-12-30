import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getList } from "@/lib/lists";
import { memberId } from "@/lib/member";
import { Header } from "../../header";
import { SavedList } from "./saved-list";

export const metadata: Metadata = { title: "Saved list | PartsScribe" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const owner = await memberId(await headers());
  if (!owner) redirect("/sign-in");
  const list = await getList(owner, (await params).id);
  if (!list) notFound();
  return (
    <>
      <Header />
      <main className="lists wide"><SavedList list={list} /></main>
    </>
  );
}
