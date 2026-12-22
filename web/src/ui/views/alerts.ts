import { html, type TemplateResult } from "lit";
import type { TalonApp } from "../main.ts";

/** Offered once, right after a Flight is confirmed. The Flight schedule keeps its own button. */
export function alertsView(app: TalonApp): TemplateResult {
  return html`<dialog
    class="install ask-alerts"
    aria-labelledby="ask-alerts-title"
    @cancel=${(e: Event) => {
      e.preventDefault();
      app.answerAlerts(false);
    }}
  >
    <svg viewBox="0 0 200 84" aria-hidden="true" focusable="false">
      <rect width="200" height="84" fill="#4f669c" />
      <rect x="14" y="17" width="172" height="50" rx="14" fill="#fcfdff" />
      <image
        href="/icons/icon-192.png"
        x="23"
        y="26"
        width="32"
        height="32"
        clip-path="inset(0 round 8px)"
      />
      <rect x="66" y="31" width="58" height="8" rx="4" fill="#1a1830" />
      <rect x="66" y="46" width="104" height="8" rx="4" fill="#c3ccda" />
    </svg>
    <h2 id="ask-alerts-title">Know when blocks start and end</h2>
    <button class="primary" @click=${() => app.answerAlerts(true)}>Turn on notifications</button>
    <button class="link" @click=${() => app.answerAlerts(false)}>Not now</button>
  </dialog>`;
}
