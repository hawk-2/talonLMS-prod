import { html, nothing, type TemplateResult } from "lit";
import type { TalonApp } from "../main.ts";
import { articleLink } from "./quiz-offer.ts";
import { results } from "../../core/learning/index.ts";

/** Names the article a question came from, when Talon looked one up. */
function article(app: TalonApp, sourceId: string) {
  const source = app.state.sources.find((s) => s.id === sourceId);
  return source?.kind === "wikipedia" && source.link && source.credit
    ? html` (${articleLink(source, source.credit)})`
    : nothing;
}

export function resultsView(app: TalonApp): TemplateResult {
  return html`<section class="results">
    <ol class="result-list">
      ${(app.attempt ? results(app.attempt) : [])?.map(
        (r, i) =>
          html`<li class="result">
            <div class="result-head">
              <span class="num idx">${i + 1}</span>
              <span class="topic">${r.question.topic}</span>
              <span class="status ${r.correct ? "right" : "review"}"
                >${r.correct ? "Correct" : "Needs review"}</span
              >
            </div>
            <h3>${r.question.question}</h3>
            <p class="explain">${r.question.explanation}</p>
            <p class="answers">
              Your answer: ${r.question.choices[r.answer]}. Correct answer:
              ${r.question.choices[r.question.rightChoice]}.
            </p>
            <p class="source">
              Source: ${r.question.sourceSentence}${article(app, r.question.sourceId)}
            </p>
            <button class="dispute" @click=${() => app.dispute(r.question.id)}>
              I think this question is wrong
            </button>
          </li>`,
      )}
    </ol>
    <div class="action-bar">
      <button class="primary" @click=${app.nextDay}>${app.live ? "See report" : "Next day"}</button>
    </div>
  </section>`;
}
