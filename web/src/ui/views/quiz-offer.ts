import { html, nothing, type TemplateResult } from "lit";
import type { TalonApp } from "../main.ts";
import type { Source } from "../../core/records/index.ts";

/** Opens in a new tab, so the quiz stays where it is. */
export const articleLink = (source: Source, text: string) =>
  html`<a href=${source.link!} target="_blank" rel="noopener noreferrer">${text}</a>`;

const from = (source: Source) =>
  source.kind === "pasted"
    ? "From your notes"
    : source.kind === "wikipedia"
      ? html`From Wikipedia:
        ${articleLink(source, source.credit!.split(", Wikipedia contributors")[0]!)}`
      : source.id.startsWith("file:")
        ? "From the attached file"
        : "From the assignment page";

/** Says what the quiz covers before the student decides. Opens by itself once for each Flight. */
export function quizOfferView(app: TalonApp): TemplateResult | typeof nothing {
  if (app.screen !== "next-day" || app.panel || app.otherPlan || app.whose) return nothing;
  if (app.quizAnswered && !app.quizOpen) return nothing;
  const work = app.quizWork;
  if (!work.length) return nothing;
  const most = Math.min(8, work.length * 3);
  return html`<dialog
    class="install quiz-offer"
    aria-labelledby="quiz-offer-title"
    @cancel=${(e: Event) => {
      e.preventDefault();
      if (!app.busy) app.notNow();
    }}
  >
    <h2 id="quiz-offer-title">Want a quick quiz?</h2>
    <ul>
      ${work.map(({ work: a, source }) => html`<li><b>${a.title}</b><span>${from(source)}</span></li>`)}
    </ul>
    <p class="install-note" role="status">
      ${app.busy || app.quizProblem || `Up to ${most} questions. It can raise your rating by up to 15% and never lowers it.`}
    </p>
    <button class="primary" ?disabled=${!!app.busy} @click=${app.quiz}>Take the quiz</button>
    <button class="link" ?disabled=${!!app.busy} @click=${app.notNow}>Not now</button>
  </dialog>`;
}
