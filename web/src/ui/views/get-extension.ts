import { html, nothing, svg, type TemplateResult } from "lit";
import type { TalonApp } from "../main.ts";

/** Every Chromium browser opens this, and swaps in its own name. */
const ADDRESS = "chrome://extensions";

/** Only Chromium browsers have this, and phones can't load the extension. */
const canLoad = () =>
  (navigator as { userAgentData?: { mobile: boolean } }).userAgentData?.mobile === false;

const pictures = [
  svg`<rect x="58" y="16" width="84" height="66" rx="12" fill="#f2bd6b"/>
    <path d="M100 28v28m-11-11 11 11 11-11M80 70h40" fill="none" stroke="#1a1830" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="100" y="100" font-size="12" font-weight="600" fill="#f5efe3" text-anchor="middle">talon-extension.zip</text>`,
  svg`<rect x="8" y="34" width="184" height="42" rx="21" fill="#fcfdff"/>
    <rect x="20" y="42" width="152" height="26" rx="13" fill="#f2bd6b"/>
    <text x="96" y="60" font-size="13" font-weight="700" fill="#1a1830" text-anchor="middle">${ADDRESS}</text>`,
  svg`<rect x="8" y="30" width="184" height="50" rx="12" fill="#fcfdff"/>
    <text x="22" y="60" font-size="14" font-weight="700" fill="#202b3b">Developer mode</text>
    <rect x="142" y="43" width="40" height="24" rx="12" fill="#f2bd6b"/><circle cx="170" cy="55" r="9" fill="#1a1830"/>`,
  svg`<rect x="14" y="14" width="120" height="34" rx="10" fill="#f2bd6b"/>
    <text x="74" y="36" font-size="14" font-weight="700" fill="#1a1830" text-anchor="middle">Load unpacked</text>
    <path d="M22 62h20l6 7h34a5 5 0 0 1 5 5v22H22z" fill="#fcfdff"/>
    <text x="96" y="86" font-size="12" font-weight="600" fill="#f5efe3">talon-extension</text>`,
];

const copy = async (e: Event) => {
  const button = e.currentTarget as HTMLButtonElement;
  const copied = await navigator.clipboard.writeText(ADDRESS).then(
    () => true,
    () => false,
  );
  button.textContent = copied ? "Copied" : "Copy it by hand";
};

const captions = [
  html`<a href="/talon-extension.zip" download>Download</a>, then unzip it`,
  html`Paste this in a new tab <button type="button" @click=${copy}>Copy address</button>`,
  "Turn on Developer mode",
  "Press Load unpacked and pick the folder",
];

/** What Settings says about the extension. Phones and other browsers can't use it. */
export function extensionSettings(app: TalonApp): TemplateResult | typeof nothing {
  if (!app.extensionLinked && !canLoad()) return nothing;
  return html`<h2>Browser extension</h2>
    ${
      app.extensionLinked
        ? html`<p class="note">
            <b>Connected.</b> Click Talon's toolbar icon to change your sites.
          </p>`
        : html`<p class="note">
              When you drift to a site like YouTube during a block, it offers to move your evening.
            </p>
            <button @click=${() => (app.gettingExtension = true)}>Get the extension</button>`
    }`;
}

export function getExtensionView(app: TalonApp): TemplateResult {
  const close = () => (app.gettingExtension = false);
  return html`<dialog
    class="install get-extension"
    aria-labelledby="get-extension-title"
    @cancel=${(e: Event) => {
      e.preventDefault();
      close();
    }}
  >
    <h2 id="get-extension-title">Get the extension</h2>
    <ol class="install-steps">
      ${pictures.map(
        (picture, i) =>
          html`<li>
            <svg viewBox="0 0 200 110" aria-hidden="true" focusable="false">${picture}</svg>
            <span>${captions[i]}</span>
          </li>`,
      )}
    </ol>
    <p class="install-note">
      Works in Chrome, Edge, Brave, Vivaldi and Opera. Keep the folder, because deleting it removes
      the extension.
    </p>
    <button class="primary" @click=${close}>Got it</button>
  </dialog>`;
}
