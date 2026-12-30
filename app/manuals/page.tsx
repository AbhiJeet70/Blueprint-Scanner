import type { Metadata } from "next";
import { connection } from "next/server";
import { searchPlace } from "@/lib/library";
import { isLive } from "@/lib/model";
import { Header } from "../header";
import { Asker } from "./asker";

export const metadata: Metadata = { title: "Ask the manuals | Blueprint Scanner" };

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  await connection(); // The keys are set where the app runs, so look for them on each visit.
  const { q } = await searchParams;
  return (
    <>
      <Header />
      <main className="ask">
        <Asker place={searchPlace()} live={isLive()} start={typeof q === "string" ? q.slice(0, 300) : ""} />
      </main>
    </>
  );
}
