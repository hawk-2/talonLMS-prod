import type { TalonHawk } from "../hawk/hawk.ts";
import { wide } from "../hawk/looks.ts";

const FLIGHT_MS = 1600;
/** On a phone the two pages share an edge, so they move as one. */
const PUSH = { duration: 400, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" };
const TURN = "cubic-bezier(0.45, 0, 0.2, 1)";

export interface Crossing {
  /** Call it once the new page is drawn. False when that page has no hawk to fly there. */
  arrive(): boolean;
}

/** A copy of what's leaving, held where it was. Nobody can press it, and it's gone when it's out of sight. */
function copyOf(el: HTMLElement, within?: DOMRect): HTMLElement {
  const box = el.getBoundingClientRect();
  const copy = el.cloneNode(true) as HTMLElement;
  copy.inert = true;
  copy.setAttribute("aria-hidden", "true");
  copy.style.cssText += `;position:${within ? "absolute" : "fixed"};left:${box.left - (within?.left ?? 0)}px;top:${box.top - (within?.top ?? 0)}px;right:auto;bottom:auto;width:${box.width}px;height:${box.height}px;min-height:0;max-height:none;margin:0;pointer-events:none`;
  return copy;
}

/**
 * The page and the hawk trade sides. The page leaves the way the hawk came from and the next one comes in
 * past the other edge, while the hawk takes off, the city moves by, and it lands on another building.
 * Call it before the change is drawn. The new page is there to use from the start.
 */
export function leaveSide(root: ParentNode | undefined, toLeft: boolean): Crossing | undefined {
  const app = root?.querySelector<HTMLElement>(".app");
  const hawk = root?.querySelector<TalonHawk>(".band talon-hawk");
  const perch = root?.querySelector<HTMLElement>(".band .perch");
  if (!app || !hawk || !perch || (app.dataset.side === "left") === toLeft) return undefined;
  const band = app.querySelector<HTMLElement>(".band")!;
  const from = hawk.getBoundingClientRect();
  const page = copyOf(app.querySelector("main")!);
  const building = copyOf(perch, band.getBoundingClientRect());
  /** 1 when the hawk goes right and the page comes in from the left. */
  const way = toLeft ? 1 : -1;
  const slide = (el: Element, from: number, to: number, options: KeyframeAnimationOptions) =>
    el.animate(
      [{ transform: `translateX(${from}px)` }, { transform: `translateX(${to}px)` }],
      options,
    );
  return {
    arrive() {
      const [next, main] = [
        app.querySelector<TalonHawk>(".band talon-hawk"),
        app.querySelector("main"),
      ];
      const roof = app.querySelector(".band .perch");
      if (!next || !main || !roof || !next.getBoundingClientRect().width) return false;
      next.crossFrom(from, FLIGHT_MS);

      app.append(page);
      roof.before(building);
      const gone = [
        slide(page, 0, way * innerWidth, wide() ? { duration: 340, easing: "ease-in" } : PUSH),
        slide(building, 0, -way * innerWidth, { duration: FLIGHT_MS, easing: TURN }),
      ];
      gone.forEach((move, i) => {
        const copy = [page, building][i]!;
        move.finished.catch(() => {}).then(() => copy.remove());
      });
      slide(roof, way * innerWidth, 0, { duration: FLIGHT_MS - 120, easing: TURN });
      const city = app.querySelector(".band .skyline");
      const drift = (city?.getBoundingClientRect().width ?? 0) * 0.2;
      if (city)
        city.animate(
          toLeft
            ? [{ transform: "none" }, { transform: `translateX(${-drift}px)` }]
            : [{ transform: `translateX(${-drift}px)` }, { transform: "none" }],
          { duration: FLIGHT_MS, easing: TURN },
        );
      if (wide()) main.scrollTop = 0;
      if (wide())
        slide(main, -way * innerWidth * 0.6, 0, {
          duration: 460,
          easing: "cubic-bezier(0.2, 0.7, 0.2, 1)",
        });
      else slide(main, -way * innerWidth, 0, PUSH);
      return true;
    },
  };
}
