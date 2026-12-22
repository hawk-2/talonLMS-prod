import { html, nothing, type TemplateResult } from "lit";
import type { TalonApp } from "../main.ts";
import { choiceLogView } from "./choices.ts";
import { canInstall, installed } from "../install.ts";
import { bugReportUrl } from "../report.ts";
import { extensionSettings } from "./get-extension.ts";
import { flockSettings, hawkPicker } from "./flock.ts";

const list = (names: string[]) => names.join(" and ");

/** The only place to sign out, and the only way to mock data once a school is linked. */
export function settingsView(app: TalonApp): TemplateResult {
  const linked = app.linkedAccounts;
  return html`<section class="settings">
    <a
      class="report-bug"
      href=${bugReportUrl({
        userAgent: navigator.userAgent,
        screen: `${screen.width}x${screen.height}`,
        window: `${innerWidth}x${innerHeight}`,
        installed: installed(),
      })}
      target="_blank"
      rel="noopener noreferrer"
      >Report a bug</a
    >
    ${hawkPicker(app)}
    ${
      app.live
        ? html`<h2>School accounts</h2>
            ${
              linked.length
                ? html`<ul class="accounts">
                    ${linked.map(
                      (a) =>
                        html`<li class="account account-row">
                          <div>
                            <h3>${a.name}</h3>
                            <p class="account-state"><b>Linked</b></p>
                          </div>
                          <button
                            aria-label="Sign out of ${a.name}"
                            ?disabled=${app.linking}
                            @click=${() => app.unlink(a.id)}
                          >
                            Sign out
                          </button>
                        </li>`,
                    )}
                  </ul>`
                : app.account.lapsed
                  ? html`<ul class="accounts">
                      <li class="account account-row">
                        <div>
                          <h3>Blackbaud</h3>
                          <p class="account-state">
                            Signed out by Blackbaud. Your plan still saves.
                          </p>
                        </div>
                        <button
                          aria-label="Sign out of Talon"
                          ?disabled=${app.linking}
                          @click=${() => app.unlink("blackbaud")}
                        >
                          Sign out
                        </button>
                      </li>
                    </ul>`
                  : html`<p class="note">
                      ${app.helperChecked ? "No school is linked." : "Checking your accounts…"}
                    </p>`
            }
            ${
              app.helper?.accounts.some((a) => a.ready && !a.linked) || !linked.length
                ? html`<button @click=${app.openConnect}>
                    ${linked.length ? "Link another account" : "Link a school"}
                  </button>`
                : nothing
            }
            ${
              app.classes.length
                ? html`<h2>Difficult classes</h2>
                    <ul class="hard-list">
                      ${app.classes.map(
                        (name) =>
                          html`<li>
                            <label
                              ><input
                                type="checkbox"
                                .checked=${app.state.goal?.courses.includes(name) ?? false}
                                @change=${(e: Event) => app.setHard(name, (e.target as HTMLInputElement).checked)}
                              /><span>${name}</span></label
                            >
                          </li>`,
                      )}
                    </ul>`
                : nothing
            }
            ${
              canInstall(true)
                ? html`<h2>Home Screen app</h2>
                    <button @click=${app.openInstall}>Install Talon</button>`
                : nothing
            }
            ${extensionSettings(app)} ${flockSettings(app)} ${choiceLogView(app)}`
        : nothing
    }
    <h2>Mock data</h2>
    ${
      app.live
        ? html`${linked.length ? html`<p class="note" id="mock-note">Sign out of ${list(linked.map((a) => a.name))} first.</p>` : nothing}
            <button
              aria-describedby="mock-note"
              ?disabled=${linked.length > 0 || !app.helperChecked || app.linking}
              @click=${() => app.switchTo("demo")}
            >
              Turn on mock data
            </button>`
        : html`<p class="note">Mock data is on.</p>
            <button @click=${() => app.switchTo("connect")}>Turn off mock data</button>`
    }
    <div class="action-bar">
      <button class="primary" @click=${app.closePanel}>Done</button>
    </div>
  </section>`;
}
