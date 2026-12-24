// Reads another site from the hosted copy of Talon. The request goes through the same relay as the
// sign-in and is encrypted here, so the relay only learns which server it's for.

export interface Reply {
  status: number;
  headers: Headers;
  body: ReadableStream<Uint8Array> | null;
}
/** One GET. It never follows a redirect, so each caller decides where the next one may go. */
export type Send = (
  url: string,
  headers: [string, string][],
  signal: AbortSignal,
) => Promise<Reply>;

let starting: Promise<void> = Promise.resolve();

/** `missing` is what the student reads when this copy of Talon was put online without a relay. */
export async function openRelay(missing: string): Promise<Send> {
  const config = await fetch("/signin/config.json", { signal: AbortSignal.timeout(5000) });
  const { relay } = (await config.json()) as { relay?: string };
  if (!relay) throw new Error(missing);
  const { default: Epoxy } = await import("@mercuryworkshop/epoxy-transport");
  const transport = new Epoxy({ wisp: relay });
  // Two first starts at once would each load the engine and break the other's, so they queue.
  const start = starting.then(() => transport.init());
  starting = start.catch(() => {});
  await start;
  return async (url, headers, signal) => {
    const late = new Promise<never>((_, reject) =>
      signal.addEventListener("abort", () => reject(new Error("Too slow")), { once: true }),
    );
    const reply = await Promise.race([
      transport.request(new URL(url), "GET", null, headers, signal),
      late,
    ]);
    return {
      status: reply.status,
      headers: new Headers(reply.headers as [string, string][]),
      body: reply.body as ReadableStream<Uint8Array> | null,
    };
  };
}
