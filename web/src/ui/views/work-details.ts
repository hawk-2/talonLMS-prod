import { html, nothing, type TemplateResult } from "lit";
import { withFiles } from "../../core/files/index.ts";
import { NO_INSTRUCTIONS } from "../../core/live/index.ts";
import type { Assignment } from "../../core/records/index.ts";
import type { TalonApp } from "../main.ts";
import { format } from "../time.ts";

const NONE = ["", NO_INSTRUCTIONS, "No instructions added."];

/** Teachers paste links into instructions, so those can be opened. */
const linked = (text: string) =>
  text
    .split(/(https?:\/\/[^\s<>"]*[^\s<>".,;:!?)\]'])/)
    .map((part, i) =>
      i % 2
        ? html`<a href=${part} target="_blank" rel="noopener noreferrer">${part}</a>`
        : html`<span class="text">${part}</span>`,
    );

const dialog = (e: Event) =>
  (e.currentTarget as HTMLElement).parentElement?.querySelector<HTMLDialogElement>("dialog");

/** Everything Talon knows about the assignment in progress, one tap from the timer. */
export function workDetails(
  app: TalonApp,
  a: Assignment | undefined,
): TemplateResult | typeof nothing {
  if (!app.live || !a) return nothing;
  const given = withFiles(a, NO_INSTRUCTIONS).instructions;
  return html`<div class="work-details">
    <button class="ghost" aria-haspopup="dialog" @click=${(e: Event) => dialog(e)?.showModal()}>
      Assignment details
    </button>
    <dialog
      aria-labelledby="work-details-title"
      @click=${(e: Event) => e.target === e.currentTarget && (e.currentTarget as HTMLDialogElement).close()}
    >
      <form method="dialog">
        <h2 id="work-details-title">${a.title}</h2>
        <p class="about">${a.course} · due ${format(a.dueAt)}</p>
        ${a.type ? html`<p class="about">${a.type}</p>` : nothing}
        <div class="instructions" tabindex="0" role="region" aria-label="Instructions">
          ${NONE.includes(given.trim()) ? "Talon didn't find any instructions for this one." : linked(given)}
        </div>
        <button class="primary">Back to work</button>
      </form>
    </dialog>
  </div>`;
}
