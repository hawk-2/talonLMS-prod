import { html, nothing, type TemplateResult } from "lit";
import type { TalonApp } from "../main.ts";
import { nightBackdrop } from "../scene/backdrop.ts";
import { perch } from "../scene/perch.ts";
import { title } from "./shared.ts";
import { MIN_WORDS, chooseSource } from "../../core/learning/index.ts";

/** A quiz needs enough text to ask about, so short instructions can be topped up with notes. */
function notes(app: TalonApp): TemplateResult | typeof nothing {
  if (!app.helper?.ai) return nothing;
  const done = new Set(
    app.draft.blocks.filter((b) => b.state === "done").map((b) => b.assignmentId),
  );
  const short = app.work.filter((a) => done.has(a.id) && !chooseSource(a, app.state.sources));
  return html`<div class="after notes">
    ${short.map(
      (a) =>
        html`<form class="card" @submit=${(e: SubmitEvent) => app.addNotes(e, a.id)}>
          <h3>${a.title}</h3>
          <label
            >Paste notes or reading for a quiz, at least ${MIN_WORDS} words
            <textarea name="notes" rows="4" maxlength="20000" required></textarea>
          </label>
          <button>Save notes</button>
        </form>`,
    )}
  </div>`;
}

export function endView(app: TalonApp): TemplateResult {
  const open = app.draft.blocks.filter((b) => b.state !== "done" && b.state !== "moved");
  // With nothing to study from, there's no quiz to take or skip. Notes added above bring it back.
  const nothingToAsk =
    app.live &&
    !!app.helper?.ai &&
    !app.work.some(
      (a) =>
        app.draft.blocks.some((b) => b.state === "done" && b.assignmentId === a.id) &&
        chooseSource(a, app.state.sources),
    );
  return html`<section class="night-scene end-scene tall">
    ${nightBackdrop(app.clock.now())}
    <div class="stage">
      <h3 class="block-title">Confirm open blocks</h3>
      <div class="hawk-slot" aria-hidden="true" data-hawk>
        <talon-hawk look=${app.look} rests ?still=${app.unveiling}></talon-hawk>
        ${perch(app.clock.now())}
      </div>
    </div>
    <div class="after">
      ${open.map(
        (b) =>
          html`<div class="card">
            <h3>${title(b, app.state.assignments)}</h3>
            <div class="actions">
              <button @click=${() => app.resolveEnd(b, true)}>Mark done</button
              ><button @click=${() => app.resolveEnd(b, false)}>Leave unconfirmed</button>
            </div>
          </div>`,
      )}
    </div>
    ${app.live ? notes(app) : nothing}
    ${app.busy ? html`<p class="card" role="status">${app.busy}</p>` : nothing}
    <div class="action-bar">
      ${
        nothingToAsk
          ? html`<button class="primary" @click=${app.skip}>See report</button>`
          : html`<button ?disabled=${!!app.busy} @click=${app.skip}>Skip quiz</button
              ><button class="primary" ?disabled=${!!app.busy} @click=${app.quiz}>
                Take quiz
              </button>`
      }
    </div>
  </section>`;
}
