import type { z } from "zod";
import { fail, isOwnPage } from "./http.ts";
import { MAX_LIST_BYTES } from "./lists.ts";
import { memberId } from "./member.ts";

/** The signed-in person, or the reply that refuses the request. */
export async function owner(request: Request): Promise<string | Response> {
  if (!isOwnPage(request)) return fail(403, "Please use this from the app's own page.");
  return (await memberId(request.headers)) ?? fail(401, "Please sign in first.");
}

export async function readBody<T>(request: Request, shape: z.ZodType<T>): Promise<T | Response> {
  const body = await request.text();
  if (Buffer.byteLength(body) > MAX_LIST_BYTES) return fail(413, "This list is too big to save.");
  try {
    return shape.parse(JSON.parse(body));
  } catch {
    return fail(400, "This list could not be saved.");
  }
}
