import { accountsOn, auth, FRESH, mailing } from "@/lib/auth";
import { db } from "@/lib/db";
import { fail } from "@/lib/http";

export const runtime = "nodejs";

/** The library has many more routes. Only the ones this app uses are open. */
const OPEN = {
  GET: ["callback/google", "callback/github"],
  POST: [
    "sign-in/social",
    "sign-in/email-otp",
    "email-otp/send-verification-otp",
    "two-factor/enable",
    "two-factor/verify-totp",
    "two-factor/verify-backup-code",
    "two-factor/disable",
    "sign-out",
    "delete-user",
  ],
};

async function handle(request: Request, { params }: { params: Promise<{ all: string[] }> }) {
  const path = (await params).all.join("/");
  if (!accountsOn() || !OPEN[request.method as "GET" | "POST"]?.includes(path)) return fail(404, "Not found.");

  // Turning off the second step is only for moving to a new phone. Ask for a recent sign-in, and sign out every other device.
  if (path === "two-factor/disable") {
    const session = await auth().api.getSession({ headers: request.headers });
    if (!session) return fail(401, "Please sign in first.");
    if (Date.now() - session.session.createdAt.getTime() > FRESH * 1000)
      return Response.json({ code: "SESSION_NOT_FRESH", message: "Please sign in again first." }, { status: 403 });
    await db().query('delete from session where "userId" = $1 and id <> $2', [session.user.id, session.session.id]);
  }
  const note: { problem?: { status: number; message: string } } = {};
  const response = await mailing.run(note, () => auth().handler(request));
  return note.problem ? fail(note.problem.status, note.problem.message) : response;
}

export { handle as GET, handle as POST };
