import { html, nothing, svg, type TemplateResult } from "lit";
import { repeat } from "lit/directives/repeat.js";
import type { TalonApp } from "../main.ts";
import type { Bird, Flock } from "../account.ts";
import { ACCOUNT_NAMES } from "../live.ts";
import { list } from "./shared.ts";
import { LOOKS, picture, wide } from "../hawk/looks.ts";
import { nightBackdrop } from "../scene/backdrop.ts";

const FIRST = ["Quiet", "Bright", "Early", "Steady", "Silver", "Little", "Brave", "Northern"];
const SECOND = ["Heron", "Kestrel", "Swift", "Owl", "Finch", "Osprey", "Wren", "Plover"];
const pick = (from: string[]) => from[Math.floor(Math.random() * from.length)]!;
/** Offered so nobody shares their real name by accident. The number makes a clash unlikely. */
const suggested = `${pick(FIRST)} ${pick(SECOND)} ${10 + Math.floor(Math.random() * 90)}`;

const COLUMNS = 3;
/** Where each bird flies, in pixels above the rooftops. A bird never flies below one that's done less. */
export function formation(
  heights: readonly number[],
  ROOM = 52,
  least = 300,
): {
  sky: number;
  spots: { column: number; up: number }[];
} {
  const rows = Math.ceil(heights.length / COLUMNS);
  const sky = Math.max(least, rows * ROOM + 40);
  const top = sky - ROOM;
  const order = heights.map((_, i) => i).sort((a, b) => heights[a]! - heights[b]!);
  const spots = heights.map(() => ({ column: 0, up: 0 }));
  order.forEach((bird, rank) => {
    const under = rank >= COLUMNS ? spots[order[rank - COLUMNS]!]!.up + ROOM : 0;
    const above = Math.floor((order.length - 1 - rank) / COLUMNS);
    const wanted = Math.max(under, heights[bird]! * top);
    spots[bird] = { column: rank % COLUMNS, up: Math.min(wanted, top - above * ROOM) };
  });
  return { sky, spots };
}

const hawk = (look: unknown) =>
  html`<img class="bird" src=${picture(look)} alt="" width="78" height="46" />`;
const rooftops = svg`<svg class="rooftops" aria-hidden="true" focusable="false"><defs><pattern id="roofs" width="390" height="60" patternUnits="userSpaceOnUse"><path d="M0 60V28h40v6h26V16h34v12h44v-8h30v14h40V10h30v20h36v-8h30v12h34V18h26v10h20v32z"></path></pattern></defs><rect width="100%" height="60" fill="url(#roofs)"></rect></svg>`;

const sample = (you: number, look: string): Flock => ({
  you: { name: "Sample student", shown: true },
  birds: [
    { name: "Night Owl", look: "snow", state: "flying", height: 0.75, you: false },
    { name: "Quiet Heron", look: "lagoon", state: "flying", height: 0.5, you: false },
    { name: "Sample student", look, state: "flying", height: you, you: true },
    { name: "Paper Kite", look: "violet", state: "flying", height: 0.2, you: false },
    { name: "Swift", look: "golden", state: "landed", height: 1, rating: 1375, you: false },
    { name: "Juniper", look: "rose", state: "landed", height: 1, rating: 1280, you: false },
  ],
  group: "matched",
  common: { kind: "problem set", asHard: true },
});

const KIND_NAMES = {
  reading: "reading",
  "problem set": "problem sets",
  writing: "writing",
  "lab report": "lab reports",
  project: "projects",
};
/** Why the student sees these birds. Says nothing when there's nobody else to explain. */
export function flockReason(flock: Flock): string {
  const { group, common, others = 0 } = flock;
  const company = flock.birds.some((b) => !b.you && b.state !== "ready");
  const why = (): string => {
    switch (group) {
      case "matched": {
        const work = common?.kind ? `mostly ${KIND_NAMES[common.kind]}` : "similar work";
        return `Matched tonight: ${work}${common?.asHard ? ", about as hard as yours" : ""}.`;
      }
      case "few":
        return "Only a few students are on tonight, so you're all in one flock.";
      case "mixed":
        return "Your flock has a mix of homework tonight.";
      case "small":
        return "Your flock has two students so far.";
      case "alone":
        return company ? "Nobody else is in your flock yet, so you see everyone." : "";
      case "unmatched":
        return company ? "Talon couldn't match your Flight, so you see everyone." : "";
      case "waiting":
        return `Talon picks your flock when your Flight starts.${company ? " Until then, you see everyone." : ""}`;
      default:
        return "";
    }
  };
  const more = others ? `${others} more ${others === 1 ? "is" : "are"} flying tonight.` : "";
  return [why(), more].filter(Boolean).join(" ");
}

const percent = (b: Bird) => `${Math.round(b.height * 100)}% of the plan done`;

function join(app: TalonApp, flock: Flock): TemplateResult {
  if (!app.account.usable)
    return html`<p class="join-note">
      ${
        app.linkedAccounts.length
          ? `Link ${list(app.linkedAccounts.map((a) => a.name)).replace(" and ", " or ")} again in Settings to join.`
          : "Link your school in Settings to join."
      }
    </p>`;
  return html`<form
    class="join"
    @submit=${async (e: SubmitEvent) => {
      e.preventDefault();
      const name = String(new FormData(e.target as HTMLFormElement).get("name") ?? "");
      app.flockProblem = await app.account.setFlock(name, true);
    }}
  >
    <h4>Join the Flock</h4>
    <label for="flock-name">Your Flock name</label>
    <input
      id="flock-name"
      name="name"
      maxlength="20"
      autocomplete="off"
      required
      .defaultValue=${flock.you?.name ?? suggested}
      aria-describedby="flock-sees"
    />
    <p id="flock-sees" class="join-note">
      Others see this name, your hawk, your progress and your rating. Never your real name, school
      or homework. Talon uses the kinds of work in your Flight and how hard they are to pick your
      flock.
    </p>
    ${app.flockProblem ? html`<p role="alert" class="join-problem">${app.flockProblem}</p>` : nothing}
    <button class="primary">Join</button>
  </form>`;
}

/** The Flock tab: who's working tonight, and how far along they are. */
export function flockView(app: TalonApp): TemplateResult {
  const mine = app.runner?.flight.blocks ?? [];
  const flock = app.live
    ? app.flock
    : sample(
        mine.length ? mine.filter((b) => b.state === "done").length / mine.length : 0.35,
        app.look,
      );
  const birds = flock?.birds ?? [];
  const flying = birds.filter((b) => b.state === "flying");
  const landed = birds.filter((b) => b.state === "landed");
  const ready = birds.filter((b) => b.state === "ready");
  const reason = flock ? flockReason(flock) : "";
  const { sky, spots } = wide()
    ? formation(
        flying.map((b) => b.height),
        118,
        Math.max(340, innerHeight - 380),
      )
    : formation(flying.map((b) => b.height));
  const alone = flying.length === 1 && flying[0]!.you && !landed.length;
  const heading = !flock
    ? app.flockError
      ? "No Flock right now"
      : "Looking for the Flock"
    : alone
      ? "You're the first one up tonight"
      : flying.length + landed.length
        ? [
            flying.length ? `${flying.length} flying` : "",
            landed.length ? `${landed.length} landed` : "",
          ]
            .filter(Boolean)
            .join(", ")
        : "Nobody's flying yet";
  return html`<section class="night-scene tab-scene flock-scene">
    ${nightBackdrop(app.clock.now())}
    <div class="tab-body">
      <div class="tab-lead">
        ${app.live ? nothing : html`<p class="lead-label">Sample data</p>`}
        <h3 aria-live="polite">${heading}</h3>
        ${reason ? html`<p class="lead-note">${reason}</p>` : nothing}
        ${app.flockError ? html`<p class="lead-note">${app.flockError}</p>` : nothing}
      </div>
      <div class="flock-sky">
        ${
          flying.length
            ? html` <ul style=${`height:${sky}px`} aria-label="Flying">
                  ${repeat(
                    flying,
                    (b) => b.name,
                    (b, i) =>
                      html`<li
                        class=${b.you ? "you" : ""}
                        style=${`left:${(spots[i]!.column * 100) / COLUMNS}%;transform:translateY(${-spots[i]!.up}px)`}
                      >
                        ${hawk(b.you ? app.look : b.look)}<span class="name"
                          >${b.you ? "You" : b.name}</span
                        >
                        <span class="sr-only">${percent(b)}</span>
                      </li>`,
                  )}
                </ul>
                ${rooftops}`
            : nothing
        }
      </div>
      <div class="flock-side">
        ${
          landed.length
            ? html`<h4>Landed</h4>
                <ul class="landed-rows">
                  ${landed.map(
                    (b) =>
                      html`<li class=${b.you ? "you" : ""}>
                        ${hawk(b.you ? app.look : b.look)}
                        <span class="name">${b.you ? "You" : b.name}</span>
                        <span class="amount">${b.rating ?? "Flight done"}</span>
                      </li>`,
                  )}
                </ul>`
            : nothing
        }
        ${
          ready.length
            ? html`<h4>Getting ready</h4>
                <ul class="landed-rows">
                  ${ready.map(
                    (b) =>
                      html`<li class=${b.you ? "you" : ""}>
                        ${hawk(b.you ? app.look : b.look)}
                        <span class="name">${b.you ? "You" : b.name}</span>
                        <span class="amount">No Flight yet</span>
                      </li>`,
                  )}
                </ul>`
            : nothing
        }
        ${flock && !flock.you?.shown ? join(app, flock) : nothing}
        ${
          app.runner
            ? html`<button
                class="${flock?.you?.shown ? "primary" : ""} back-to-flight"
                @click=${app.closePanel}
              >
                Back to my Flight
              </button>`
            : nothing
        }
      </div>
    </div>
  </section>`;
}

/** Eight hawks to tap. The pick shows in Flock, in the header and during a Flight. */
export function hawkPicker(app: TalonApp): TemplateResult {
  return html`<fieldset class="hawk-picker">
    <legend>Your hawk</legend>
    ${LOOKS.map(
      ([id, name]) =>
        html`<label title=${name}
          ><input
            type="radio"
            name="hawk"
            aria-label=${name}
            .checked=${app.look === id}
            @change=${() => app.setLook(id)} /><img
            src=${picture(id)}
            alt=""
            width="78"
            height="46"
        /></label>`,
    )}
  </fieldset>`;
}

export function flockSettings(app: TalonApp): TemplateResult | typeof nothing {
  const you = app.flock?.you;
  if (!app.account.usable || !you) return nothing;
  return html`<h2>Flock</h2>
    <label class="flock-switch"
      ><input
        type="checkbox"
        .checked=${you.shown}
        @change=${async (e: Event) => {
          const box = e.target as HTMLInputElement;
          app.flockProblem = await app.account.setFlock(you.name, box.checked);
          box.checked = app.flock?.you?.shown ?? false;
        }}
      /><span>Show me in Flock as ${you.name}</span></label
    >
    <form
      class="flock-rename"
      @submit=${async (e: SubmitEvent) => {
        e.preventDefault();
        const name = String(new FormData(e.target as HTMLFormElement).get("name") ?? "");
        app.flockProblem = await app.account.setFlock(name, app.flock?.you?.shown ?? false);
      }}
    >
      <label for="flock-rename">Flock name</label>
      <input
        id="flock-rename"
        name="name"
        maxlength="20"
        autocomplete="off"
        required
        .defaultValue=${you.name}
      />
      <button>Save name</button>
    </form>
    ${app.flockProblem ? html`<p role="alert" class="warning">${app.flockProblem}</p>` : nothing}`;
}

/** Shown when this device and another both changed the plan while apart. */
export function otherPlanView(app: TalonApp): TemplateResult | typeof nothing {
  if (!app.otherPlan) return nothing;
  return html`<dialog
    class="install other-plan"
    aria-labelledby="other-plan-title"
    @cancel=${(e: Event) => e.preventDefault()}
  >
    <h2 id="other-plan-title">Which plan do you want to keep?</h2>
    <p class="install-note">
      You have a different plan saved from another device. The one you don't pick is replaced.
    </p>
    <button class="primary" @click=${() => app.account.settle("this")}>
      Keep this device's plan
    </button>
    <button @click=${() => app.account.settle("other")}>Use the other device's plan</button>
  </dialog>`;
}

/** Shown when a newly linked account isn't known to belong to whoever used this device before. */
export function whoseView(app: TalonApp): TemplateResult | typeof nothing {
  const { whose } = app;
  if (!whose) return nothing;
  const others = list(whose.others.map((id) => ACCOUNT_NAMES[id]));
  return html`<dialog
    class="install other-plan"
    aria-labelledby="whose-title"
    @cancel=${(e: Event) => e.preventDefault()}
  >
    <h2 id="whose-title">Are these accounts both yours?</h2>
    <p class="install-note">
      You linked ${ACCOUNT_NAMES[whose.by]}. This device already uses ${others}. If they're both
      yours, Talon keeps one plan for them on every device.
    </p>
    <button class="primary" @click=${() => app.account.answerWhose(whose, true)}>
      Yes, keep one plan
    </button>
    <button @click=${() => app.account.answerWhose(whose, false)}>No, sign out of ${others}</button>
  </dialog>`;
}
