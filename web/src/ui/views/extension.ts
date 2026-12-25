import { html, nothing, type TemplateResult } from "lit";
import { EXPLANATION_LIMIT } from "../../core/homework-check/index.ts";
import type { TalonApp } from "../main.ts";

/** What the student was doing, and the page titles that go with it. */
function homeworkBox(app: TalonApp): TemplateResult | typeof nothing {
  const box = app.homeworkVisit.asking;
  if (!box) return nothing;
  return html`<form
    class="visit-form"
    aria-busy=${box.sending ? "true" : "false"}
    @submit=${(e: SubmitEvent) => {
      e.preventDefault();
      const field = (e.target as HTMLFormElement).elements.namedItem("doing");
      void app.homeworkVisit.send((field as HTMLTextAreaElement).value);
    }}
  >
    <label
      >${box.reason ? "Add more detail" : "What were you doing?"}
      <textarea name="doing" rows="2" maxlength=${EXPLANATION_LIMIT} required></textarea>
    </label>
    ${
      app.helper?.ai && box.titles.length
        ? html`<p class="visit-pages">Talon AI will also see these page titles:</p>
            <ul class="visit-pages">
              ${box.titles.map((title) => html`<li>${title}</li>`)}
            </ul>`
        : nothing
    }
    <div class="actions">
      <button class="primary" ?disabled=${box.sending}>${box.sending ? "Checking…" : "Send"}</button
      ><button type="button" ?disabled=${box.sending} @click=${() => app.homeworkVisit.close()}>
        Cancel
      </button>
    </div>
  </form>`;
}

const openBox = async (app: TalonApp) => {
  app.homeworkVisit.open();
  await app.updateComplete;
  app.renderRoot.querySelector<HTMLElement>(".visit-form textarea")?.focus();
};

export function extensionView(app: TalonApp) {
  const visit = app.extensionVisit;
  const homework = app.homeworkVisit;
  const short = homework.shortened;
  return html`
    ${
      app.extensionUndo
        ? html`<aside class="banner">
            <p role="status">Calendar readjusted.</p>
            <button @click=${app.undoExtensionVisit}>Undo</button>
          </aside>`
        : nothing
    }
    ${
      short
        ? html`<aside class="banner">
            <p role="status">${short.text}</p>
            <div class="actions">
              <button class="primary" @click=${() => homework.readjust()}>
                Readjust my calendar
              </button>
              <button @click=${() => homework.leaveShort()}>Dismiss</button>
            </div>
          </aside>`
        : nothing
    }
    ${
      visit
        ? html`<aside class="banner">
            <p role="status">You were on a break for ${visit.minutes} minutes.</p>
            ${homework.refused ? html`<p role="status">${homework.refused}</p>` : nothing}
            ${
              homework.asking
                ? homeworkBox(app)
                : html`<div class="actions">
                    <button class="primary" @click=${app.readjustExtensionVisit}>
                      Readjust my calendar
                    </button>
                    ${homework.offered ? html`<button @click=${() => openBox(app)}>This was for homework</button>` : nothing}
                    <button @click=${app.dismissExtensionVisit}>Dismiss</button>
                  </div>`
            }
          </aside>`
        : nothing
    }
  `;
}
