import { html, nothing, type TemplateResult } from "lit";
import type { TalonApp } from "../main.ts";
import { nightBackdrop } from "../scene/backdrop.ts";
import { perch } from "../scene/perch.ts";
import { title } from "./shared.ts";

export function endView(app: TalonApp): TemplateResult {
  const open = app.openBlocks;
  const done = app.draft.blocks.filter((b) => b.state === "done");
  return html`<section class="night-scene end-scene">
    ${nightBackdrop(app.clock.now())}
    <div class="hawk-slot" aria-hidden="true" data-hawk>
      <talon-hawk look=${app.look} rests ?still=${app.unveiling}></talon-hawk>
      ${perch(app.clock.now())}
    </div>
    <div class="after">
      <h3 class="block-title">${open.length ? "Did you finish these?" : "All done"}</h3>
      ${open.map((b) => {
        const name = title(b, app.state.assignments);
        return html`<div class="card">
          <h3>${name}</h3>
          <div class="actions">
            <button aria-label="Mark ${name} done" @click=${() => app.resolveEnd(b, true)}>
              Done
            </button>
          </div>
        </div>`;
      })}
      ${
        done.length
          ? html`<ul class="finished" aria-label="Finished">
              ${done.map((b) => html`<li>${title(b, app.state.assignments)}</li>`)}
            </ul>`
          : nothing
      }
      ${app.busy ? html`<p class="quiet" role="status">${app.busy}</p>` : nothing}
    </div>
    <div class="action-bar">
      ${
        app.live
          ? html`<button class="primary" @click=${app.nextDay}>See report</button>`
          : html`<button @click=${app.skip}>Skip quiz</button
              ><button class="primary" ?disabled=${!!app.busy} @click=${app.quiz}>
                Take quiz
              </button>`
      }
    </div>
  </section>`;
}
