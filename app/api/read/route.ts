import { MAX_UPLOAD_BYTES, prepareImage } from "@/lib/image";
import { isLive, openRouterModels } from "@/lib/model";
import { run } from "@/lib/run";

export const runtime = "nodejs";
export const maxDuration = 300;

const fail = (status: number, message: string) => Response.json({ message }, { status });

export async function POST(request: Request) {
  // Browsers always send Origin on a POST, so this stops other sites using the free quota.
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !URL.canParse(origin) || new URL(origin).host !== host)
    return fail(403, "Please use this from the app's own page.");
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

  const encoder = new TextEncoder();
  const events = run(image, openRouterModels(request.signal));
  const body = new ReadableStream({
    async pull(controller) {
      const { value, done } = await events.next();
      if (done) controller.close();
      else controller.enqueue(encoder.encode(JSON.stringify(value) + "\n"));
    },
    async cancel() {
      await events.return(undefined);
    },
  });
  return new Response(body, {
    headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" },
  });
}
