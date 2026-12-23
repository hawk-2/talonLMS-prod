import { describe, expect, test } from "bun:test";
import { talonTheme } from "../../../vendor/alula/talon.ts";
import { cityColors } from "./backdrop.ts";
import { LAYERS, litWindows } from "./city.ts";
import {
  DAY_TEXT,
  SUNRISE_MINUTE,
  contrast,
  isDaylight,
  mixHex,
  skyAt,
  starPaths,
  veilFor,
  wrapMinute,
} from "./sky.ts";

describe("sky", () => {
  test("is bright at noon and dark with stars at midnight", () => {
    const noon = skyAt(12 * 60);
    expect(noon.night).toBe(0);
    expect(noon.sun).not.toBeNull();
    expect(noon.moon).toBeNull();
    const midnight = skyAt(0);
    expect(midnight.night).toBe(1);
    expect(midnight.sun).toBeNull();
    expect(midnight.moon).not.toBeNull();
  });
  test("stars come in over the ninety minutes after sunset", () => {
    expect(skyAt(16 * 60 + 30).night).toBe(0);
    expect(skyAt(16 * 60 + 75).night).toBeCloseTo(0.5, 5);
    expect(skyAt(18 * 60).night).toBe(1);
  });
  test("folds any minute into one day", () => {
    expect(wrapMinute(-1)).toBe(1439);
    expect(wrapMinute(1440)).toBe(0);
    expect(skyAt(1500)).toEqual(skyAt(60));
  });
  test("a veil is only needed at dawn and dusk, when cream text meets a bright sky", () => {
    expect(veilFor(0)).toBe(0);
    expect(veilFor(12 * 60)).toBe(0);
    expect(veilFor(16 * 60 + 20)).toBeGreaterThan(0);
    expect(veilFor(16 * 60 + 20)).toBeLessThanOrEqual(1);
  });
  test("mixHex blends and leaves non-hex input alone", () => {
    expect(mixHex("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(mixHex("rgb(0,0,0)", "#ffffff", 0.5)).toBe("rgb(0,0,0)");
  });
  test("star paths are stable", () => {
    expect(starPaths()).toEqual(starPaths());
    expect(starPaths(100, 100, 10)[0].length + starPaths(100, 100, 10)[1].length).toBeGreaterThan(
      0,
    );
  });
});

describe("city", () => {
  test("windows are dark by day and lit in the evening", () => {
    const far = LAYERS[0]!;
    expect(litWindows(far.buildings, 12 * 60, 1).every((d) => d === "")).toBe(true);
    expect(litWindows(far.buildings, 21 * 60, 1).some((d) => d !== "")).toBe(true);
  });
});

describe("daylight", () => {
  const day = [...Array(1440).keys()].filter(isDaylight);

  test("is one stretch from just after sunrise to about four", () => {
    expect(day.length).toBe(day.at(-1)! - day[0]! + 1);
    expect(day[0]).toBeGreaterThan(SUNRISE_MINUTE);
    expect(day[0]).toBeLessThan(SUNRISE_MINUTE + 15);
    expect(day.at(-1)).toBeGreaterThan(15 * 60 + 30);
    expect(day.at(-1)).toBeLessThan(16 * 60);
  });

  test("text reads over the sky at every minute", () => {
    for (let minute = 0; minute < 1440; minute++) {
      const sky = skyAt(minute);
      if (isDaylight(minute)) {
        expect(veilFor(minute)).toBe(0);
        const behind = [sky.top, sky.middle, sky.bottom, ...cityColors(sky, true)];
        for (const color of Object.values(DAY_TEXT))
          for (const under of behind.slice(0, 3))
            expect(contrast(color, under)).toBeGreaterThanOrEqual(4.5);
        // The skylines sit low, under the large and the strongest text.
        for (const under of behind.slice(3))
          expect(contrast(DAY_TEXT.ink, under)).toBeGreaterThanOrEqual(4.5);
      } else {
        const veiled = mixHex(sky.middle, "#0b1428", veilFor(minute));
        expect(contrast("#f5efe3", veiled)).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  test("the day colors are the ones the page uses", () => {
    for (const [name, color] of Object.entries(DAY_TEXT))
      expect(talonTheme.cssText).toContain(`--sky-${name}: ${color};`);
  });
});
