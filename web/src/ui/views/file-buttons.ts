import { html, nothing, type TemplateResult } from "lit";
import type { Assignment } from "../../core/records/index.ts";
import type { TalonApp } from "../main.ts";

/** Google's window can't show over a pop-up like this one, so it steps aside until that's done. */
async function fromGoogle(app: TalonApp, id: string, e: Event) {
  const dialog = (e.currentTarget as HTMLElement).closest("dialog");
  const reading = app.addedFiles.fromGoogle(id);
  dialog?.close();
  await reading;
  if (dialog?.isConnected && !dialog.open) dialog.showModal();
}

/** Lets the student hand Talon a file it can't open, or photos of a textbook's pages. */
export function fileButtons(app: TalonApp, a: Assignment, look = ""): TemplateResult {
  const { addedFiles: files } = app;
  const busy = files.working(a.id);
  const note = files.note(a.id);
  return html`${
      files.onGoogle(a)
        ? html`<button
            type="button"
            class=${look}
            ?disabled=${busy}
            @click=${(e: Event) => void fromGoogle(app, a.id, e)}
          >
            Open files from Google
          </button>`
        : nothing
    }<button type="button" class=${look} ?disabled=${busy} @click=${() => files.choose(a.id)}>
      Add a file or photo
    </button>
    <p class="about file-note" role="status">${note}</p>`;
}
