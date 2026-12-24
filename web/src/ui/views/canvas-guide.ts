import { html, nothing, svg, type TemplateResult } from "lit";
import type { TalonApp } from "../main.ts";
import type { AccountStatus } from "../live.ts";

const pill = (x: number, y: number, width: number, text: string, on = false) =>
  svg`<rect x=${x} y=${y} width=${width} height="26" rx="8" fill=${on ? "#f2bd6b" : "#fcfdff"}/><text x=${x + width / 2} y=${y + 17.5} text-anchor="middle" font-size="12" font-weight="700" fill="#1a1830">${text}</text>`;

/** Each picture is the part of Canvas to look for. Gold marks where to click. */
const steps = [
  {
    caption: "In Canvas, open Account, then Settings",
    picture: svg`${pill(14, 42, 74, "Account")}<path d="M94 55h12m-5-5l5 5-5 5" stroke="#f5efe3" stroke-width="3" fill="none" stroke-linecap="round" stroke-linejoin="round"/>${pill(112, 42, 74, "Settings", true)}`,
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
];

/** Canvas has no sign-in for apps a school hasn't set up, so the student makes a token there. */
export function canvasGuide(app: TalonApp, account: AccountStatus): TemplateResult {
  const { message } = account.signIn;
  return html`<div class="paste-guide canvas-guide">
    <h2>Link Canvas</h2>
    <ol class="install-steps">
      ${steps.map(
        (step) =>
          html`<li>
            <svg viewBox="0 0 200 110" aria-hidden="true" focusable="false">${step.picture}</svg>
            <span>${step.caption}</span>
          </li>`,
      )}
    </ol>
    <form autocomplete="off" @submit=${(e: SubmitEvent) => app.link(e, "canvas")}>
      <label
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
          .defaultValue=${account.address ?? ""}
      /></label>
      <label
        >Access token
        <input
          name="token"
          type="password"
          autocomplete="off"
          maxlength="300"
          aria-describedby="canvas-note"
          required
      /></label>
      <div class="actions">
        <button class="primary" ?disabled=${app.linking}>Link Canvas</button>
        <button type="button" class="link" @click=${() => (app.linkingCanvas = false)}>Back</button>
      </div>
    </form>
    ${
      message
        ? html`<p role="alert" class="warning" id="canvas-note">${message}</p>`
        : html`<p class="note" id="canvas-note">
            Keep the token private, like a password. It stays in this browser, and Talon's servers
            can't read it. Some schools turn tokens off, so you may not see that button.
          </p>`
    }
  </div>`;
}
