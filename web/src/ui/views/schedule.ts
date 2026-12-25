import { html, svg, type TemplateResult } from "lit";
import type { TalonApp } from "../main.ts";
import type { Block } from "../../core/records/index.ts";
import { kindOfAssignment } from "../../core/estimates/kinds.ts";
import { NIGHT_COLORS, courseColor, courseOrder } from "../calendar/index.ts";
import { googleLink } from "../../core/calendar-file/index.ts";
import { wide } from "../hawk/looks.ts";
import { onApple } from "../install.ts";
import { clock } from "../time.ts";
import { title } from "./shared.ts";

const icon = (body: TemplateResult<2>) =>
  svg`<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${body}</svg>`;

const pencil = svg`<path d="M4 20l1-4.5L16.5 4a2 2 0 0 1 3 3L8 18.8zM14 6.5l3 3"/>`;
const WORK: Record<string, TemplateResult<2>> = {
  reading: svg`<path d="M3 5.5c3-1 6-1 9 1v13c-3-2-6-2-9-1zM21 5.5c-3-1-6-1-9 1v13c3-2 6-2 9-1z"/>`,
  "problem set": svg`<path d="M7 4v6M4 7h6M14 7h6M5 15l4 4M9 15l-4 4M14 15h6M14 19h6"/>`,
  "lab report": svg`<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 15h9"/>`,
  review: svg`<path d="M20 12a8 8 0 1 1-2.5-5.8M20 3v4.5h-4.5"/>`,
};
const STATE: Record<Block["state"], { label: string; icon?: TemplateResult<2> }> = {
  planned: { label: "planned" },
  running: { label: "now", icon: svg`<path d="M8 5l11 7-11 7z" fill="currentColor"/>` },
  done: { label: "done", icon: svg`<path d="M5 12.5l4.5 4.5L19 7.5"/>` },
  moved: { label: "moved", icon: svg`<path d="M4 12h15M13 6l6 6-6 6"/>` },
  unconfirmed: {
    label: "ended, not marked done",
    icon: svg`<path d="M9 9a3 3 0 1 1 4 2.8c-.7.3-1 .8-1 1.7M12 17.5v.1"/>`,
  },
};

/**
 * Sets the schedule beside the timer as tightly as the window needs, so it never has to scroll.
 * One line per title comes first. Then blocks already finished make way for the ones still to come.
 */
export function fitSchedule(root: ParentNode) {
  const plan = root.querySelector<HTMLElement>(".flight-scene .plan");
  const column = plan?.closest(".after");
  if (!plan || !column) return;
  delete plan.dataset.fit;
  if (!wide()) return;
  const dock = root.querySelector(".flight-scene .dock-primary");
  const floor = (dock?.getBoundingClientRect().top ?? innerHeight) - 8;
  for (const fit of ["lines", "left"]) {
    if (column.getBoundingClientRect().bottom + scrollY <= floor) return;
    plan.dataset.fit = fit;
  }
}

/** When a block runs. A finished one shows when it was worked on, so it can't overlap the next. */
function hours(app: TalonApp, b: Block): { start: string; end: string } {
  const worked =
    app.live && b.state === "done"
      ? app.runner?.intervals.filter((i) => i.blockId === b.id && !i.credited)
      : undefined;
  return worked?.length ? { start: worked[0]!.start, end: worked.at(-1)!.end } : b;
}

/** Tonight's blocks in time order. Each has its class color and an icon for the kind of work. */
export function scheduleView(app: TalonApp): TemplateResult {
  const { assignments } = app.state;
  const order = courseOrder(assignments.map((a) => a.course));
  const blocks = (app.runner?.flight.blocks ?? [])
    .map((b) => ({ b, ...hours(app, b) }))
    .sort((x, y) => Date.parse(x.start) - Date.parse(y.start));
  return html`<ul class="schedule">
    ${blocks.map(({ b, start, end }) => {
      const work = assignments.find((a) => a.id === b.assignmentId);
      const kind = b.kind === "review" || !work ? "review" : kindOfAssignment(work);
      const state = STATE[b.state];
      return html`<li data-state=${b.state}>
        <span
          class="tile"
          style=${`background:${work ? courseColor(work.course, order, NIGHT_COLORS) : NIGHT_COLORS[4]}`}
          >${icon(WORK[kind] ?? pencil)}</span
        >
        <span class="what" title=${title(b, assignments)}
          >${title(b, assignments)}<span class="sr-only">,</span></span
        >
        <span class="when">${clock(start)} – ${clock(end)}</span>
        ${
          app.live && !onApple() && b.state === "planned"
            ? html`<a
                class="add"
                target="_blank"
                rel="noopener"
                href=${googleLink({ id: b.id, title: title(b, assignments), start: b.start, end: b.end })}
                aria-label="Add ${title(b, assignments)} to Google Calendar"
                >${icon(svg`<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4M12 12.5v5M9.5 15h5"/>`)}</a
              >`
            : ""
        }
        <span class="state"
          >${state.icon ? icon(state.icon) : ""}<span class="sr-only">, ${state.label}</span></span
        >
      </li>`;
    })}
  </ul>`;
}
