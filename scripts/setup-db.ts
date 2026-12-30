// Makes the tables for accounts. It runs before each build, only adds what is missing, and does nothing without a database.
import { getMigrations } from "better-auth/db/migration";
import { auth } from "../lib/auth.ts";
import { db, LISTS_TABLE } from "../lib/db.ts";

if (!process.env.DATABASE_URL) {
  console.log("No DATABASE_URL, so accounts are off.");
} else {
  // Only the shape of the tables is needed here, so a missing secret must not stop the build.
  process.env.BETTER_AUTH_SECRET ||= "only-used-to-make-the-tables-0000";
  const { runMigrations } = await getMigrations(auth().options);
  await runMigrations();
  await db().query(LISTS_TABLE);
  await db().end();
  console.log("The account tables are ready.");
}
