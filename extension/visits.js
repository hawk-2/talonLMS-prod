export const STARTING_SITES = [
  "youtube.com",
  "instagram.com",
  "tiktok.com",
  "reddit.com",
  "x.com",
  "twitch.tv",
  "netflix.com",
  "discord.com",
];

export function parseSite(input) {
  if (typeof input !== "string" || !input.trim()) return null;
  try {
    const value = input.trim();
    if (/\s|\\/.test(value)) return null;
    const address = value.match(/^(?:https?:\/\/)?([^/?#]+)(?:[/?#]|$)/i);
    if (!address || !/^[^:@%]+$/.test(address[1])) return null;
    const url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password || url.port)
      return null;
    // A listed site covers its subdomains, so "www." would only make a second entry.
    const host = url.hostname
      .toLowerCase()
      .replace(/\.$/, "")
      .replace(/^www\.(?=.*\.)/, "");
    if (
      host.length > 253 ||
      !host.includes(".") ||
      /^\d+(?:\.\d+){3}$/.test(host) ||
      !host.split(".").every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label))
    )
      return null;
    return host;
  } catch {
    return null;
  }
}

export function matchesSite(url, sites) {
  try {
    const parsed = new URL(url);
    if (!["http:", "https:"].includes(parsed.protocol)) return false;
    const host = parsed.hostname.toLowerCase().replace(/\.$/, "");
    return sites.some((site) => host === site || host.endsWith(`.${site}`));
  } catch {
    return false;
  }
}

const MOST_TITLES = 6;
// Six of these fit in the box Talon shows on a narrow screen.
const TITLE_LIMIT = 70;

/** Adds a page's title to the visit's list. The latest ones are kept. */
export function addTitle(titles, value) {
  if (typeof value !== "string") return titles;
  const title = value
    .replace(/[\u0000-\u001f\u007f<>]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    // Sites put a count of new notifications first, which changes without a new page.
    .replace(/^\(\d+\+?\) /, "")
    .slice(0, TITLE_LIMIT)
    .trim();
  if (!title) return titles;
  return [...titles.filter((entry) => entry !== title), title].slice(-MOST_TITLES);
}

// The caller persists the returned state after every event.
export function updateVisit(state, { now, block, listed, title }) {
  const next = structuredClone(state ?? { active: null, visits: [], lastSeen: null });
  const finish = (end) => {
    if (!next.active) return;
    const duration = end - next.active.start;
    if (duration >= 120000)
      next.visits.push({
        id: next.active.id,
        start: next.active.start,
        minutes: Math.max(2, Math.round(duration / 60000)),
        blockId: next.active.blockId,
        ...(next.active.titles?.length ? { titles: next.active.titles } : {}),
      });
    next.active = null;
  };
  if (next.active && next.lastSeen !== null && now - next.lastSeen > 180000)
    finish(Math.min(next.lastSeen, next.active.blockEnd));
  if (next.active && block?.id === next.active.blockId)
    next.active.blockEnd = Math.min(next.active.blockEnd, block.end);
  if (
    next.active &&
    (!block || block.id !== next.active.blockId || !listed || now >= next.active.blockEnd)
  )
    finish(Math.min(now, next.active.blockEnd));
  if (!next.active && block && listed && now < block.end) {
    next.active = { id: crypto.randomUUID(), start: now, blockId: block.id, blockEnd: block.end };
  }
  if (next.active && block && block.id === next.active.blockId) next.active.blockEnd = block.end;
  if (next.active && title) next.active.titles = addTitle(next.active.titles ?? [], title);
  next.lastSeen = next.active ? now : null;
  return next;
}
