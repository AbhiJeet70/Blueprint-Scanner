import { z } from "zod";
import { ask } from "@/lib/ask";
import { beforeCutoff, fail, isOwnPage, refundFaults, streamLines } from "@/lib/http";
import { manualSearch, searchPlace } from "@/lib/library";
import { useOne } from "@/lib/limit";
import { MANUALS } from "@/lib/manuals";
import { isLive, openRouterModels } from "@/lib/model";

export const runtime = "nodejs";
export const maxDuration = 300;

const body = z.object({
  question: z.string().trim().min(3).max(300),
  manual: z.enum(MANUALS.map((manual) => manual.id)).nullable(),
});

export async function POST(request: Request) {
  if (!isOwnPage(request)) return fail(403, "Please use this from the app's own page.");
  if (!searchPlace()) return fail(503, "The manuals are not connected yet.");
  const input = body.safeParse(await request.json().catch(() => null));
  if (!input.success) return fail(400, "Please ask a question of 3 to 300 characters.");
  const { question, manual } = input.data;
  const { refused, giveBack } = await useOne(request, "question");
  if (refused) return fail(429, refused);
  const write = isLive() ? openRouterModels(beforeCutoff(request)).read : null;
  return streamLines(refundFaults(ask(question, manual, manualSearch(), write), request, giveBack));
}
