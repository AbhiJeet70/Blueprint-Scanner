"use client";

import Link from "next/link";
import { useState } from "react";
import { encode } from "uqr";
import type { Ways } from "@/lib/auth";
import { send } from "../lists/keep";

type Step = "first" | "email-code" | "phone" | "backup" | "setup" | "scan" | "codes";
type Setup = { totpURI: string; backupCodes: string[] };

const post = <T,>(path: string, body: unknown) => send<T>("POST", `/api/auth/${path}`, body);
/** A full page load, so that every page sees the new sign-in. */
const go = (path: string) => window.location.assign(path);

export function SignIn({ ways, email: known, start, problem: before }: { ways: Ways; email?: string; start: Step; problem: string }) {
  const [step, setStep] = useState<Step>(start);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [setup, setSetup] = useState<Setup | null>(null);
  const [problem, setProblem] = useState(before);
  const [busy, setBusy] = useState(false);

  function show(next: Step) {
    setStep(next);
    setCode("");
    setProblem("");
  }

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setProblem("");
    try {
      await work();
    } catch (error) {
      const { code: kind, message } = error as Error & { code?: string };
      if (kind === "INVALID_TWO_FACTOR_COOKIE" || kind === "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE") {
        show("first");
        setProblem("That took too long or had too many wrong codes. Please start again.");
      } else if (kind === "TOO_MANY_ATTEMPTS") setProblem("Too many wrong codes. Please ask for a new one.");
      else if (kind === "OTP_EXPIRED") setProblem("That code is too old. Please ask for a new one.");
      else if (kind?.startsWith("INVALID_")) setProblem(kind === "INVALID_EMAIL" ? "Please check the email address." : "That code isn’t right. Please try again.");
      else setProblem(message);
    } finally {
      setBusy(false);
    }
  }

  const social = (provider: "google" | "github") => run(async () => {
    const { url } = await post<{ url: string }>("sign-in/social", { provider, callbackURL: "/sign-in", errorCallbackURL: "/sign-in" });
    go(url);
  });
  const mail = () => run(async () => {
    await post("email-otp/send-verification-otp", { email, type: "sign-in" });
    show("email-code");
  });
  const submit: Partial<Record<Step, () => Promise<void>>> = {
    "email-code": async () => {
      const reply = await post<{ twoFactorRedirect?: boolean }>("sign-in/email-otp", { email, otp: code });
      show(reply.twoFactorRedirect ? "phone" : "setup");
    },
    phone: async () => {
      await post("two-factor/verify-totp", { code });
      go("/lists");
    },
    backup: async () => {
      await post("two-factor/verify-backup-code", { code });
      go("/lists");
    },
    scan: async () => {
      await post("two-factor/verify-totp", { code });
      show("codes");
    },
  };

  const digits = (label: string, button: string) => (
    <form onSubmit={(event) => { event.preventDefault(); void run(submit[step]!); }}>
      <label>
        {label}
        <input
          key={step}
          autoFocus
          required
          value={code}
          autoComplete="one-time-code"
          inputMode={step === "backup" ? "text" : "numeric"}
          pattern={step === "backup" ? undefined : "[0-9]{6}"}
          title={step === "backup" ? undefined : "6 digits"}
          maxLength={step === "backup" ? 20 : 6}
          onChange={(event) => setCode(event.target.value.trim())}
        />
      </label>
      <button type="submit" className="main" disabled={busy}>{button}</button>
    </form>
  );
  const alert = problem && <p className="problem" role="alert">{problem}</p>;

  return (
    <div className="card account">
      {step === "first" && (
        <>
          <h1>Sign in or register</h1>
          <p>New here? Use any option below and we’ll create your account. Your parts lists will be saved, so you can come back to them.</p>
          {alert}
          {(ways.google || ways.github) && (
            <div className="providers">
              {ways.google && <button type="button" disabled={busy} onClick={() => social("google")}>Continue with Google</button>}
              {ways.github && <button type="button" disabled={busy} onClick={() => social("github")}>Continue with GitHub</button>}
            </div>
          )}
          {ways.email && (
            <form onSubmit={(event) => { event.preventDefault(); void mail(); }}>
              <label>
                {ways.google || ways.github ? "Or use your email" : "Your email"}
                <input type="email" required maxLength={200} autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value.trim())} />
              </label>
              <button type="submit" className="main" disabled={busy}>{busy ? "Sending…" : "Email me a code"}</button>
            </form>
          )}
          <p className="warning">We keep your email address, your name if Google or GitHub gives it, and your parts lists. We never keep the pages you scan. The site’s owner can see what is saved, so don’t save anything secret. You can delete everything at any time. <Link href="/privacy">Privacy and disclaimer</Link></p>
        </>
      )}

      {step === "email-code" && (
        <>
          <h1>Check your email</h1>
          <p>We sent a 6-digit code to <strong>{email}</strong>. It works for 10 minutes. Look in your spam folder if you don’t see it.</p>
          {alert}
          {digits("Code from the email", "Continue")}
          <div className="others">
            <button type="button" disabled={busy} onClick={mail}>Send a new code</button>
            <button type="button" onClick={() => show("first")}>Use another email</button>
          </div>
        </>
      )}

      {step === "phone" && (
        <>
          <h1>Now your phone</h1>
          <p>Open your authenticator app and type the code for PartsScribe.</p>
          {alert}
          {digits("6-digit code", "Sign in")}
          <div className="others"><button type="button" onClick={() => show("backup")}>I don’t have my phone</button></div>
        </>
      )}

      {step === "backup" && (
        <>
          <h1>Use a backup code</h1>
          <p>Type one of the codes you saved when you set up your phone. Each one works once.</p>
          {alert}
          {digits("Backup code", "Sign in")}
          <div className="others"><button type="button" onClick={() => show("phone")}>Use my phone instead</button></div>
        </>
      )}

      {step === "setup" && (
        <>
          <h1>Add your phone</h1>
          <p>You need two steps to sign in, so a stolen email account isn’t enough to open your lists. An authenticator app on your phone makes the second code. It is free and works without a signal.</p>
          <p>If you don’t have one, install Google Authenticator or Microsoft Authenticator first.</p>
          {alert}
          <button type="button" className="main" disabled={busy} onClick={() => run(async () => { setSetup(await post<Setup>("two-factor/enable", {})); show("scan"); })}>
            I have an app
          </button>
          <div className="others">
            <span>{known ?? email}</span>
            <button type="button" onClick={() => run(async () => { await post("sign-out", {}); go("/sign-in"); })}>Sign out</button>
          </div>
        </>
      )}

      {step === "scan" && setup && (
        <>
          <h1>Scan this code</h1>
          <p>In your authenticator app, add an account and scan this. On your phone already? <a href={setup.totpURI}>Open it in your app</a>.</p>
          <Qr text={setup.totpURI} />
          <details><summary>Can’t scan it?</summary><p>Type this key into the app: <code>{new URL(setup.totpURI).searchParams.get("secret")}</code></p></details>
          {alert}
          {digits("The 6-digit code in the app", "Continue")}
        </>
      )}

      {step === "codes" && setup && (
        <>
          <h1>Save your backup codes</h1>
          <p>If you lose your phone, one of these gets you in. Each works once. They won’t be shown again, and without them nobody can recover your account.</p>
          <ul className="codes">{setup.backupCodes.map((each) => <li key={each}><code>{each}</code></li>)}</ul>
          {alert}
          <div className="others">
            <button type="button" onClick={() => run(() => navigator.clipboard.writeText(setup.backupCodes.join("\n")).catch(() => { throw new Error("They could not be copied. Please select them instead."); }))}>Copy the codes</button>
            <button type="button" className="main" onClick={() => go("/lists")}>I’ve saved them</button>
          </div>
        </>
      )}
    </div>
  );
}

function Qr({ text }: { text: string }) {
  const { data, size } = encode(text, { border: 3 });
  const path = data.flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : ""))).join("");
  return (
    <svg className="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Code for your authenticator app" shapeRendering="crispEdges">
      <path fill="#fff" d={`M0 0h${size}v${size}H0z`} />
      <path fill="#000" d={path} />
    </svg>
  );
}
