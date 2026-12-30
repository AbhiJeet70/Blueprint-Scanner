import type { Metadata } from "next";
import { headers } from "next/headers";
import { accountsOn } from "@/lib/auth";
import { memberId } from "@/lib/member";
import { isLive } from "@/lib/model";
import { MAX_NEED } from "@/lib/types";
import { Header } from "../header";
import { Scanner } from "./scanner";

export const metadata: Metadata = { title: "Scan a parts page | PartsScribe" };

// Reading the address also makes this page look for the key on each visit, not at build time.
export default async function Page({ searchParams }: { searchParams: Promise<{ example?: string; need?: string | string[] }> }) {
  const { example, need } = await searchParams;
  const member = Boolean(await memberId(await headers()));
  return (
    <>
      <Header />
      <main className="scan">
        <Scanner live={isLive()} saving={member ? "on" : accountsOn() ? "offered" : "off"} example={example === "1"} wish={typeof need === "string" ? need.slice(0, MAX_NEED) : ""} />
      </main>
    </>
  );
}
