/** Read the events that a server sends as one JSON object per line. */
export async function* readLines<T>(response: Response, fallback: string): AsyncGenerator<T> {
  if (!response.ok || !response.body) {
    const reply = (await response.json().catch(() => null)) as { message?: string } | null;
    throw new Error(reply?.message ?? fallback);
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buffer += value;
    const lines = buffer.split("\n");
    buffer = lines.pop()!;
    for (const line of lines) yield JSON.parse(line) as T;
  }
}
