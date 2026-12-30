export const fail = (status: number, message: string) => Response.json({ message }, { status });

/** Browsers always send Origin on a POST, so this stops other sites using the free quota. */
export function isOwnPage(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  return Boolean(origin && URL.canParse(origin) && new URL(origin).host === host);
}

/** Stops a little before the host would, so that work already done can still be sent. */
export const beforeCutoff = (request: Request) => AbortSignal.any([request.signal, AbortSignal.timeout(280_000)]);

/** Send events to the page as they happen, one JSON object per line. */
export function streamLines(events: AsyncGenerator<unknown>): Response {
  const encoder = new TextEncoder();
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
