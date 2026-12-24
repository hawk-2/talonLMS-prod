import { html, nothing, type TemplateResult } from "lit";
import type { TalonApp } from "../main.ts";
import type { Report } from "../../core/report/index.ts";

/** What Talon AI wrote about the Flight. Without it, the page keeps its plain sentences. */
export function writtenReport(app: TalonApp, report: Report, morning: boolean): TemplateResult {
  const view = app.written.view;
  const plain = html`<p class="advice">${report.worked} ${report.tryTonight}</p>`;
  if (view === null) return plain;
  if (view === "failed")
    return html`${plain}
      <p class="advice written-by" role="status">
        Talon AI couldn't write this report. It'll try again the next time you open Talon.
      </p>`;
  const text = view === "writing" ? null : view;
  return html`<section
    class="written ${text && !app.written.held ? "" : "held"}"
    aria-label="Written report"
    aria-busy=${text ? "false" : "true"}
  >
    <h4>Your report</h4>
    <p class="written-by" role="status">${text ? "Written by Talon AI" : "Writing your report…"}</p>
    ${
      text
        ? html`<p>${text.summary}</p>
            <p>${text.worked}</p>
            <h4>${morning ? "For today" : "For tomorrow"}</h4>
            <ul>
              ${text.today.map((step) => html`<li>${step}</li>`)}
            </ul>`
        : nothing
    }
  </section>`;
}
