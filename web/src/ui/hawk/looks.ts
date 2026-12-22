/** The hawk's colorings. painter.ts has their colors, and /hawk has a picture of each. */
export const LOOKS = [
  ["redtail", "Red-tail"],
  ["snow", "Snow"],
  ["slate", "Slate"],
  ["midnight", "Midnight"],
  ["golden", "Golden"],
  ["lagoon", "Lagoon"],
  ["violet", "Violet"],
  ["rose", "Rose"],
] as const;
export type Look = (typeof LOOKS)[number][0];

const KEY = "talon-hawk";
export const isLook = (v: unknown): v is Look => LOOKS.some(([id]) => id === v);
export const picture = (look: unknown) => `/hawk/${isLook(look) ? look : "redtail"}.webp`;

export function saveLook(look: Look) {
  try {
    localStorage.setItem(KEY, look);
  } catch {
    /* The color lasts until this page closes. */
  }
}
/** A student starts with a random color, so hawks in Flock differ before anyone picks. */
export function openLook(live: boolean): Look {
  try {
    const saved = localStorage.getItem(KEY);
    if (isLook(saved)) return saved;
  } catch {
    /* Private browsing. */
  }
  if (!live) return "redtail";
  const look = LOOKS[Math.floor(Math.random() * LOOKS.length)]![0];
  saveLook(look);
  return look;
}

/** Matches the wide layouts in styles.ts and connect.styles.ts. */
export const wideScreen = matchMedia("(min-width: 900px)");
export const wide = () => wideScreen.matches;
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
