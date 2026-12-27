import type { Source } from "../../web/src/core/records/index.ts";

/** Enough for three questions. A whole article can run past what a quiz request may hold. */
const MAX_TEXT = 8000;

/**
 * Wikipedia's plain text loses powers, roots and fraction bars, so b² reads as b2. A quiz can't
 * quote that, so paragraphs with formulas are left out. Word joiners mark formulas inside a line.
 */
const FORMULA = /[\u2060=√]|×\s*10[\d−-]/;

/** The article's opening paragraphs, without formulas or headings, cut between paragraphs. */
export function openingText(extract: string): string {
  let text = "";
  for (const line of extract.split("\n")) {
    const paragraph = line.trim();
    if (!paragraph || FORMULA.test(paragraph)) continue;
    if (text && text.length + paragraph.length > MAX_TEXT) break;
    text += `${text && "\n"}${paragraph.slice(0, MAX_TEXT)}`;
  }
  return text;
}

/** Wikipedia asks a busy address to wait, usually under 30 seconds. Nobody is watching this load. */
const MAX_WAIT_SECONDS = 35;

/** The caller chooses the matching article title; never send student information in it. */
export async function wikipediaSource(
  assignmentId: string,
  title: string,
  fetchFn: typeof fetch = fetch,
  sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms)),
): Promise<Source | undefined> {
  const url = new URL("https://en.wikipedia.org/w/api.php");
  url.search = new URLSearchParams({
    action: "query",
    prop: "extracts|info|pageprops",
    ppprop: "disambiguation",
    inprop: "url",
    explaintext: "1",
    redirects: "1",
    format: "json",
    formatversion: "2",
    titles: title,
  }).toString();
  try {
    const get = () =>
      fetchFn(url, {
        headers: { "User-Agent": "Talon learning app (educational source lookup)" },
        signal: AbortSignal.timeout(5000),
      });
    let response = await get();
    if (response.status === 429) {
      const seconds = Number(response.headers.get("retry-after"));
      if (!(seconds > 0 && seconds <= MAX_WAIT_SECONDS)) return undefined;
      await sleep((seconds + 1) * 1000);
      response = await get();
    }
    if (!response.ok) return undefined;
    const data: unknown = await response.json();
    if (!data || typeof data !== "object") return undefined;
    const pages = (data as { query?: { pages?: unknown } }).query?.pages;
    if (!Array.isArray(pages) || pages.length !== 1) return undefined;
    const page = pages[0] as Record<string, unknown>;
    // A page that only lists meanings of a word isn't about any of them.
    if (page.pageprops) return undefined;
    if (
      typeof page.extract !== "string" ||
      !page.extract.trim() ||
      typeof page.fullurl !== "string" ||
      !page.fullurl.startsWith("https://en.wikipedia.org/wiki/") ||
      typeof page.title !== "string"
    )
      return undefined;
    return {
      id: `wikipedia:${assignmentId}:${page.title}`,
      assignmentId,
      kind: "wikipedia",
      link: page.fullurl,
      credit: `${page.title}, Wikipedia contributors, CC BY-SA`,
      text: openingText(page.extract),
    };
  } catch {
    return undefined;
  }
}
