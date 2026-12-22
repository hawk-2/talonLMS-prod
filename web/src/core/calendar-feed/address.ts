/** Reading a calendar from its private link. Shared by the website and the helper. */
/** Marks busy times that came from the linked calendar, so the next read can replace them. */
export const FEED_ID = "cal-";
const MAX_BYTES = 5 * 1024 * 1024;

/** Only Google's and Apple's calendar links are read, so a pasted link can't send Talon elsewhere. */
export function feedAddress(text: string): string | undefined {
  try {
    const url = new URL(text.trim().replace(/^webcals?:/i, "https:"));
    if (url.protocol !== "https:" || url.username || url.password || url.port) return undefined;
    const google =
      ["calendar.google.com", "www.google.com"].includes(url.hostname) &&
      /^\/calendar\/ical\/.+\.ics$/.test(url.pathname);
    const apple = url.hostname.endsWith(".icloud.com") && url.pathname.startsWith("/published/");
    return google || apple ? url.href : undefined;
  } catch {
    return undefined;
  }
}

export type GetPage = (url: string, signal: AbortSignal) => Promise<Response>;

/** Follows a few redirects itself, because each one has to stay on an allowed address. */
export async function readFeed(address: string, get: GetPage): Promise<string> {
  const signal = AbortSignal.timeout(20_000);
  let url = feedAddress(address);
  for (let hop = 0; url && hop < 4; hop++) {
    const reply = await get(url, signal);
    if (reply.status >= 300 && reply.status < 400) {
      await reply.body?.cancel();
      url = feedAddress(new URL(reply.headers.get("location") ?? "", url).href);
      continue;
    }
    if (reply.status !== 200) throw new Error("That calendar link doesn't work any more.");
    const text = await limited(reply);
    if (!/^\uFEFF?\s*BEGIN:VCALENDAR/i.test(text)) throw new Error("That link isn't a calendar.");
    return text;
  }
  throw new Error("That calendar link leads somewhere else.");
}

async function limited(reply: Response): Promise<string> {
  const reader = reply.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let text = "";
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.length;
    if (size > MAX_BYTES) {
      await reader.cancel();
      throw new Error("That calendar is too big for Talon to read.");
    }
    text += decoder.decode(value, { stream: true });
  }
}
