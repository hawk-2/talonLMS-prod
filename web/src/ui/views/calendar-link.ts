import { html, nothing, svg, type TemplateResult } from "lit";
import type { TalonApp } from "../main.ts";
import type { FixedEvent } from "../../core/records/index.ts";
import {
  MAX_CALENDARS,
  calendarEvents,
  calendarLabels,
  eventsOf,
} from "../../core/calendar-feed/links.ts";
import {
  MOST_TRIP_MINUTES,
  minutesTo,
  placeName,
  placesOf,
} from "../../core/calendar-feed/places.ts";

const pill = (x: number, y: number, width: number, text: string, on = false) =>
  svg`<rect x=${x} y=${y} width=${width} height="26" rx="8" fill=${on ? "#f2bd6b" : "#fcfdff"}/><text x=${x + width / 2} y=${y + 17.5} text-anchor="middle" font-size="12" font-weight="700" fill="#1a1830">${text}</text>`;

const IPHONE = [
  {
    caption: "Calendar app, tap Calendars",
    picture: svg`${pill(28, 42, 34, "‹")}${pill(70, 42, 102, "Calendars", true)}`,
  },
  {
    caption: "Tap ⓘ by your calendar",
    picture: svg`${pill(16, 42, 128, "Home")}<circle cx="168" cy="55" r="14" fill="#f2bd6b"/><path d="M168 54v7M168 48.5v.1" stroke="#1a1830" stroke-width="3" stroke-linecap="round"/>`,
  },
  {
    caption: "Turn on Public Calendar",
    picture: svg`${pill(16, 42, 118, "Public Calendar")}<rect x="144" y="43" width="42" height="24" rx="12" fill="#f2bd6b"/><circle cx="174" cy="55" r="9.5" fill="#fcfdff"/>`,
  },
  {
    caption: "Tap Share Link, then Copy",
    picture: svg`${pill(12, 42, 88, "Share Link")}<path d="M106 55h12m-5-5l5 5-5 5" stroke="#f5efe3" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>${pill(126, 42, 62, "Copy", true)}`,
  },
];
const GOOGLE = [
  {
    caption: "On a computer, open calendar.google.com",
    picture: svg`<rect x="52" y="22" width="96" height="58" rx="7" fill="#fcfdff"/><path d="M40 90h120" stroke="#f2bd6b" stroke-width="7" stroke-linecap="round"/><rect x="80" y="36" width="40" height="32" rx="5" fill="#f2bd6b"/><path d="M80 46h40" stroke="#1a1830" stroke-width="3"/>`,
  },
  {
    caption: "Point at your calendar, tap ⋮, then Settings",
    picture: svg`${pill(14, 26, 126, "My calendar")}<circle cx="166" cy="39" r="14" fill="#f2bd6b"/><path d="M166 33v.1M166 39v.1M166 45v.1" stroke="#1a1830" stroke-width="4" stroke-linecap="round"/>${pill(52, 62, 134, "Settings and sharing", true)}`,
  },
  {
    caption: "Go to Integrate calendar",
    picture: svg`${pill(30, 42, 140, "Integrate calendar", true)}`,
  },
  {
    caption: "Copy the secret iCal address",
    picture: svg`${pill(14, 42, 134, "Secret address")}<rect x="156" y="42" width="30" height="26" rx="8" fill="#f2bd6b"/><path d="M165 49h9v10h-9zM169 49v-3h9v10h-4" fill="none" stroke="#1a1830" stroke-width="2"/>`,
  },
];

const steps = (list: typeof IPHONE) =>
  html`<ol class="install-steps">
    ${list.map(
      (s) =>
        html`<li>
          <svg viewBox="0 0 200 110" aria-hidden="true" focusable="false">${s.picture}</svg>
          <span>${s.caption}</span>
        </li>`,
    )}
  </ol>`;

/** Each linked calendar by name. The link itself is a secret, so it's never shown. */
function linkedView(app: TalonApp): TemplateResult {
  const { links } = app.calendars;
  const labels = calendarLabels(links);
  const now = app.clock.now().getTime();
  return html`<ul class="plain" aria-label="Linked calendars">
      ${links.map((link, i) => {
        const count = eventsOf(app.calendars, link).filter((e) => Date.parse(e.end) > now).length;
        const failure = app.calendarFailures[link.key];
        return html`<li>
          <div class="work-row">
            <span
              ><b>${labels[i]}</b><br /><span role="status"
                >${app.readingCalendars.includes(link.key) ? "Reading…" : `${count === 1 ? "1 event" : `${count} events`} coming up.`}</span
              ></span
            >
            <button aria-label="Unlink ${labels[i]}" @click=${() => app.unlinkCalendar(link.key)}>
              Unlink
            </button>
          </div>
          ${failure ? html`<p class="warning" role="alert">${labels[i]} wasn't updated. ${failure}</p>` : nothing}
        </li>`;
      })}
    </ul>
    <button ?disabled=${app.readingCalendars.length > 0} @click=${() => app.syncCalendars()}>
      Refresh
    </button>`;
}

/** Brings the student's own events in, so nobody types them. Live mode only. */
export function calendarLinkView(app: TalonApp): TemplateResult | typeof nothing {
  if (!app.live) return nothing;
  const count = app.calendars.links.length;
  if (!count) return html`<div class="feed">${addView(app, "Import from my calendar")}</div>`;
  return html`<div class="feed">
    ${linkedView(app)} ${count < MAX_CALENDARS ? addView(app, "Add another calendar") : nothing}
  </div>`;
}

const addView = (app: TalonApp, label: string) =>
  html`<details ?open=${app.addingCalendar || !!app.calendarError}>
    <summary>${label}</summary>
    ${guide(app)}
  </details>`;

/** Pictures of where the link is, then a place to paste it. `after` runs once a try has ended. */
const guide = (app: TalonApp, after = () => {}) =>
  html`<div class="feed-from" role="group" aria-label="Which calendar">
      ${(["iphone", "google"] as const).map(
        (kind) =>
          html`<button
            type="button"
            aria-pressed=${app.calendarKind === kind}
            @click=${() => (app.calendarKind = kind)}
          >
            ${kind === "iphone" ? "iPhone" : "Google"}
          </button>`,
      )}
    </div>
    ${steps(app.calendarKind === "iphone" ? IPHONE : GOOGLE)}
    <p class="note">
      ${app.calendarKind === "iphone" ? "Anyone who has this link can see that calendar. Talon keeps it on this device." : "Keep this link secret. Talon keeps it on this device. Some school accounts hide it."}
    </p>
    ${app.calendarError ? html`<p class="warning" role="alert">${app.calendarError}</p>` : nothing}
    <form class="stack" @submit=${(e: SubmitEvent) => void app.linkCalendar(e).then(after)}>
      <button
        type="button"
        class="primary"
        ?disabled=${app.addingCalendar}
        @click=${() => void app.pasteCalendar().then(after)}
      >
        ${app.addingCalendar ? "Reading your calendar…" : "Paste my link"}
      </button>
      <label
        >Or type it here
        <input name="link" type="text" inputmode="url" autocomplete="off" spellcheck="false" />
      </label>
      <button ?disabled=${app.addingCalendar}>Import</button>
    </form>`;

/** How far a place is. Talon asks for minutes, so it never needs the student's address. */
export function placeForm(app: TalonApp, place: string): TemplateResult {
  const minutes = minutesTo(app.calendars.places, place);
  return html`<form class="place" @submit=${(e: SubmitEvent) => app.savePlace(e, place)}>
    <label
      >Minutes from home to ${placeName(place)}
      <input
        name="minutes"
        type="number"
        inputmode="numeric"
        min="0"
        max=${MOST_TRIP_MINUTES}
        required
        .value=${minutes === undefined ? "" : String(minutes)}
      />
    </label>
    <button>Save</button>
    <p class="note">Enter 0 if it's at home.</p>
  </form>`;
}

/** Calendar events on tonight's timeline. */
export const eventsTonight = (app: TalonApp) =>
  calendarEvents(app.calendars).filter(
    (e) =>
      Date.parse(e.end) > Date.parse(app.opening()) &&
      Date.parse(e.start) < Date.parse(app.draft.stopTime),
  );
/** Asks once about each place tonight that Talon doesn't know yet. */
export const askPlaces = (app: TalonApp) =>
  placesOf(eventsTonight(app).filter((e) => e.on))
    .filter((place) => minutesTo(app.calendars.places, place) === undefined)
    .map((place) => placeForm(app, place));

const dialogOf = (e: Event) =>
  (e.currentTarget as HTMLElement).closest(".calendar-offer")?.querySelector("dialog");
/** True when an event shows on tonight's timeline. */
const busyTonight = (app: TalonApp) =>
  app.state.fixedEvents.some(
    (e) =>
      Date.parse(e.end) > Date.parse(app.opening()) &&
      Date.parse(e.start) < Date.parse(app.draft.stopTime),
  );

/**
 * One button on the plan page, for an empty evening with no calendar linked. It opens the picture
 * guide. Linking a calendar takes away the button and the pop-up.
 */
export function calendarOffer(app: TalonApp): TemplateResult | typeof nothing {
  if (!app.live || app.calendars.links.length || busyTonight(app)) return nothing;
  const added = () => {
    if (!app.calendars.links.length || busyTonight(app)) return;
    const text = "Calendar added. It has nothing on it tonight.";
    app.message = text;
    setTimeout(() => {
      if (app.message === text) app.message = "";
    }, 5000);
  };
  return html`<div class="calendar-offer">
    <button aria-haspopup="dialog" @click=${(e: Event) => dialogOf(e)?.showModal()}>
      Add my calendar
    </button>
    <dialog aria-labelledby="calendar-offer-title" @close=${() => (app.calendarError = "")}>
      <h2 id="calendar-offer-title">Add my calendar</h2>
      ${guide(app, added)}
      <button class="link" @click=${(e: Event) => dialogOf(e)?.close()}>Not now</button>
    </dialog>
  </div>`;
}
