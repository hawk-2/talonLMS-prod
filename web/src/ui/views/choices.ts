import { html, nothing, type TemplateResult } from "lit";
import { choiceCount, deleteChoices, shareChoices } from "../choices.ts";
import type { TalonApp } from "../main.ts";

const WHAT = "It keeps what you pick, move and finish, with times. No names or homework titles.";

/** Asked once, over the homework list. Nothing is kept until the student accepts. */
export function askToRecord(app: TalonApp): TemplateResult | typeof nothing {
  if (!app.live || app.recording || app.installing || app.panel || app.screen !== "homework")
    return nothing;
  return html`<dialog
    class="install ask-log"
    aria-labelledby="ask-log-title"
    @cancel=${(e: Event) => {
      e.preventDefault();
      app.setRecording(false);
    }}
  >
    <h2 id="ask-log-title">Talon records your test</h2>
    <h3>Recorded</h3>
    <ul class="kept">
      <li>What you pick, move and finish</li>
      <li>When, and for how long</li>
      <li>Quiz scores</li>
    </ul>
    <h3>Never recorded</h3>
    <ul class="left-out">
      <li>Your name</li>
      <li>Your classes and homework titles</li>
    </ul>
    <p class="install-note">It stays on this device until you share it from Settings.</p>
    <button class="primary" @click=${() => app.setRecording(true)}>Accept</button>
    <button class="link" @click=${() => app.setRecording(false)}>No thanks</button>
  </dialog>`;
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
