import { html, nothing, svg, type TemplateResult } from "lit";
import type { TalonApp } from "../main.ts";
import type { AccountStatus } from "../live.ts";

const pill = (x: number, y: number, width: number, text: string, on = false) =>
  svg`<rect x=${x} y=${y} width=${width} height="26" rx="8" fill=${on ? "#f2bd6b" : "#fcfdff"}/><text x=${x + width / 2} y=${y + 17.5} text-anchor="middle" font-size="12" font-weight="700" fill="#1a1830">${text}</text>`;
const arrow = (x: number) =>
  svg`<path d="M${x} 55h12m-5-5l5 5-5 5" stroke="#f5efe3" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
const tick = (x: number, y: number) =>
  svg`<path d="m${x - 5.5} ${y + 0.5} 4 4 7.500-8" fill="none" stroke="#1a1830" stroke-width="2.800" stroke-linecap="round" stroke-linejoin="round"/>`;
/** A window with a colored bar across its top. */
const page = (x: number, width: number) =>
  svg`<rect x=${x} y="16" width=${width} height="78" rx="10" fill="#fcfdff"/><rect x=${x + 8} y="23" width=${width - 16} height="7" rx="3.500" fill="#e3e8f0"/>`;
const person = (x: number, y: number) =>
  svg`<circle cx=${x} cy=${y - 5} r="5.500" fill="#4f669c"/><path d="M${x - 10} ${y + 11}c0-14 20-14 20 0z" fill="#4f669c"/>`;
/** The last step of a sign-in that finishes by itself: the homework shows up. */
const homework = svg`${page(50, 100)}${[42, 58, 74].map(
  (y) =>
    svg`<rect x="60" y=${y} width="12" height="12" rx="3.500" fill="#f2bd6b"/>${tick(66, y + 6)}<rect x="80" y=${y + 2.5} width=${y === 58 ? 44 : 58} height="7" rx="3.500" fill="#c9d3e6"/>`,
)}`;

interface Step {
  caption: string;
  picture: TemplateResult;
}

/** Each picture is the part of the screen to look for. Gold marks where to click. */
const STEPS: Record<AccountStatus["id"], (hosted: boolean) => Step[]> = {
  blackbaud: (hosted) => [
    {
      caption: "Type your school username below",
      picture: svg`<rect x="20" y="40" width="160" height="30" rx="8" fill="#fcfdff" stroke="#f2bd6b" stroke-width="3"/><text x="32" y="59.500" font-size="12" font-weight="600" fill="#1a1830">username</text>`,
    },
    {
      caption: hosted ? "Link Blackbaud opens a new tab" : "Link Blackbaud opens a window",
      picture: svg`${pill(12, 42, 104, "Link Blackbaud", true)}${arrow(122)}${page(142, 46)}`,
    },
    {
      caption: "Sign in there with your password",
      picture: svg`${page(42, 116)}<g fill="#1a1830">${[0, 1, 2, 3, 4, 5].map((i) => svg`<circle cx=${70 + i * 12} cy="46" r="3"/>`)}</g>${pill(60, 60, 80, "Sign in", true)}`,
    },
    { caption: "Your homework shows up here", picture: homework },
  ],
  google: (hosted) => [
    {
      caption: hosted ? "Press the button below" : "Press the button. A tab opens",
      picture: svg`${pill(18, 42, 164, "Link Google Classroom", true)}`,
    },
    {
      caption: "Pick your school account",
      picture: svg`${page(42, 116)}<rect x="52" y="40" width="96" height="34" rx="8" fill="#f2bd6b"/>${person(70, 58)}<rect x="88" y="48" width="48" height="6" rx="3" fill="#1a1830"/><rect x="88" y="60" width="34" height="6" rx="3" fill="#1a1830" opacity="0.5"/>`,
    },
    {
      caption: "Tick every box, then continue",
      picture: svg`${page(42, 116)}${[36, 50].map((y) => svg`<rect x="54" y=${y} width="11" height="11" rx="3" fill="#f2bd6b"/>${tick(59.5, y + 5.5)}<rect x="72" y=${y + 2.5} width="70" height="6" rx="3" fill="#c9d3e6"/>`)}${pill(74, 66, 72, "Continue", true)}`,
    },
    { caption: "Your homework shows up here", picture: homework },
  ],
  canvas: () => [
    {
      caption: "In Canvas, open Account, then Settings",
      picture: svg`${pill(14, 42, 74, "Account")}${arrow(94)}${pill(112, 42, 74, "Settings", true)}`,
    },
    {
      caption: "Choose New Access Token",
      picture: svg`${pill(20, 42, 160, "+ New Access Token", true)}`,
    },
    {
      caption: "Type Talon as the purpose, then generate it",
      picture: svg`${pill(30, 24, 140, "Talon")}${pill(30, 60, 140, "Generate Token", true)}`,
    },
    {
      caption: "Copy the token and paste it below",
      picture: svg`<rect x="16" y="24" width="168" height="28" rx="8" fill="#fcfdff"/>
      <g fill="#1a1830">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => svg`<circle cx=${30 + i * 11} cy="38" r="3"/>`)}</g>${pill(66, 62, 68, "Copy", true)}`,
    },
  ],
};

/** While the student signs in somewhere else, and then while Talon checks what came back. */
function progress(app: TalonApp, { id, signIn }: AccountStatus): string {
  if (signIn.state === "finishing")
    return id === "canvas"
      ? "Checking your token with Canvas. This takes a few seconds."
      : "Finishing sign-in. This takes a few seconds.";
  if (id === "google")
    return app.helper?.hosted
      ? "Use the window that opened to sign in. Leave every permission ticked."
      : "Use the browser tab that opened to sign in. Leave every permission ticked.";
  return app.helper?.hosted
    ? "Use the tab that opened to sign in. Keep this one open too."
    : "Use the Chrome window that opened to sign in.";
}

/** What happens to the login. */
const privacy = (app: TalonApp, id: AccountStatus["id"]) =>
  id === "canvas"
    ? "Keep the token private, like a password. It stays in this browser, and Talon's servers can't read it. Some schools turn tokens off, so you may not see that button."
    : id === "google"
      ? "You sign in on Google's own page. Talon never sees your password."
      : app.helper?.hosted
        ? "Talon's servers can't read your password."
        : "You sign in on Blackbaud's own page. Talon never sees your password.";

const fields = (a: AccountStatus) =>
  a.id === "blackbaud"
    ? html`<label
        >School username or email
        <input
          name="username"
          .value=${a.username ?? ""}
          autocomplete="username"
          autocapitalize="off"
          spellcheck="false"
          required
          maxlength="200"
      /></label>`
    : a.id === "canvas"
      ? html`<label
            >Your school's Canvas address
            <input
              name="address"
              inputmode="url"
              autocomplete="off"
              autocapitalize="off"
              spellcheck="false"
              placeholder="school.instructure.com"
              maxlength="300"
              required
              .defaultValue=${a.address ?? ""}
          /></label>
          <label
            >Access token
            <input
              name="token"
              type="password"
              autocomplete="off"
              maxlength="300"
              aria-describedby="link-note"
              required
          /></label>`
      : nothing;

/** One school service's own page: how to link it, and the form that does. */
export function guide(app: TalonApp, a: AccountStatus): TemplateResult {
  const hosted = !!app.helper?.hosted;
  const busy = a.signIn.state === "waiting" || a.signIn.state === "finishing";
  const problem = a.signIn.message ?? a.stopped;
  return html`<div class="paste-guide link-guide">
    <h2 class="front-title">Link ${a.name}</h2>
    <ol class="install-steps">
      ${STEPS[a.id](hosted).map(
        (step) =>
          html`<li>
            <svg viewBox="0 0 200 110" aria-hidden="true" focusable="false">${step.picture}</svg>
            <span>${step.caption}</span>
          </li>`,
      )}
    </ol>
    ${
      busy
        ? html`<p role="status">${progress(app, a)}</p>
            <button aria-label="Cancel ${a.name} sign-in" @click=${() => app.cancelLink(a.id)}>
              Cancel
            </button>`
        : html`<form
              autocomplete=${a.id === "canvas" ? "off" : "on"}
              @submit=${(e: SubmitEvent) => app.link(e, a.id)}
            >
              ${fields(a)}
              <div class="actions">
                <button class="primary" ?disabled=${app.linking}>Link ${a.name}</button>
                <button
                  type="button"
                  class="link"
                  ?disabled=${app.linking}
                  @click=${() => app.openLinking("")}
                >
                  Back
                </button>
                ${hosted && a.id === "blackbaud" ? html`<button class="link manual" value="manual" ?disabled=${app.linking}>Copy sign-in link instead</button>` : nothing}
              </div>
            </form>
            ${
              problem
                ? html`<p role="alert" class="warning" id="link-note">${problem}</p>`
                : html`<p class="note" id="link-note">
                    ${privacy(app, a.id)}${hosted ? html` <a href="/privacy/">Privacy</a>` : nothing}
                  </p>`
            }`
    }
  </div>`;
}
