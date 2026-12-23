import { html, nothing, svg, type TemplateResult } from "lit";
import type { Screen, TalonApp } from "../main.ts";
import "../hawk/hawk.ts";
import { wide } from "../hawk/looks.ts";
import { nightBackdrop } from "../scene/backdrop.ts";
import { perch } from "../scene/perch.ts";

export type NavItem = "plan" | "topics" | "flock" | "report";

/** Night screens use the dark theme; every other screen is a day screen. */
export const isNight = (screen: Screen, panel = "") =>
  panel
    ? panel === "topics" || panel === "flock" || panel === "report"
    : screen === "flight" || screen === "end" || screen === "next-day";

const navFor = (screen: Screen): NavItem =>
  screen === "quiz" || screen === "results" || screen === "review"
    ? "topics"
    : screen === "next-day"
      ? "report"
      : "plan";

/** "<Course> quiz"; a quiz that mixes courses is just "Quiz". */
function quizTitle(app: TalonApp): string {
  const courses = new Set<string>();
  for (const q of app.attempt?.questions ?? []) {
    const course = app.state.topics.find((t) => t.name === q.topic)?.course;
    if (course) courses.add(course);
  }
  return courses.size === 1 ? `${[...courses][0]} quiz` : "Quiz";
}

/** The title at the top of each page. */
export function pageTitle(app: TalonApp): string {
  if (app.panel === "connect") return "Link your school";
  if (app.panel === "settings") return "Settings";
  if (app.panel === "topics") return "Topics";
  if (app.panel === "flock") return "Flock";
  if (app.panel === "report") return "Report";
  switch (app.screen) {
    case "homework":
      return "Tonight's homework";
    case "goal":
      return "Hard classes";
    case "estimate":
      return "Time for each";
    case "planning":
      return "Plan your Flight";
    case "flight":
      return "Flight in progress";
    case "end":
      return "End of Flight";
    case "quiz":
      return quizTitle(app);
    case "results":
      return "Quiz review";
    case "next-day":
      return "Next-day report";
    case "review": {
      return `Review ${app.reviewTopic?.name ?? ""}`.trim();
    }
  }
}

const icon = (name: NavItem) =>
  svg`<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${
    name === "plan"
      ? svg`<rect x="4" y="5" width="16" height="15" rx="2"></rect><path d="M4 10h16M8 3v4M16 3v4"></path>`
      : name === "topics"
        ? svg`<path d="M3 5.5c3-1 6-1 9 1v13c-3-2-6-2-9-1zM21 5.5c-3-1-6-1-9 1v13c3-2 6-2 9-1z"></path>`
        : name === "flock"
          ? svg`<path d="M2 11c3-3 6-3 8 1 2-4 5-4 8-1M12 19c2-2 4-2 5 .6 1.200-2.600 3.200-2.600 5-.6M8 5.500c1.500-1.500 3-1.500 4 .5 1-2 2.500-2 4-.5"></path>`
          : svg`<path d="M4 20h16M7 20v-6M12 20V8M17 20v-9"></path>`
  }</svg>`;

const talon = svg`<svg viewBox="172 120 680 780" width="26" height="30" fill="currentColor" aria-hidden="true" focusable="false"><path d="M525.9 148.8Q532.7 133.1 534.8 134.5L544.2 140.6Q553.5 146.7 563.2 212.8L565.4 227.5Q575.1 293.7 577.2 391.1L579.2 488.5Q579.7 510.2 596.3 503.4L670.9 473.0Q745.6 442.5 772.0 420.2L798.4 397.9Q804.3 392.9 805.5 395.4L810.7 406.3Q816.0 417.3 797.7 455.8L793.7 464.4Q775.4 503.0 697.5 574.8L680.2 590.8Q602.2 662.6 588.8 730.8L585.8 746.0Q572.4 814.2 550.1 848.7L527.8 883.2Q522.8 890.9 516.9 883.8L490.1 852.2Q463.3 820.5 449.9 760.0L446.9 746.6Q433.5 686.1 349.5 602.1L330.8 583.4Q246.8 499.4 229.3 413.7L225.4 394.7Q208.0 309.0 215.3 298.1L222.6 287.1Q224.2 284.7 225.9 285.7L233.7 290.1Q241.4 294.6 329.5 381.5L417.6 468.3Q437.1 487.6 439.8 467.9L452.0 379.0Q464.2 290.1 495.0 219.5Z"></path></svg>`;

const ITEMS: { id: NavItem; label: string }[] = [
  { id: "plan", label: "Plan" },
  { id: "topics", label: "Topics" },
  { id: "flock", label: "Flock" },
  { id: "report", label: "Report" },
];

function navList(app: TalonApp): TemplateResult {
  const home = navFor(app.screen);
  const current =
    app.panel === "topics" || app.panel === "flock" || app.panel === "report" ? app.panel : home;
  return html`<ul style=${`--tab:${ITEMS.findIndex((item) => item.id === current)}`}>
    ${ITEMS.map(
      (item) =>
        html`<li>
          <button
            class="nav-item"
            aria-current=${item.id === current ? "page" : "false"}
            ?disabled=${item.id === "plan" && home !== "plan" && !(app.live && home === "report")}
            @click=${() => app.openTab(item.id, item.id === home)}
          >
            ${icon(item.id)}<span>${item.label}</span>
          </button>
        </li>`,
    )}
  </ul>`;
}

/** On a wide screen, the kind of card a day page sits on. Sign-in has its own, in connect.styles.ts. */
export function cardFor(app: TalonApp): "side" | "full" | "middle" | undefined {
  if (!wide() || app.panel === "connect" || isNight(app.screen, app.panel)) return undefined;
  if (app.panel === "settings") return "side";
  if (app.screen === "planning") return "full";
  return ["homework", "goal", "estimate"].includes(app.screen) ? "side" : "middle";
}

/** On a phone, only the pages a student lands on have room. */
const hasHawk = (app: TalonApp) => {
  const card = cardFor(app);
  if (card) return card !== "middle";
  return app.panel
    ? app.panel === "connect"
    : ["homework", "goal", "estimate"].includes(app.screen);
};

/** The page's title row. It holds the tabs on a wide screen, and the talon opens Settings. */
export function band(app: TalonApp): TemplateResult {
  const hawk = hasHawk(app);
  const sky = hawk || !!cardFor(app);
  const text = pageTitle(app);
  const size = text.length > 30 ? "xlong" : text.length > 16 ? "long" : "";
  return html`<header
    class="band ${sky ? "with-hawk" : ""} ${app.panel === "connect" ? "front" : ""}"
  >
    ${sky ? nightBackdrop(app.clock.now()) : nothing}
    ${hawk ? html`${perch(app.clock.now())}<talon-hawk look=${app.look} rests ?big=${wide()} ?still=${app.unveiling} aria-hidden="true"></talon-hawk>` : nothing}
    <h1 class="sr-only">Talon</h1>
    <h2 class="page-title ${size}">${text}</h2>
    ${
      app.panel === "connect"
        ? nothing
        : html`<nav class="top-nav" aria-label="Sections">${navList(app)}</nav>
            ${app.live ? nothing : html`<p class="who">Sample student</p>`}
            <button
              class="settings-button"
              aria-label="Settings"
              aria-pressed=${app.panel === "settings"}
              @click=${app.panel === "settings" ? app.closePanel : app.openSettings}
            >
              ${talon}
            </button>`
    }
  </header>`;
}

export function bottomNav(app: TalonApp): TemplateResult | typeof nothing {
  if (app.panel === "connect") return nothing;
  return html`<nav class="bottom-nav" aria-label="Sections">${navList(app)}</nav>`;
}
