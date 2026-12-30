import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { accountsOn, ways } from "@/lib/auth";
import { whoIs } from "@/lib/member";
import { Header } from "../header";
import { SignIn } from "./sign-in";

export const metadata: Metadata = { title: "Sign in | PartsScribe" };

export default async function Page({ searchParams }: { searchParams: Promise<{ step?: string; error?: string }> }) {
  const [person, { step, error }] = [await whoIs(await headers()), await searchParams];
  if (!accountsOn()) notFound();
  if (person?.ready) redirect("/lists");
  return (
    <>
      <Header />
      <main className="start">
        <SignIn
          ways={ways()}
          email={person?.email}
          start={person ? "setup" : step === "code" ? "phone" : "first"}
          problem={error ? "Sign-in did not finish. Please try again." : ""}
        />
      </main>
    </>
  );
}
