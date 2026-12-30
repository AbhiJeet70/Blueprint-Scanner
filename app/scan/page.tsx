import type { Metadata } from "next";
import { isLive } from "@/lib/model";
import { MAX_NEED } from "@/lib/types";
import { Header } from "../header";
import { Scanner } from "./scanner";

export const metadata: Metadata = { title: "Scan a parts page | Blueprint Scanner" };

// Reading the address also makes this page look for the key on each visit, not at build time.
export default async function Page({ searchParams }: { searchParams: Promise<{ example?: string; need?: string | string[] }> }) {
  const { example, need } = await searchParams;
  return (
    <>
      <Header />
      <main className="scan">
        <Scanner live={isLive()} example={example === "1"} wish={typeof need === "string" ? need.slice(0, MAX_NEED) : ""} />
      </main>
    </>
  );
}
