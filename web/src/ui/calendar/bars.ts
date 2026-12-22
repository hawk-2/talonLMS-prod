/** The bars that set a block's length: small steps for short times, larger ones for long times. */
const STOPS = [
  5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 75, 90, 105, 120, 150, 180, 210, 240,
] as const;

/** Every length that has a bar. `max` is the longest the block can be. */
export const stopsUpTo = (max: number): number[] => {
  const stops = STOPS.filter((minutes) => minutes <= max);
  return stops.length ? stops : [5];
};

/** Where a length sits along the bars. A length between two bars sits between them. */
export function positionOf(minutes: number, stops: readonly number[]): number {
  const next = stops.findIndex((stop) => stop >= minutes);
  if (next < 0) return stops.length - 1;
  if (next === 0) return 0;
  const from = stops[next - 1]!;
  return next - 1 + (minutes - from) / (stops[next]! - from);
}

/** The bar position under a pointer, held inside the row. */
export const positionAt = (x: number, left: number, width: number, count: number) =>
  Math.min(count - 1, Math.max(0, ((x - left) / width) * count - 0.5));

/** How tall a bar is, from 0 to 1. It falls away smoothly on both sides of the finger. */
export const barHeight = (index: number, position: number) =>
  0.28 + 0.72 * Math.exp(-((index - position) ** 2) / 5);

export const barLabel = (minutes: number) =>
  minutes === 5 || minutes === 30
    ? String(minutes)
    : minutes === 60 || minutes === 120 || minutes === 240
      ? `${minutes / 60}h`
      : "";
