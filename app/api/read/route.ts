import { beforeCutoff, fail, isOwnPage, streamLines } from "@/lib/http";
import { MAX_UPLOAD_BYTES, prepareImage } from "@/lib/image";
import { useOne } from "@/lib/limit";
import { isLive, openRouterModels } from "@/lib/model";
import { readOnce } from "@/lib/once";
import { run } from "@/lib/run";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request) {
  if (!isOwnPage(request)) return fail(403, "Please use this from the app's own page.");
  if (!isLive()) return fail(503, "Live reading is switched off. Please open the saved sample.");
  if (Number(request.headers.get("content-length") ?? 0) > MAX_UPLOAD_BYTES + 10_000)
    return fail(413, "The image must be smaller than 4 MB.");

  let image: Buffer;
  try {
    const file = (await request.formData()).get("image");
    if (!(file instanceof File)) return fail(400, "Please choose an image.");
    image = await prepareImage(Buffer.from(await file.arrayBuffer()));
  } catch (error) {
    const known = error instanceof Error && /image/i.test(error.message);
    return fail(400, known ? (error as Error).message : "The upload could not be read.");
  }

  // Counted only once the image is known to be good.
  const used = await useOne(request, "scan");
  if (used) return fail(429, used);

  const models = openRouterModels(beforeCutoff(request));
  // Only for scripts/measure-agent.ts, on a developer's own computer.
  if (process.env.NODE_ENV === "development" && request.headers.get("x-read") === "once")
    return streamLines(readOnce(image, models));
  return streamLines(run(image, models));
}
