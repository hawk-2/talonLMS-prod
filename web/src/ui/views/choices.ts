import { html, nothing, type TemplateResult } from "lit";
import { choiceCount, deleteChoices, shareChoices } from "../choices.ts";
import type { TalonApp } from "../main.ts";

const WHAT = "It keeps what you pick, move and finish, with times. No names or homework titles.";

/** Asked once, on the homework list. */
export function askToRecord(app: TalonApp): TemplateResult | typeof nothing {
  if (!app.live || app.recording) return nothing;
  return html`<div class="feed" role="group" aria-label="Test log">
    <p><b>Testing Talon today?</b> Keep a log of your choices on this device. ${WHAT}</p>
    <div class="actions">
      <button @click=${() => app.setRecording(true)}>Keep a log</button>
      <button @click=${() => app.setRecording(false)}>No thanks</button>
    </div>
  </div>`;
}

export function choiceLogView(app: TalonApp): TemplateResult {
  const count = choiceCount();
  return html`<h2>Test log</h2>
    <p class="note">${WHAT} It stays on this device until you share it.</p>
    <p role="status">
      ${app.recording === "on" ? "The log is on." : "The log is off."}
      ${count === 1 ? "1 choice" : `${count} choices`} kept.
    </p>
    <div class="actions">
      ${count ? html`<button class="primary" @click=${shareChoices}>Share my log</button>` : nothing}
      <button @click=${() => app.setRecording(app.recording !== "on")}>
        ${app.recording === "on" ? "Turn off" : "Turn on"}
      </button>
      ${
        count
          ? html`<button
              @click=${() => {
                if (!confirm("Delete your test log? It can't be brought back.")) return;
                deleteChoices();
                app.requestUpdate();
              }}
            >
              Delete log
            </button>`
          : nothing
      }
    </div>`;
}
