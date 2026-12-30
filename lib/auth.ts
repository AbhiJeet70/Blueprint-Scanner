import { AsyncLocalStorage } from "node:async_hooks";
import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { emailOTP, twoFactor } from "better-auth/plugins";
import { db } from "./db.ts";
import { countToday } from "./limit.ts";
import { hasMail, sendCode } from "./mail.ts";

const CODE_MINUTES = 10;
/** Codes sent in a day (UTC): to one address, and in total. Gmail stops at 500. */
const MAIL = { each: 10, all: 200 };

/** The library hides a failed email, so the reason is left here for the route to report. */
export const mailing = new AsyncLocalStorage<{ problem?: { status: number; message: string } }>();
const mailFailed = (status: number, message: string) => {
  const note = mailing.getStore();
  if (note) note.problem = { status, message };
};

/** Every way to finish the first step. After any of them, people with a second step must still pass it. */
const FIRST_STEPS = new Set(["/sign-in/email-otp", "/sign-in/social", "/callback/:id"]);

/** How long after signing in a person may delete the account or change phones, in seconds. */
export const FRESH = 10 * 60;

export type Ways = { google: boolean; github: boolean; email: boolean };
export const ways = (): Ways => ({
  google: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
  github: Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET),
  email: hasMail(),
});

/** Without the keys for accounts, the app works as before and shows no sign-in. */
export const accountsOn = () =>
  Boolean(process.env.DATABASE_URL && process.env.BETTER_AUTH_SECRET && Object.values(ways()).some(Boolean));

function secondStep() {
  const plugin = twoFactor({ issuer: "PartsScribe", allowPasswordless: true });
  // The library asks for the second step only after a password. This app has no passwords, so ask after every first step.
  // tests/accounts.test.ts checks this. Run it before changing the library's version.
  plugin.hooks.after[0]!.matcher = ({ path }) => FIRST_STEPS.has(path ?? "");
  return plugin;
}

/** Google and GitHub send people back with a page load, so take them to the page that asks for the code. */
const showSecondStep: BetterAuthPlugin = {
  id: "show-second-step",
  hooks: {
    after: [{
      matcher: ({ path }) => path === "/callback/:id",
      handler: createAuthMiddleware(async (ctx) => {
        const returned = ctx.context.returned as { twoFactorRedirect?: boolean } | undefined;
        if (returned?.twoFactorRedirect) throw ctx.redirect("/sign-in?step=code");
      }),
    }],
  },
};

function make() {
  const site = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const on = ways();
  return betterAuth({
    appName: "PartsScribe",
    baseURL: process.env.BETTER_AUTH_URL || (site ? `https://${site}` : `http://localhost:${process.env.PORT || 3000}`),
    secret: process.env.BETTER_AUTH_SECRET,
    database: db(),
    telemetry: { enabled: false },
    onAPIError: { errorURL: "/sign-in" },
    session: { expiresIn: 7 * 86_400, freshAge: FRESH },
    account: { updateAccountOnSignIn: false },
    user: { deleteUser: { enabled: true } },
    // Counts are kept in the database, because each copy of the app has its own memory.
    rateLimit: { enabled: true, storage: "database", window: 60, max: 60 },
    // Vercel sets this header itself, so a visitor cannot choose it.
    advanced: { ipAddress: { ipAddressHeaders: ["x-vercel-forwarded-for"] } },
    socialProviders: {
      ...(on.google && { google: { clientId: process.env.GOOGLE_CLIENT_ID!, clientSecret: process.env.GOOGLE_CLIENT_SECRET!, disableIdTokenSignIn: true, prompt: "select_account" as const } }),
      ...(on.github && { github: { clientId: process.env.GITHUB_CLIENT_ID!, clientSecret: process.env.GITHUB_CLIENT_SECRET! } }),
    },
    databaseHooks: {
      // Keep only what sign-in needs: no internet address or browser details, and no keys to Google or GitHub accounts.
      session: { create: { before: async (session) => ({ data: { ...session, ipAddress: null, userAgent: null } }) } },
      account: { create: { before: async (account) => ({ data: { ...account, accessToken: null, refreshToken: null, idToken: null } }) } },
      user: { create: { before: async (user) => ({ data: { ...user, image: null } }) } },
    },
    plugins: [
      emailOTP({
        expiresIn: CODE_MINUTES * 60,
        allowedAttempts: 3,
        storeOTP: "hashed",
        async sendVerificationOTP({ email, otp, type }) {
          if (type !== "sign-in" || !on.email) return;
          if ((await countToday("mail", email)) > MAIL.each || (await countToday("mail", "all")) > MAIL.all)
            return mailFailed(429, "Too many codes were sent today. Please try again tomorrow.");
          try {
            await sendCode(email, otp, CODE_MINUTES);
          } catch (error) {
            console.error("[mail]", (error as { code?: string })?.code ?? (error as Error)?.name);
            mailFailed(502, "The email could not be sent. Please try again.");
          }
        },
      }),
      secondStep(),
      showSecondStep,
    ],
  });
}

let made: ReturnType<typeof make> | undefined;
export const auth = () => (made ??= make());
