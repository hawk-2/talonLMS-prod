import { html, nothing, svg, type TemplateResult } from "lit";
import type { TalonApp } from "../main.ts";
import type { AccountStatus } from "../live.ts";
import { guide } from "./link-guide.ts";
import { pasteGuide } from "./paste-guide.ts";

const arrow = svg`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m9 5 7 7-7 7"></path></svg>`;

/** One school service. Its button opens the page that says how to link it. */
function choice(app: TalonApp, a: AccountStatus): TemplateResult {
  const problem = a.signIn.message ?? a.stopped;
  if (a.linked)
    return html`<li class="choice done">
      <b>${a.name}</b>
      <span role="status">Linked</span>
    </li>`;
  if (!a.ready)
    return html`<li class="choice off">
      <b>${a.name}</b>
      <span>
        ${a.id !== "google" ? "Not set up in this copy of Talon." : app.helper?.hosted ? "Can't be linked on this site yet." : "Not available yet. It still needs a Google app file on this computer."}
      </span>
    </li>`;
  return html`<li>
    <button class="choice" ?disabled=${app.linking} @click=${() => app.openLinking(a.id)}>
      <b>${a.name}</b>${arrow}
    </button>
    ${problem ? html`<p role="alert" class="warning">${problem}</p>` : nothing}
  </li>`;
}

/** The first screen: pick a school service, or look around with mock data. */
export function connectView(app: TalonApp): TemplateResult {
  const step = app.linkingStep;
  if (step)
    return html`<section class="connect" tabindex="-1" aria-label="Link ${step.name}">
      ${step.signIn.url && step.signIn.state === "waiting" ? pasteGuide(app, step) : guide(app, step)}
    </section>`;
  const accounts = app.helper?.accounts ?? [];
  const linked = app.linkedAccounts.length > 0;
  const canLink = accounts.some((a) => a.ready);
  return html`<section class="connect" tabindex="-1" aria-label="Link your school">
    <div class="connect-main">
      <h2 class="front-title">Link your school</h2>
      ${
        !app.helperChecked
          ? html`<p class="note" role="status">Checking your accounts…</p>`
          : canLink
            ? html`<ul class="choices">
                  ${accounts.map((a) => choice(app, a))}
                </ul>
                ${app.helper?.hosted ? html`<p class="note"><a href="/privacy/">Privacy</a></p>` : nothing}`
            : html`<ul class="choices">
                  ${["Blackbaud", "Google Classroom", "Canvas"].map(
                    (name) =>
                      html`<li class="choice off">
                        <b>${name}</b>
                        <span>Can't be linked on this site yet.</span>
                      </li>`,
                  )}
                </ul>
                <p class="note">
                  School accounts only link when Talon runs on your own computer. You can still add
                  your homework by hand.
                </p>`
      }
    </div>
    ${
      linked
        ? nothing
        : html`<aside class="card connect-side" aria-label="Without a school account">
            <h3>Not linking a school?</h3>
            <button
              class=${app.helperChecked && !canLink ? "primary" : ""}
              ?disabled=${app.linking}
              @click=${app.enter}
            >
              Add my homework by hand
            </button>
            <button class="link" ?disabled=${app.linking} @click=${() => app.switchTo("demo")}>
              Turn on mock data
            </button>
          </aside>`
    }
    ${
      linked
        ? html`<div class="action-bar">
            <button class="primary" ?disabled=${app.linking} @click=${app.enter}>
              Continue to homework
            </button>
          </div>`
        : nothing
    }
  </section>`;
}
