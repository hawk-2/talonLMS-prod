import { html, nothing, svg, type TemplateResult } from "lit";
import type { TalonApp } from "../main.ts";

const share = svg`<g fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M-6-3h-3v13H9V-3H6"/><path d="M0 4v-15M-5-6l5-5 5 5"/></g>`;

/** Each picture is the part of the iPhone screen to look for. */
const pictures = [
  svg`<rect x="8" y="34" width="184" height="42" rx="21" fill="#fcfdff"/>
    <rect x="62" y="47" width="76" height="16" rx="8" fill="#e3e8f0"/>
    <circle cx="32" cy="55" r="17" fill="#f2bd6b"/>
    <path d="M25 49h14M25 55h14M25 61h9" fill="none" stroke="#1a1830" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="168" cy="55" r="17" fill="#f2bd6b"/>
    <g fill="#1a1830"><circle cx="161" cy="55" r="2.3"/><circle cx="168" cy="55" r="2.3"/><circle cx="175" cy="55" r="2.3"/></g>`,
  svg`<rect x="8" y="22" width="184" height="66" rx="16" fill="#fcfdff"/>
    <rect x="14" y="28" width="172" height="54" rx="12" fill="#f2bd6b"/>
    <g transform="translate(40 55)" color="#1a1830">${share}</g>
    <text x="64" y="61" font-size="18" font-weight="700" fill="#1a1830">Share</text>`,
  svg`<rect x="8" y="22" width="184" height="66" rx="16" fill="#fcfdff"/>
    <rect x="14" y="28" width="172" height="54" rx="12" fill="#f2bd6b"/>
    <g fill="none" stroke="#1a1830" stroke-width="2.2" stroke-linecap="round"><rect x="24" y="46" width="18" height="18" rx="4"/><path d="M33 51v8M29 55h8"/></g>
    <text x="50" y="60" font-size="13" font-weight="700" fill="#1a1830">Add to Home Screen</text>`,
  svg`<rect width="200" height="110" fill="#4f669c"/><g fill="#e3e8f0" opacity="0.4"><rect x="14" y="30" width="50" height="50" rx="12"/><rect x="136" y="30" width="50" height="50" rx="12"/></g>
    <image href="/icons/icon-192.png" x="73" y="24" width="54" height="54" clip-path="inset(0 round 12px)"/>
    <text x="100" y="97" font-size="13" font-weight="600" fill="#f5efe3" text-anchor="middle">Talon</text>`,
];
const captions = [
  "Tap ☰ or •••",
  "Tap Share",
  "Tap View More, then Add to Home Screen",
  "Open Talon here",
];

const menuPictures = [
  svg`<rect x="8" y="34" width="184" height="42" rx="21" fill="#fcfdff"/><rect x="22" y="47" width="112" height="16" rx="8" fill="#e3e8f0"/>
    <circle cx="168" cy="55" r="17" fill="#f2bd6b"/><g fill="#1a1830"><circle cx="168" cy="48" r="2.3"/><circle cx="168" cy="55" r="2.3"/><circle cx="168" cy="62" r="2.3"/></g>`,
  pictures[2]!,
];
const menuCaptions = ["Tap ⋮", "Tap Add to Home screen"];

/** Shown before a school is linked, because the installed app needs its own sign-in. */
export function installView(app: TalonApp): TemplateResult {
  const steps = app.installing === "steps";
  const menu = app.installing === "menu";
  // Only Apple gives the installed app its own storage. Chrome's app shares the browser's.
  const why = !steps
    ? "It opens from your Home screen, full screen."
    : app.linkedAccounts.length
      ? "The app keeps its own sign-in and plans, so you'll link your school there once more."
      : "Then you only sign in once, inside the app.";
  return html`<dialog
    class="install"
    aria-labelledby="install-title"
    @cancel=${(e: Event) => {
      e.preventDefault();
      app.closeInstall();
    }}
  >
    <h2 id="install-title">${steps ? "Install Talon first" : "Install Talon"}</h2>
    <p>${why}</p>
    ${
      steps || menu
        ? html`<ol class="install-steps">
              ${(menu ? menuPictures : pictures).map(
                (picture, i) =>
                  html`<li>
                    <svg viewBox="0 0 200 110" aria-hidden="true" focusable="false">${picture}</svg>
                    <span>${(menu ? menuCaptions : captions)[i]}</span>
                  </li>`,
              )}
            </ol>
            ${steps ? html`<p class="install-note">These are Safari's buttons, at the bottom of the screen.</p>` : nothing}
            <button class="primary" @click=${app.closeInstall}>Got it</button>`
        : html`<img src="/icons/icon-192.png" alt="" width="96" height="96" />
            <button class="primary" @click=${app.install}>Install</button>
            <button class="link" @click=${app.closeInstall}>Not now</button>`
    }
  </dialog>`;
}
