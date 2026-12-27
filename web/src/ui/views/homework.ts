import { html, nothing, type TemplateResult } from "lit";
import type { TalonApp } from "../main.ts";
import { calendarEvents } from "../../core/calendar-feed/links.ts";
import { isTrip, placesOf } from "../../core/calendar-feed/places.ts";
import { calendarLinkView, placeForm } from "./calendar-link.ts";
import type { Assignment } from "../../core/records/index.ts";
import { EXTERNAL, openWork } from "../../core/live/index.ts";
import { format, localValue } from "../time.ts";
import { list } from "./shared.ts";

const DAY = 86_400_000;
/** The last choice in the class list, which asks for a name. */
const NEW = "+";

function school(app: TalonApp): TemplateResult | typeof nothing {
  if (!app.helperChecked) return nothing;
  const again = [
    ...(app.account.lapsed
      ? [
          [
            "Blackbaud signed you out. Your plan still saves.",
            "Get new homework",
            "blackbaud",
          ] as const,
        ]
      : []),
    ...(app.helper?.accounts ?? [])
      .filter((a) => a.stopped)
      .map(
        (a) =>
          [
            `${a.name} needs linking again. Homework it already sent stays.`,
            `Link ${a.name} again`,
            a.id,
          ] as const,
      ),
  ].map(
    ([text, button, id]) =>
      html`<div class="school-line">
        <p role="status">${text}</p>
        <button @click=${() => app.openConnect(id)}>${button}</button>
      </div>`,
  );
  const names = list(app.linkedAccounts.map((a) => a.name));
  if (!names)
    return again.length
      ? html`${again}`
      : html`<div class="school-line">
          <p>No school linked.</p>
          <button @click=${() => app.openConnect()}>Link a school</button>
        </div>`;
  return html`<div class="school-line">
      <p role="status">
        ${app.syncing ? `Reading ${names}…` : app.syncedAt ? `${names} read ${format(app.syncedAt)}` : `${names} linked`}
        ${app.undated ? html`<br />${app.undated} without a due date ${app.undated === 1 ? "isn't" : "aren't"} listed. Add ${app.undated === 1 ? "it" : "them"} below if you need ${app.undated === 1 ? "it" : "them"}.` : nothing}
      </p>
      <button ?disabled=${app.syncing} @click=${() => app.sync()}>Refresh</button>
    </div>
    ${again}`;
}

const row = (app: TalonApp, a: Assignment, now: number) => {
  const late = Date.parse(a.dueAt) < now;
  return html`<li class="work-row">
    <label>
      <input
        type="checkbox"
        .checked=${app.tonight.includes(a.id)}
        @change=${(e: Event) => app.choose(a.id, (e.target as HTMLInputElement).checked)}
      />
      <span class="work-text"
        ><strong>${a.title}</strong
        ><span class="work-due"
          >${a.course} · ${late ? html`<b class="late">Late</b>, was due` : "due"}
          ${format(a.dueAt)}</span
        ></span
      >
    </label>
    <button aria-label="Mark ${a.title} done" @click=${() => app.finishElsewhere(a.id)}>
      Done
    </button>
  </li>`;
};

export function homeworkView(app: TalonApp): TemplateResult {
  const now = app.clock.now().getTime();
  const work = openWork(app.state, new Date(now));
  const chosen = work.filter((a) => app.tonight.includes(a.id)).length;
  const recent = app.state.finishedWork
    .filter((w) => Date.parse(w.doneAt) > now - 3 * DAY)
    .toReversed();
  const events = app.state.fixedEvents.filter((e) => Date.parse(e.end) > now && !isTrip(e));
  const linked = calendarEvents(app.calendars).filter((e) => Date.parse(e.end) > now);
  const others = events.filter((e) => !linked.some((l) => l.id === e.id));
  return html`<section class="homework">
    ${school(app)}
    ${
      work.length
        ? html`<ul class="work-list" aria-label="Pick what you'll work on tonight">
            <li class="work-row">
              <label>
                <input
                  type="checkbox"
                  .checked=${chosen === work.length}
                  .indeterminate=${chosen > 0 && chosen < work.length}
                  @change=${(e: Event) => app.chooseAll((e.target as HTMLInputElement).checked)}
                />
                <span class="work-text"><strong>Select all (${work.length})</strong></span>
              </label>
            </li>
            ${work.map((a) => row(app, a, now))}
          </ul>`
        : app.syncing
          ? nothing
          : html`<p class="note">Nothing to do yet.</p>`
    }
    <details class="card" ?open=${!work.length && !app.linkedAccounts.length}>
      <summary>Add other work</summary>
      <form class="stack" @submit=${app.addWork}>
        <label>Title <input name="title" required maxlength="200" /></label>
        <label
          >Class
          <select
            name="course"
            aria-label="Class"
            required
            @change=${(e: Event) => (app.newClass = (e.target as HTMLSelectElement).value === NEW)}
          >
            <option value="" selected disabled hidden>Choose one</option>
            <option value=${EXTERNAL}>External (not for a class)</option>
            ${app.classes.map((c) => html`<option value=${c}>${c}</option>`)}
            <option value=${NEW}>Another class…</option>
          </select></label
        >
        ${app.newClass ? html`<label>Class name <input name="new-class" required maxlength="100" /></label>` : nothing}
        <label
          >Due
          <input
            name="due"
            type="datetime-local"
            required
            value=${`${localValue(new Date(now + DAY)).slice(0, 10)}T08:00`}
        /></label>
        <label
          >Instructions, if you have them
          <textarea name="instructions" rows="4" maxlength="20000"></textarea>
        </label>
        <button>Add work</button>
      </form>
    </details>
    <details class="card">
      <summary>Busy times${events.length ? ` (${events.length})` : ""}</summary>
      ${calendarLinkView(app)}
      <ul class="plain">
        ${linked.map(
          (e) =>
            html`<li class="work-row">
              <label>
                <input
                  type="checkbox"
                  .checked=${e.on}
                  @change=${(c: Event) => app.switchEvent(e.id, (c.target as HTMLInputElement).checked)}
                />
                <span>${e.title}: ${format(e.start)} to ${format(e.end)}</span>
              </label>
            </li>`,
        )}
        ${others.map(
          (e) =>
            html`<li class="work-row">
              <span>${e.title}: ${format(e.start)} to ${format(e.end)}</span
              ><button aria-label="Remove ${e.title}" @click=${() => app.removeEvent(e.id)}>
                Remove
              </button>
            </li>`,
        )}
      </ul>
      ${linked.length ? html`<p class="note">Untick an event to free up its time.</p>` : nothing}
      ${placesOf(linked.filter((e) => e.on)).map((place) => placeForm(app, place))}
      <form class="stack" @submit=${app.addEvent}>
        <label>What <input name="title" required maxlength="100" placeholder="Dinner" /></label>
        <label
          >From
          <input name="start" type="datetime-local" required value=${localValue(new Date(now))}
        /></label>
        <label>Minutes <input name="minutes" type="number" min="5" max="600" required /></label>
        <button>Add busy time</button>
      </form>
    </details>
    ${
      recent.length
        ? html`<details class="card">
            <summary>Done in the last 3 days (${recent.length})</summary>
            <ul class="plain">
              ${recent.map((w) => {
                const name = w.assignment?.title ?? "Homework";
                return html`<li class="work-row">
                  <span>${name}</span
                  ><button
                    aria-label="Put ${name} back"
                    @click=${() => app.putBack(w.assignmentId)}
                  >
                    Not done
                  </button>
                </li>`;
              })}
            </ul>
          </details>`
        : nothing
    }
    <div class="action-bar">
      <button class="primary" ?disabled=${!chosen} @click=${app.startPlanning}>
        ${chosen ? `Plan ${chosen} assignment${chosen === 1 ? "" : "s"}` : "Pick homework to plan"}
      </button>
    </div>
  </section>`;
}
