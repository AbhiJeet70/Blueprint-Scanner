import { getSessionCookie } from "better-auth/cookies";
import { accountsOn, auth } from "./auth.ts";

/** `ready` is false until the person has set up their second step. Nothing is saved or shown before that. */
export type Person = { id: string; email: string; ready: boolean };

export async function whoIs(headers: Headers): Promise<Person | null> {
  // Visitors without an account never reach the database.
  if (!accountsOn() || !getSessionCookie(headers)) return null;
  const session = await auth().api.getSession({ headers });
  return session && { id: session.user.id, email: session.user.email, ready: session.user.twoFactorEnabled === true };
}

/** The signed-in person's id, or null if they may not use saved lists. */
export async function memberId(headers: Headers): Promise<string | null> {
  const person = await whoIs(headers);
  return person?.ready ? person.id : null;
}
