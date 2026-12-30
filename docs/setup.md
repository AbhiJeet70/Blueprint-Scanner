# Setup

The [README](../README.md#run-it) covers the first run. Everything here is optional.

## Reading new images

Copy `.env.example` to `.env.local` and add an [OpenRouter](https://openrouter.ai/settings/keys) key. The default model is free, with a daily limit. If it is busy, OpenRouter tries two free backups from other companies, and the app waits and asks again. A page uses one AI request, plus one for each small table and up to three if rows are flagged.

## The manuals

Build the search file once. This takes about a minute:

```bash
npm run index
```

If `UPSTASH_VECTOR_REST_URL` and `UPSTASH_VECTOR_REST_TOKEN` are set, this also fills your Upstash index. Create the index with 384 dimensions and the cosine metric.

## Putting it online

The app runs on Vercel's free plan. Import the repository and add the variables from `.env.example`, with the keys marked as secret. Each visitor gets 3 scans and 10 questions a day, not counting those that the AI service failed, because everyone shares one free AI quota. The counts are kept in Upstash Redis if it is set up. Without it, the limit is only approximate.

## Accounts

Accounts are optional, and off until their keys are set. `npm run build` makes the database tables.

- The first step is Google, GitHub or a code by email. There are no passwords.
- The second step is a code from an authenticator app, or a backup code. It is required, and nothing is saved before it is set up. [Better Auth](https://better-auth.com) asks for it only after a password by default, so `lib/auth.ts` turns it on for every first step and `tests/accounts.test.ts` checks that.
- Email codes are stored scrambled, last 10 minutes and allow 3 tries.
- Changing phones or deleting the account needs a sign-in from the last 10 minutes.
- Every database query for a list names its owner.

In Google and GitHub, set the return address to `https://your-site/api/auth/callback/google` and `https://your-site/api/auth/callback/github`.

To try accounts without any outside service, run `node scripts/local-accounts.ts` in a second terminal. It starts a temporary database and a mailbox that prints the codes. Then set `DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5544/postgres?sslmode=disable`, `SMTP_URL=smtp://127.0.0.1:2525` and any `BETTER_AUTH_SECRET`, run `node scripts/setup-db.ts` once, and start the app.

## What is kept

Images are sent to an outside AI service, so do not upload confidential pages. The free models may keep them. Signing in does not change this.

| | Without an account | Signed in |
|---|---|---|
| Page image | Not saved by the app | Not saved by the app |
| Parts lists | Not saved | Saved until you delete them |
| Questions and requests | Not saved | Not saved |

The same goes for questions and lists that other AI apps send through MCP. Those apps have their own privacy rules.

To count daily use, the app keeps a scrambled form of your internet address, which changes each day and is deleted a day after you last use it. The sign-in pages also keep the plain address for a short time to stop people guessing codes. An account holds your email address, your name if Google or GitHub gives it, and your lists. The site's owner runs the database, so its contents are private from other visitors but not hidden from the owner.
