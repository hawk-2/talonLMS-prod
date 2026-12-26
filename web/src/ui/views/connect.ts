import { html, nothing, type TemplateResult } from "lit";
import type { TalonApp } from "../main.ts";
import type { AccountStatus } from "../live.ts";
import { canvasGuide } from "./canvas-guide.ts";
import { pasteGuide } from "./paste-guide.ts";

/** While the student signs in somewhere else, and then while Talon checks what came back. */
const waiting = (app: TalonApp, id: AccountStatus["id"]) =>
  !app.helper?.hosted
    ? SIGNING_IN[id]
    : id === "google"
      ? "Use the window that opened to sign in. Leave every permission ticked."
      : SIGNING_IN.hosted;
const FINISHING = "Finishing sign-in. This takes a few seconds.";
const SIGNING_IN = {
  blackbaud: "Use the Chrome window that opened to sign in.",
  hosted: "Use the tab that opened to sign in. Keep this one open too.",
  google: "Use the browser tab that opened to sign in. Leave every permission ticked.",
  canvas: "Checking your token with Canvas. This takes a few seconds.",
} as const;

function account(app: TalonApp, a: AccountStatus): TemplateResult {
  const { state } = a.signIn;
  const message = a.signIn.message ?? a.stopped;
  const busy = state === "waiting" || state === "finishing";
  // Nothing to type here, so the name and its button share a line and all three accounts fit.
  if (app.helper?.hosted && a.id !== "blackbaud" && a.ready && !a.linked && !busy)
    return html`<li class="account account-row">
      <div>
        <h3>${a.name}</h3>
        ${message ? html`<p role="alert" class="warning">${message}</p>` : nothing}
      </div>
      ${
        a.id === "canvas"
          ? html`<button ?disabled=${app.linking} @click=${() => (app.linkingCanvas = true)}>
              Link Canvas
            </button>`
          : html`<form @submit=${(e: SubmitEvent) => app.link(e, a.id)}>
              <button ?disabled=${app.linking}>Link ${a.name}</button>
            </form>`
      }
    </li>`;
  return html`<li class="account">
    <h3>${a.name}</h3>
    ${
      a.linked && !busy
        ? html`<p class="account-state" role="status"><b>Linked</b></p>`
        : busy
          ? html`<p role="status">
                ${state === "waiting" ? waiting(app, a.id) : a.id === "canvas" ? SIGNING_IN.canvas : FINISHING}
              </p>
              <button aria-label="Cancel ${a.name} sign-in" @click=${() => app.cancelLink(a.id)}>
                Cancel
              </button>`
          : !a.ready
            ? html`<p class="account-state">
                ${a.id !== "google" ? "Not set up in this copy of Talon." : app.helper?.hosted ? "Can't be linked on this site yet." : "Not available yet. It still needs a Google app file on this computer."}
              </p>`
            : html`${message ? html`<p role="alert" class="warning">${message}</p>` : nothing}
                <form @submit=${(e: SubmitEvent) => app.link(e, a.id)}>
                  ${
                    a.id === "blackbaud"
                      ? html`<label
                          >School username or email
                          <input
                            name="username"
                            .value=${a.username ?? ""}
                            autocomplete="username"
                            autocapitalize="off"
                            spellcheck="false"
                            required
                            maxlength="200"
                        /></label>`
                      : nothing
                  }
                  <button
                    class=${app.linkedAccounts.length ? "" : "primary"}
                    ?disabled=${app.linking}
                  >
                    Link ${a.name}
                  </button>
                  ${app.helper?.hosted && a.id === "blackbaud" ? html`<button value="manual" ?disabled=${app.linking}>Copy sign-in link instead</button>` : nothing}
                </form>`
    }
  </li>`;
}

/** What happens to each account's login, for the accounts that can be linked here. */
const privacy = (accounts: AccountStatus[]) =>
  [
    "Blackbaud's sign-in opens in a new tab. Talon's servers can't read your password.",
    ...(accounts.some((a) => a.id === "google" && a.ready)
      ? ["You sign in to Google on its own page."]
      : []),
    ...(accounts.some((a) => a.id === "canvas")
      ? ["Your Canvas token stays in this browser, and Talon's servers can't read it."]
      : []),
  ].join(" ");

/** The first screen: link a school, or look around with mock data. */
export function connectView(app: TalonApp): TemplateResult {
  const accounts = app.helper?.accounts ?? [];
  const linked = app.linkedAccounts.length > 0;
  const canLink = accounts.some((a) => a.ready);
  const pasting = accounts.find((a) => a.signIn.url && a.signIn.state === "waiting");
  if (pasting) return html`<section class="connect">${pasteGuide(app, pasting)}</section>`;
  const canvas = accounts.find((a) => a.id === "canvas");
  if (app.linkingCanvas && canvas && !canvas.linked && canvas.signIn.state !== "finishing")
    return html`<section class="connect">${canvasGuide(app, canvas)}</section>`;
  return html`<section class="connect">
    <div class="connect-main">
      <h2 class="front-title">Link your school</h2>
      ${
        !app.helperChecked
          ? html`<p class="note" role="status">Checking your accounts…</p>`
          : canLink
            ? html`<ul class="accounts">
                  ${accounts.map((a) => account(app, a))}
                </ul>
                <p class="note">
                  ${app.helper?.hosted ? html`${privacy(accounts)} <a href="/privacy/">Privacy</a>` : "You sign in on Blackbaud's or Google's own page. Talon never sees your password."}
                </p>`
            : html`<ul class="accounts">
                  ${["Blackbaud", "Google Classroom"].map(
                    (name) =>
                      html`<li class="account">
                        <h3>${name}</h3>
                        <p class="account-state">Can't be linked on this site yet.</p>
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
