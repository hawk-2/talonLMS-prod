/** The hawk's colorings. The images are made ahead of time and sit in /hawk. */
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

/** Reads a file of WebP images laid end to end. Each one's header gives its length. */
export async function readFrames(url: string): Promise<ImageBitmap[]> {
  const reply = await fetch(url);
  if (!reply.ok) throw new Error(`${url} didn't load.`);
  const file = await reply.arrayBuffer();
  const view = new DataView(file);
  const images: Promise<ImageBitmap>[] = [];
  for (let at = 0; at + 12 < file.byteLength;) {
    const size = view.getUint32(at + 4, true) + 8;
    images.push(createImageBitmap(new Blob([file.slice(at, at + size)], { type: "image/webp" })));
    at += size;
  }
  return Promise.all(images);
}
export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
