import { createServer, type Server } from "node:net";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { createOTP } from "@better-auth/utils/otp";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Real Postgres and a small mail server on this computer. Nothing leaves it, and GitHub is imitated.
const SITE = "http://localhost:3999";
const engine = new PGlite();
const sql = new PGLiteSocketServer({ db: engine, port: 0, host: "127.0.0.1", maxConnections: 10 });
const letters: string[] = [];
let mail: Server;

const listen = (server: Server) => new Promise<number>((done) => server.listen(0, "127.0.0.1", () => done((server.address() as { port: number }).port)));

beforeAll(async () => {
  let sqlPort = 0;
  sql.addEventListener("listening", (event) => (sqlPort = (event as CustomEvent<{ port: number }>).detail.port));
  await sql.start();
  mail = createServer((socket) => {
    let body = false;
    let letter = "";
    socket.write("220 test\r\n");
    socket.on("data", (chunk) => {
      const text = chunk.toString();
      if (body) {
        letter += text; // It can arrive in pieces.
        if (letter.endsWith("\r\n.\r\n")) { letters.push(letter); letter = ""; body = false; socket.write("250 ok\r\n"); }
      } else if (text.startsWith("DATA")) { body = true; socket.write("354 go\r\n"); }
      else if (text.startsWith("QUIT")) socket.end("221 bye\r\n");
      else socket.write("250 ok\r\n");
    });
    socket.on("error", () => {});
  });
  vi.stubEnv("DATABASE_URL", `postgres://postgres:postgres@127.0.0.1:${sqlPort}/postgres?sslmode=disable`);
  vi.stubEnv("BETTER_AUTH_SECRET", "test-secret-that-is-only-for-tests-000");
  vi.stubEnv("BETTER_AUTH_URL", SITE);
  vi.stubEnv("SMTP_URL", `smtp://127.0.0.1:${await listen(mail)}`);
  vi.stubEnv("GITHUB_CLIENT_ID", "test");
  vi.stubEnv("GITHUB_CLIENT_SECRET", "test");
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
  const { getMigrations } = await import("better-auth/db/migration");
  const { auth } = await import("@/lib/auth");
  const { db, LISTS_TABLE } = await import("@/lib/db");
  await (await getMigrations(auth().options)).runMigrations();
  await db().query(LISTS_TABLE);
}, 60_000);

afterAll(async () => {
  await (await import("@/lib/db")).db().end();
  mail.close();
  await sql.stop();
  await engine.close();
});
beforeEach(async () => {
  await engine.exec('delete from "rateLimit"');
});

/** A browser that keeps cookies. */
function browser() {
  const jar = new Map<string, string>();
  const headers = (more: Record<string, string> = {}) =>
    new Headers({ host: "localhost:3999", origin: SITE, "content-type": "application/json", cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "), ...more });
  async function call(path: string, body?: unknown, more?: Record<string, string>) {
    const { GET, POST } = await import("@/app/api/auth/[...all]/route");
    const url = new URL(`/api/auth/${path}`, SITE);
    const request = new Request(url, { method: body === undefined ? "GET" : "POST", headers: headers(more), body: body === undefined ? undefined : JSON.stringify(body) });
    const response = await (body === undefined ? GET : POST)(request, { params: Promise.resolve({ all: url.pathname.split("/").slice(3) }) });
    for (const cookie of response.headers.getSetCookie()) {
      const [, name, value] = cookie.match(/^([^=]+)=([^;]*)/)!;
      if (!value || /max-age=0/i.test(cookie)) jar.delete(name!);
      else jar.set(name!, value);
    }
    return response;
  }
  return { call, headers, jar };
}
type Browser = ReturnType<typeof browser>;

const who = async (b: Browser) => (await import("@/lib/member")).whoIs(b.headers());
const totp = (uri: string) => createOTP(decode32(new URL(uri).searchParams.get("secret")!)).totp();
function decode32(text: string) {
  const bits = [...text].map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0")).join("");
  return Buffer.from(bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2))).toString();
}

async function firstStep(b: Browser, email: string) {
  letters.length = 0;
  expect((await b.call("email-otp/send-verification-otp", { email, type: "sign-in" })).status).toBe(200);
  const otp = letters.join("").match(/Your code is (\d{6})/)![1]!;
  return b.call("sign-in/email-otp", { email, otp });
}
async function join(email: string) {
  const b = browser();
  expect((await firstStep(b, email)).status).toBe(200);
  expect(await who(b)).toMatchObject({ email, ready: false });
  const setup = (await (await b.call("two-factor/enable", {})).json()) as { totpURI: string; backupCodes: string[] };
  expect((await b.call("two-factor/verify-totp", { code: await totp(setup.totpURI) })).status).toBe(200);
  expect(await who(b)).toMatchObject({ email, ready: true });
  return { b, ...setup };
}

const LIST = {
  name: "page.png",
  data: {
    tables: [{ id: 1, title: "Parts", box: null, columns: [{ name: "PART NUMBER", role: "part_number" }], rows: [{ id: 1, cells: ["12338467"] }] }],
    decisions: [],
    approved: [],
  },
};
async function lists(b: Browser, method: "POST" | "PUT" | "DELETE", id?: string, body?: unknown, more?: Record<string, string>) {
  const request = new Request(`${SITE}/api/lists${id ? `/${id}` : ""}`, { method, headers: b.headers(more), body: body === undefined ? undefined : JSON.stringify(body) });
  if (!id) return (await import("@/app/api/lists/route"))[method as "POST" | "DELETE"](request);
  return (await import("@/app/api/lists/[id]/route"))[method as "PUT" | "DELETE"](request, { params: Promise.resolve({ id }) });
}

describe("signing in", () => {
  it("needs both steps, and saves nothing until the second is set up", async () => {
    const b = browser();
    await firstStep(b, "new@example.com");
    expect((await lists(b, "POST", undefined, LIST)).status).toBe(401);
  });

  it("asks for the phone code after an email code", async () => {
    const { totpURI } = await join("a@example.com");
    const next = browser();
    expect(await (await firstStep(next, "a@example.com")).json()).toMatchObject({ twoFactorRedirect: true });
    expect(await who(next)).toBeNull();
    expect((await lists(next, "POST", undefined, LIST)).status).toBe(401);
    expect((await next.call("two-factor/enable", {})).status).toBe(401);
    expect((await next.call("two-factor/verify-totp", { code: await totp(totpURI) })).status).toBe(200);
    expect(await who(next)).toMatchObject({ ready: true });
  });

  it("asks for the phone code after GitHub", async () => {
    await join("git@example.com");
    const real = globalThis.fetch;
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url.includes("login/oauth/access_token")) return Response.json({ access_token: "secret-token", token_type: "bearer", scope: "user:email" });
      if (url.endsWith("/user/emails")) return Response.json([{ email: "git@example.com", primary: true, verified: true }]);
      if (url.endsWith("api.github.com/user")) return Response.json({ id: 7, login: "git", name: "Git", email: "git@example.com", avatar_url: "https://example.com/a.png" });
      return real(input, init);
    });
    try {
      const b = browser();
      const { url } = (await (await b.call("sign-in/social", { provider: "github", callbackURL: "/sign-in" })).json()) as { url: string };
      const back = await b.call(`callback/github?code=x&state=${new URL(url).searchParams.get("state")}`);
      expect(back.status).toBe(302);
      expect(back.headers.get("location")).toBe("/sign-in?step=code");
      expect(await who(b)).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
    const { rows } = await engine.query<Record<string, unknown>>('select * from account where "providerId" = \'github\'');
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain("secret-token");
  });

  it("stops guessing", async () => {
    const { totpURI } = await join("guess@example.com");
    const b = browser();
    await firstStep(b, "guess@example.com");
    for (let i = 0; i < 5; i++) {
      await engine.exec('delete from "rateLimit"');
      expect((await b.call("two-factor/verify-totp", { code: "000000" })).status).toBe(401);
    }
    await engine.exec('delete from "rateLimit"');
    expect((await b.call("two-factor/verify-totp", { code: await totp(totpURI) })).ok).toBe(false);
    expect(await who(b)).toBeNull();
  });

  it("accepts each backup code once", async () => {
    const { backupCodes } = await join("backup@example.com");
    for (const works of [true, false]) {
      const b = browser();
      await firstStep(b, "backup@example.com");
      expect((await b.call("two-factor/verify-backup-code", { code: backupCodes[0] })).ok).toBe(works);
      expect(Boolean(await who(b))).toBe(works);
    }
  });

  it("limits emails and keeps other routes shut", async () => {
    const b = browser();
    const send = () => b.call("email-otp/send-verification-otp", { email: "many@example.com", type: "sign-in" });
    const codes: number[] = [];
    for (let i = 0; i < 4; i++) codes.push((await send()).status);
    expect(codes).toEqual([200, 200, 200, 429]);
    for (let i = 0; i < 7; i++) {
      await engine.exec('delete from "rateLimit"');
      expect((await send()).status).toBe(200);
    }
    await engine.exec('delete from "rateLimit"');
    expect((await send()).status).toBe(429);
    for (const path of ["sign-up/email", "email-otp/reset-password", "two-factor/get-totp-uri", "two-factor/generate-backup-codes", "update-user", "sign-in/social/../../update-user"])
      expect((await b.call(path, {})).status).toBe(404);
  });

  it("keeps no address, browser details or plain codes", async () => {
    await firstStep(browser(), "private@example.com");
    const { rows } = await engine.query<Record<string, unknown>>('select "ipAddress", "userAgent" from session');
    expect(rows.every((row) => row.ipAddress === null && row.userAgent === null)).toBe(true);
    letters.length = 0;
    await browser().call("email-otp/send-verification-otp", { email: "private@example.com", type: "sign-in" });
    const otp = letters.join("").match(/Your code is (\d{6})/)![1]!;
    expect(JSON.stringify((await engine.query("select * from verification")).rows)).not.toContain(otp);
  });

  it("changes phones only soon after signing in, and signs out other devices", async () => {
    const { b, backupCodes } = await join("phone@example.com");
    const other = browser();
    await firstStep(other, "phone@example.com");
    await other.call("two-factor/verify-backup-code", { code: backupCodes[0] });
    await engine.exec(`update session set "createdAt" = now() - interval '1 hour'`);
    expect((await b.call("two-factor/disable", {})).status).toBe(403);
    expect((await b.call("delete-user", {})).ok).toBe(false);
    await engine.exec(`update session set "createdAt" = now()`);
    expect((await b.call("two-factor/disable", {})).status).toBe(200);
    expect(await who(b)).toMatchObject({ ready: false });
    expect(await who(other)).toBeNull();
  });
});

describe("saved lists", () => {
  it("are private to their owner, and go when the account goes", async () => {
    const { getList, allLists } = await import("@/lib/lists");
    const { b: mine } = await join("mine@example.com");
    const { b: theirs } = await join("theirs@example.com");
    const { id } = (await (await lists(mine, "POST", undefined, LIST)).json()) as { id: string };
    const me = (await who(mine))!.id;
    const them = (await who(theirs))!.id;

    expect(await getList(them, id)).toBeNull();
    expect((await lists(theirs, "PUT", id, { data: LIST.data })).status).toBe(404);
    expect((await lists(theirs, "DELETE", id)).status).toBe(404);
    expect((await lists(theirs, "DELETE")).status).toBe(200);
    expect(await allLists(me)).toMatchObject([{ id, name: "page.png", rows: 1 }]);
    expect(await allLists(them)).toEqual([]);

    const changed = structuredClone(LIST.data);
    changed.tables[0]!.rows[0]!.cells[0] = "NEW";
    expect((await lists(mine, "PUT", id, { data: changed })).status).toBe(200);
    expect((await getList(me, id))!.data).toEqual(changed);

    expect((await lists(mine, "POST", undefined, LIST, { origin: "https://evil.example" })).status).toBe(403);
    expect((await lists(mine, "DELETE", "not-an-id")).status).toBe(404);
    expect((await lists(mine, "POST", undefined, { name: "x", data: { tables: [] } })).status).toBe(400);
    expect((await lists(mine, "POST", undefined, { ...LIST, name: "x".repeat(600_000) })).status).toBe(413);

    // Anything extra, such as an image, is dropped before saving.
    const extra = (await (await lists(mine, "POST", undefined, { name: "x", data: { ...LIST.data, image: "data:image/png" } })).json()) as { id: string };
    expect(await getList(me, extra.id)).not.toHaveProperty("data.image");

    expect((await mine.call("delete-user", {})).status).toBe(200);
    expect((await engine.query("select * from parts_list")).rows).toEqual([]);
    expect(await who(mine)).toBeNull();
  });
});
