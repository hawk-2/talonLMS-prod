export const zone = "America/New_York";
export const iso = (n: number) => new Date(n).toISOString();
export const format = (s: string | Date) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(s));
/** The day, such as Sunday, December 20. */
export const today = (d: Date) =>
  new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(d);
/** The time alone, such as 9:20 PM. */
export const clock = (s: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: zone, timeStyle: "short" }).format(new Date(s));
export const parts = (date: Date) =>
  Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
export function localInstant(value: string): string {
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)$/.exec(value);
  if (!m) throw new RangeError("Enter a date and time.");
  const desired = Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!, +m[4]!, +m[5]!);
  let t = desired;
  for (let i = 0; i < 3; i++) {
    const p = parts(new Date(t));
    t += desired - Date.UTC(+p.year!, +p.month! - 1, +p.day!, +p.hour!, +p.minute!);
  }
  const p = parts(new Date(t));
  if (`${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}` !== value)
    throw new RangeError("That time doesn't exist on that day.");
  return iso(t);
}
export const localValue = (d: Date) => {
  const p = parts(d);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
};
/** The next time the clock reads "HH:MM". The current minute counts as now. */
export function nextTime(value: string, now: Date): string {
  const today = localInstant(`${localValue(now).slice(0, 10)}T${value}`);
  if (Date.parse(today) > now.getTime() - 60_000) return today;
  return localInstant(
    `${localValue(new Date(now.getTime() + 24 * 60 * 60_000)).slice(0, 10)}T${value}`,
  );
}
