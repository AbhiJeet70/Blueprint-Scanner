import { findPart } from "@/lib/find-part";
import { fail } from "@/lib/http";
import { loadPassages } from "@/lib/pages";

export const runtime = "nodejs";

/** Pages in the manuals that list a part number. It reads public data and calls no AI, so it has no daily limit. */
export function GET(request: Request) {
  const number = new URL(request.url).searchParams.get("number")?.trim() ?? "";
  if (!number || number.length > 60) return fail(400, "Please send one part number.");
  return Response.json(findPart(number, loadPassages()));
}
