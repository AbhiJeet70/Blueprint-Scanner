import { beforeCutoff, fail, isOwnPage, refundFaults, streamLines } from "@/lib/http";
import { MAX_UPLOAD_BYTES, prepareImage } from "@/lib/image";
import { useOne } from "@/lib/limit";
import { isLive, openRouterModels } from "@/lib/model";
import { readOnce } from "@/lib/once";
import { run } from "@/lib/run";
import { MAX_NEED } from "@/lib/types";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request) {
  if (!isOwnPage(request)) return fail(403, "Please use this from the app's own page.");
  if (!isLive()) return fail(503, "Live reading is switched off. Please open the saved sample.");
  if (Number(request.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES + 10_000)
    return fail(413, "The image must be smaller than 4 MB.");

  let image: Buffer;
  let need: string;
  try {
    const form = await request.formData();
    need = String(form.get("need") ?? "").replace(/\s+/g, " ").trim();
    if (need.length > MAX_NEED) return fail(400, `Please use at most ${MAX_NEED} characters to say what you need.`);
    const file = form.get("image");
    if (!(file instanceof File)) return fail(400, "Please choose an image.");
    image = await prepareImage(Buffer.from(await file.arrayBuffer()));
  } catch (error) {
    const known = error instanceof Error && /image/i.test(error.message);
    return fail(400, known ? (error as Error).message : "The upload could not be read.");
  }

  // Counted only once the image is known to be good.
  const { refused, giveBack } = await useOne(request, "scan");
  if (refused) return fail(429, refused);

  const models = openRouterModels(beforeCutoff(request));
  // Only for scripts/measure-agent.ts, on a developer's own computer.
  if (process.env.NODE_ENV === "development" && request.headers.get("x-read") === "once")
    return streamLines(readOnce(image, models));
  return streamLines(refundFaults(run(image, models, need), request, giveBack));
}
