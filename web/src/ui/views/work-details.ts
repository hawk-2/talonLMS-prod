import { html, nothing, type TemplateResult } from "lit";
import { UNREAD, cutShort, sizeOf } from "../../core/files/index.ts";
import { NO_INSTRUCTIONS } from "../../core/live/index.ts";
import type { Assignment, AttachedFile } from "../../core/records/index.ts";
import { accountOf } from "../live.ts";
import type { TalonApp } from "../main.ts";
import { format } from "../time.ts";
import { fileButtons } from "./file-buttons.ts";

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

const dialogOf = (e: Event) =>
  (e.currentTarget as HTMLElement).closest(".work-details")?.querySelector("dialog");
const jump = (e: Event, place: number) =>
  dialogOf(e)?.querySelectorAll(".part")[place]?.scrollIntoView({ block: "start" });

const filePart = (file: AttachedFile, from: string) =>
  html`<section class="part">
    <h3>${file.name}</h3>
    ${sizeOf(file) ? html`<p class="about">${sizeOf(file)}</p>` : nothing}
    ${file.text ? html`<p>${linked(file.text)}</p>` : html`<p class="about">${UNREAD}</p>`}
    ${
      cutShort(file)
        ? html`<p class="about">
            ${file.added ? "Talon kept the start of this file." : `The rest of this file is in ${from}.`}
          </p>`
        : file.read
          ? html`<p class="about">Talon read the first ${file.read} of ${file.pages} pages.</p>`
          : nothing
    }
  </section>`;

/** A button that opens everything Talon knows about an assignment. */
export function detailsButton(
  app: TalonApp,
  a: Assignment,
  label: unknown,
  { look = "ghost", close = "Close" } = {},
): TemplateResult {
  const own = NONE.includes(a.instructions.trim()) ? "" : a.instructions.trim();
  const files = a.files ?? [];
  const page = app.pageState(a);
  const parts = [...(own ? ["Instructions"] : []), ...files.map((f) => f.name)];
  const from = accountOf(a.id)?.name ?? "Blackbaud";
  const id = `details-${a.id}`;
  return html`<div class="work-details">
    <button
      class=${look}
      aria-haspopup="dialog"
      @click=${(e: Event) => {
        dialogOf(e)?.showModal();
        void app.readDetails(a.id);
      }}
    >
      ${label}
    </button>
    <dialog
      aria-labelledby=${id}
      @click=${(e: Event) => e.target === e.currentTarget && (e.currentTarget as HTMLDialogElement).close()}
    >
      <form method="dialog">
        <header>
          <h2 id=${id}>${a.title}</h2>
          <p class="about">${a.course} · due ${format(a.dueAt)}</p>
          ${a.type ? html`<p class="about">${a.type}</p>` : nothing}
          ${
            parts.length > 1
              ? html`<ul class="jumps" aria-label="Go to">
                  ${parts.map(
                    (name, i) =>
                      html`<li>
                        <button type="button" @click=${(e: Event) => jump(e, i)}>${name}</button>
                      </li>`,
                  )}
                </ul>`
              : nothing
          }
        </header>
        <div class="reading" tabindex="0" role="region" aria-label="Instructions">
          ${own ? html`<section class="part"><p>${linked(own)}</p></section>` : nothing}
          ${files.map((f) => filePart(f, from))}
          ${
            page === "reading"
              ? html`<p class="about" role="status">Reading this one from ${from}…</p>`
              : page === "missing"
                ? html`<p class="about" role="status">
                      ${parts.length ? "Some of this didn't load." : "This one didn't load."}
                    </p>
                    <button type="button" @click=${() => app.readDetails(a.id)}>Try again</button>`
                : parts.length
                  ? nothing
                  : html`<p class="about">Talon didn't find any instructions for this one.</p>`
          }
          ${app.live ? html`<div class="add-files">${fileButtons(app, a)}</div>` : nothing}
        </div>
        <button class="primary">${close}</button>
      </form>
    </dialog>
  </div>`;
}

/** The assignment in progress, one tap from the timer. */
export const workDetails = (app: TalonApp, a: Assignment | undefined) =>
  app.live && a ? detailsButton(app, a, "Assignment details", { close: "Back to work" }) : nothing;
