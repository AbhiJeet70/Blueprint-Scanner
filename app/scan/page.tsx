import type { Metadata } from "next";
import { isLive } from "@/lib/model";
import { Header } from "../header";
import { Scanner } from "./scanner";

export const metadata: Metadata = { title: "Scan an image | Blueprint Scanner" };

// Reading the address also makes this page look for the key on each visit, not at build time.
export default async function Page({ searchParams }: { searchParams: Promise<{ example?: string }> }) {
  const { example } = await searchParams;
  return (
    <>
      <Header />
      <main className="scan">
        <Scanner live={isLive()} example={example === "1"} />
      </main>
    </>
  );
}
