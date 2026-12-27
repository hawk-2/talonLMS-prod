import { html, nothing, type TemplateResult } from "lit";
import type { TalonApp } from "../main.ts";
import { currentBreak, timeLeft } from "../../core/flight/index.ts";
import type { Block } from "../../core/records/index.ts";
import { calendarFile } from "../../core/calendar-file/index.ts";
import { onApple } from "../install.ts";
import { nightBackdrop } from "../scene/backdrop.ts";
import "../scene/hold-button.ts";
import { scheduleView } from "./schedule.ts";
import { clock, localValue } from "../time.ts";
import { ASK_LIMIT } from "../../core/ask/index.ts";
import { title } from "./shared.ts";
import { workDetails } from "./work-details.ts";

/** Whole seconds left, rounded up, so the display never shows 00:00 early. */
export const wholeSeconds = (minutes: number) => Math.max(0, Math.ceil(minutes * 60 - 1e-6));

/** "MM:SS" with every digit in its own equal-width cell so the timer does not jitter. */
export function digits(seconds: number): TemplateResult[] {
  const text = `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
  return [...text].map((ch) =>
    ch === ":" ? html`<span class="colon">:</span>` : html`<span class="cell">${ch}</span>`,
  );
}

export const spoken = (seconds: number) =>
  `${Math.floor(seconds / 60)} minutes ${seconds % 60} seconds`;

function plannedMinutes(app: TalonApp, running: Block): number {
  const planned = app.runner?.flight.confirmedPlan?.blocks.find((b) => b.id === running.id);
  const { start, end } = planned ?? running;
  return Math.round((Date.parse(end) - Date.parse(start)) / 60000);
}

/** When the next block starts and how long it runs. */
function adjustFields(app: TalonApp, id: string): TemplateResult | typeof nothing {
  const block = app.runner?.flight.blocks.find((b) => b.id === id);
  if (!block) return nothing;
  return html`<div class="adjust">
    <label
      >Start
      <input name="start" type="time" required value=${localValue(new Date(block.start)).slice(11)}
    /></label>
    <label
      >Minutes
      <input
        name="minutes"
        type="number"
        min="1"
        max="600"
        required
        value=${Math.round((Date.parse(block.end) - Date.parse(block.start)) / 60_000)}
    /></label>
  </div>`;
}

/** Between blocks: what's next, and a way to start it now or change it. */
function upNext(app: TalonApp, next: Block | undefined, onBreak: boolean): TemplateResult {
  if (!next) return html`<h3 class="block-title">Nothing left to start tonight</h3>`;
  const wait = Math.ceil((Date.parse(next.start) - app.clock.now().getTime()) / 60_000);
  const length = Math.round((Date.parse(next.end) - Date.parse(next.start)) / 60_000);
  return html`<p class="time-label">Up next</p>
    <h3 class="block-title">${title(next, app.state.assignments)}</h3>
    <p class="planned">
      ${clock(next.start)}, in ${wait >= 60 ? `${Math.floor(wait / 60)} hr ${wait % 60}` : wait}
      min. Runs ${length} min.
    </p>
    ${
      app.requestedAction
        ? nothing
        : html`<div class="next-actions">
            ${
              onBreak
                ? html`<button class="primary" @click=${() => app.doAction({ type: "end-break" })}>
                    End break
                  </button>`
                : html`<button
                    class="primary"
                    ?disabled=${next.locked}
                    @click=${() => app.doAction({ type: "start", blockId: next.id })}
                  >
                    Start now
                  </button>`
            }<button
              ?disabled=${next.locked}
              @click=${() => (app.requestedAction = { type: "adjust", blockId: next.id })}
            >
              Change time
            </button>
          </div>`
    }`;
}

function minutesForm(app: TalonApp): TemplateResult | typeof nothing {
  const request = app.requestedAction;
  if (!request) return nothing;
  const chip = (n: number) =>
    html`<button
      type="button"
      @click=${(e: Event) => {
        const input = (e.currentTarget as HTMLElement)
          .closest("form")
          ?.querySelector<HTMLInputElement>('input[name="minutes"]');
        if (input) input.value = String(n);
      }}
    >
      <span class="num">${n}</span> min
    </button>`;
  return html`<form class="card sheet" @submit=${app.submitMinutes}>
    ${
      request.type === "adjust"
        ? adjustFields(app, request.blockId)
        : request.type === "move"
          ? html`<label
              >Move no earlier than
              <input name="start" type="datetime-local" required .value=${app.clockText}
            /></label>`
          : html`<label
                >${request.type === "break" ? "Break length in minutes" : "How many more minutes?"}
                <input name="minutes" type="number" min="1" max="600" required value="10"
              /></label>
              <div class="chips">${chip(5)}${chip(10)}${chip(15)}</div>`
    }
    <div class="actions">
      <button class="primary">Update plan</button
      ><button type="button" @click=${() => (app.requestedAction = null)}>Cancel</button>
    </div>
  </form>`;
}

/** One change to tonight, in the student's own words. */
function askBox(app: TalonApp): TemplateResult | typeof nothing {
  if (!app.canAsk) return nothing;
  return html`<form
    class="ask"
    aria-busy=${app.asking ? "true" : "false"}
    @submit=${(e: SubmitEvent) => {
      e.preventDefault();
      void app.askTalon(e.target as HTMLFormElement);
    }}
  >
    <input
      name="ask"
      type="text"
      aria-label="Ask Talon AI for a change"
      placeholder="Ask Talon AI for a change"
      maxlength=${ASK_LIMIT}
      autocomplete="off"
      enterkeyhint="send"
      required
    /><button
      class="primary"
      aria-label=${app.asking ? "Asking Talon AI" : "Ask"}
      ?disabled=${app.asking}
    >
      ${
        app.asking
          ? html`<span class="spinner" aria-hidden="true"></span>`
          : html`<svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 19V5M6 11l6-6 6 6" />
            </svg>`
      }
    </button>
  </form>`;
}

let file: { text: string; url: string } | undefined;
/** Adds what's left of tonight to the student's own calendar, which can alert on a locked phone. */
function calendarLink(app: TalonApp): TemplateResult | typeof nothing {
  const now = app.clock.now();
  const flight = app.runner?.flight;
  const blocks = flight?.blocks.filter((b) => b.state === "planned" || b.state === "running") ?? [];
  // Android has no reliable way to open the file, so there each block has a Google Calendar button.
  if (!app.live || !flight || !blocks.length || /Android/.test(navigator.userAgent)) return nothing;
  const text = calendarFile(
    blocks.map((b) => ({
      id: `${flight.roundId}-${b.id}`,
      title: title(b, app.state.assignments),
      start: b.start,
      end: b.end,
    })),
    new Date(flight.confirmedAt ?? now),
  );
  if (file?.text !== text) {
    if (file) URL.revokeObjectURL(file.url);
    file = { text, url: URL.createObjectURL(new Blob([text], { type: "text/calendar" })) };
  }
  // An iPhone opens the file in Calendar's own sheet. Anywhere else it's saved with a name.
  return html`<a
    class="calendar-link"
    href=${file.url}
    download=${onApple() ? nothing : "talon.ics"}
    >Add to ${onApple() ? "Apple Calendar" : "calendar"}</a
  >`;
}

/** On a phone the rest of the Flight opens over the timer. A wider screen has room for both. */
const schedule = (e: Event) =>
  (e.currentTarget as HTMLElement)
    .closest(".flight-scene")
    ?.querySelector<HTMLDialogElement>("dialog.after");
const openSchedule = (e: Event) => schedule(e)?.showModal();
const closeSchedule = (e: Event) => schedule(e)?.close();

export function flightView(app: TalonApp): TemplateResult {
  const now = app.clock.now();
  const running = app.runner?.flight.blocks.find((b) => b.state === "running");
  const open = app.runner?.flight.blocks.filter((b) => b.state === "unconfirmed") ?? [];
  const pause = app.runner ? currentBreak(app.runner, now.getTime()) : undefined;
  const left = running ? wholeSeconds(timeLeft(app.runner!, running.id, app.clock)) : 0;
  const pauseLeft = pause ? wholeSeconds((Date.parse(pause.end) - now.getTime()) / 60000) : 0;
  const shown = pause ? pauseLeft : left;
  const next = running
    ? undefined
    : app.runner?.flight.blocks
        .filter((b) => b.state === "planned")
        .toSorted((a, b) => Date.parse(a.start) - Date.parse(b.start))[0];
  const links = html`<div class="stage-links">
      <button @click=${app.endFlight}>End Flight</button
      >${app.notificationAllowed ? nothing : html`<button class="ghost" @click=${app.allowNotifications}>Turn on notifications</button>`}
    </div>
    ${calendarLink(app)}`;
  const plan = html`<h3 class="schedule-title">Flight schedule</h3>
    ${scheduleView(app)}
    ${
      app.runner?.deferred.length
        ? html`<h3 class="schedule-title">Work to defer</h3>
            <ul class="schedule">
              ${app.runner.deferred.map((d) => html`<li>${title(d.block, app.state.assignments)}: ${d.minutes} minutes</li>`)}
            </ul>`
        : nothing
    }`;
  return html`<section
    class=${
      running && !app.requestedAction && !open.length
        ? `night-scene flight-scene tall ${app.live ? "one-screen" : ""} ${app.canAsk ? "asks" : ""}`
        : "night-scene flight-scene"
    }
  >
    ${nightBackdrop(now)}
    <div class="stage" data-pose=${pause ? "dip" : "cruise"}>
      ${
        running
          ? html`${
                pause
                  ? html`<h3 class="block-title">Break paused</h3>
                      <p class="time-label">${title(running, app.state.assignments)}</p>`
                  : html`<h3 class="block-title">${title(running, app.state.assignments)}</h3>
                      <p class="time-label">Time left</p>`
              }
              <div
                class="digits"
                role="timer"
                aria-label=${`${pause ? "Break time left" : "Time left"}: ${spoken(shown)}`}
              >
                ${digits(shown)}
              </div>
              <p class="planned">
                <span class="num">${plannedMinutes(app, running)}</span> min planned
              </p>`
          : upNext(app, next, Boolean(pause))
      }
      <div class="stage-buttons">
        ${
          running
            ? workDetails(
                app,
                app.state.assignments.find((a) => a.id === running.assignmentId),
              )
            : nothing
        }${app.live && running ? html`<button class="ghost open-schedule" aria-haspopup="dialog" @click=${openSchedule}>Flight schedule</button>` : nothing}
      </div>
      <p class="moved-note" role="status">${app.movedNote}</p>
      ${app.requestedAction || !running ? nothing : html`<div class="hawk-slot" aria-hidden="true" data-hawk><talon-hawk look=${app.look} ?still=${app.unveiling}></talon-hawk></div>`}
    </div>
    ${minutesForm(app)}${open.map(
      (b) =>
        html`<div class="card">
          <h3>${title(b, app.state.assignments)} ended</h3>
          <div class="actions">
            <button class="primary" @click=${() => app.doAction({ type: "done", blockId: b.id })}>
              Done</button
            ><button
              @click=${() => (app.requestedAction = { type: running ? "go-back" : "more", blockId: b.id })}
            >
              ${running ? `Go back to ${app.state.assignments.find((a) => a.id === b.assignmentId)?.course ?? b.topic}, I need more time` : "Need more time"}</button
            ><button @click=${() => (app.requestedAction = { type: "move", blockId: b.id })}>
              Move it
            </button>
          </div>
        </div>`,
    )}
    ${
      app.live && running
        ? html`<dialog class="after" aria-label="Flight schedule">
            ${links}
            <div class="plan">${plan}</div>
            <button class="primary close-schedule" @click=${closeSchedule}>Done</button>
          </dialog>`
        : html`<div class="after">
            ${
              running
                ? html`${links}
                    <div class="plan">${plan}</div>`
                : html`<div class="plan">${plan}</div>
                    ${links}`
            }
          </div>`
    }
    ${
      running && !app.requestedAction
        ? html`<div class="dock">
            <div class="dock-primary">
              <hold-button
                label="Hold to finish"
                @finish=${() => app.doAction({ type: "done", blockId: running.id })}
              ></hold-button>
            </div>
            ${askBox(app)}
            <div class="dock-bar">
              ${
                pause
                  ? html`<button @click=${() => app.doAction({ type: "end-break" })}>
                      Resume
                    </button>`
                  : html`<button
                      @click=${() => (app.requestedAction = { type: "break", blockId: running.id })}
                    >
                      Take a break
                    </button>`
              }<button
                @click=${() => (app.requestedAction = { type: "more", blockId: running.id })}
              >
                More time
              </button>
            </div>
          </div>`
        : nothing
    }
  </section>`;
}
