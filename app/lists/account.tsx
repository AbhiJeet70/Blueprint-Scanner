"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { send } from "./keep";

/** Runs a request and keeps its problem, if any, to show. */
function useWork() {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    setProblem("");
    try {
      await work();
    } catch (error) {
      const { code, message } = error as Error & { code?: string };
      setProblem(code?.startsWith("SESSION_") ? "To keep your account safe, please sign out, sign in again and then do this within 10 minutes." : message);
    } finally {
      setBusy(false);
    }
  }
  return { busy, problem, run };
}

export function DeleteList({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const { busy, problem, run } = useWork();
  return (
    <>
      <button
        type="button"
        disabled={busy}
        aria-label={`Delete ${name}`}
        onClick={() => window.confirm(`Delete “${name}”? This cannot be undone.`) && run(async () => { await send("DELETE", `/api/lists/${id}`); router.refresh(); })}
      >
        Delete
      </button>
      {problem && <p className="problem" role="alert">{problem}</p>}
    </>
  );
}

export function Account({ email, any }: { email: string; any: boolean }) {
  const router = useRouter();
  const { busy, problem, run } = useWork();
  const leave = async (path: string, to: string) => {
    await send("POST", `/api/auth/${path}`, {});
    window.location.assign(to);
  };
  return (
    <section className="owner" aria-label="Your account">
      <h2 className="small">Your account</h2>
      <p>Signed in as {email}. Only your parts lists are saved, never the pages.</p>
      {problem && <p className="problem" role="alert">{problem}</p>}
      <div className="others">
        <button type="button" disabled={busy} onClick={() => run(() => leave("sign-out", "/"))}>Sign out</button>
        <button type="button" disabled={busy} onClick={() => window.confirm("Set up a different phone? Your old phone and backup codes will stop working, and other devices will be signed out.") && run(() => leave("two-factor/disable", "/sign-in"))}>Change phone</button>
        {any && <button type="button" disabled={busy} onClick={() => window.confirm("Delete all your lists? This cannot be undone.") && run(async () => { await send("DELETE", "/api/lists"); router.refresh(); })}>Delete all lists</button>}
        <button type="button" disabled={busy} onClick={() => window.confirm("Delete your account and all your lists? This cannot be undone.") && run(() => leave("delete-user", "/"))}>Delete account</button>
      </div>
    </section>
  );
}
