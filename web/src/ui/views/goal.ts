import { html, type TemplateResult } from "lit";
import type { TalonApp } from "../main.ts";

/** Mock data only. With the student's own homework this lives in Settings. */
export function goalView(app: TalonApp): TemplateResult {
  const goal = app.state.goal;
  return html`<section class="goal">
    <form id="goal-form" class="goal-form" @submit=${app.goal}>
      <fieldset class="class-choice">
        <legend class="lead">Tick any classes you've found difficult recently</legend>
        ${app.classes.map(
          (name) =>
            html`<label class="class-option"
              ><input
                type="checkbox"
                name="courses"
                value=${name}
                .checked=${goal?.courses.includes(name) ?? false}
              /><span>${name}</span></label
            >`,
        )}
      </fieldset>
      <label
        >What's hard about them? (optional)
        <input name="difficulty" maxlength="200" .value=${goal?.difficulty ?? ""}
      /></label>
    </form>
    <div class="action-bar">
      <button class="primary" form="goal-form">Continue</button>
    </div>
  </section>`;
}
