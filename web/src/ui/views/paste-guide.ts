import { html, svg, type TemplateResult } from "lit";
import type { TalonApp } from "../main.ts";
import type { AccountStatus } from "../live.ts";

const line = (x: number, y: number, w: number) =>
  svg`<rect x=${x} y=${y} width=${w} height="7" rx="3.5" fill="#e3e8f0"/>`;

/** Each picture is the part of the screen to look for. Gold marks where to click. */
const steps = [
  {
    caption: "Open sign-in and sign in",
    picture: svg`<rect x="42" y="14" width="116" height="82" rx="10" fill="#fcfdff"/>
      <circle cx="100" cy="34" r="9" fill="#c9d3e6"/>${line(62, 52, 76)}
      <rect x="62" y="68" width="76" height="17" rx="6" fill="#f2bd6b"/>
      <text x="100" y="80.500" font-size="10.500" font-weight="700" fill="#1a1830" text-anchor="middle">Sign in</text>`,
  },
  {
    caption: "An error page means it worked",
    picture: svg`<rect x="42" y="14" width="116" height="82" rx="10" fill="#fcfdff"/>
      <path d="M100 26 115 52H85Z" fill="none" stroke="#a8431f" stroke-width="3" stroke-linejoin="round"/>
      <path d="M100 35v8M100 47.200v.1" stroke="#a8431f" stroke-width="3" stroke-linecap="round"/>
      ${line(66, 62, 68)}${line(76, 76, 48)}
      <circle cx="154" cy="90" r="14" fill="#f2bd6b"/>
      <path d="m147.500 90.500 4.500 4.500 8.500-9" fill="none" stroke="#1a1830" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  },
  {
    caption: "Copy that page's whole address",
    picture: svg`<rect x="10" y="22" width="180" height="32" rx="16" fill="#fcfdff"/>
      <rect x="20" y="29" width="160" height="18" rx="4" fill="#f2bd6b"/>
      <text x="100" y="42" font-size="10.500" font-weight="600" fill="#1a1830" text-anchor="middle">sts.sky.blackbaud.com/…</text>
      <rect x="72" y="64" width="56" height="28" rx="8" fill="#fcfdff"/>
      <text x="100" y="82.500" font-size="13" font-weight="700" fill="#1a1830" text-anchor="middle">Copy</text>`,
  },
  {
    caption: "Paste it below",
    picture: svg`<rect x="16" y="24" width="168" height="30" rx="8" fill="#fcfdff" stroke="#f2bd6b" stroke-width="3"/>
      <g fill="#1a1830">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => svg`<circle cx=${30 + i * 11} cy="39" r="3"/>`)}</g>
      <rect x="16" y="64" width="168" height="26" rx="8" fill="#f2bd6b"/>
      <text x="100" y="81.500" font-size="12" font-weight="700" fill="#1a1830" text-anchor="middle">Finish sign-in</text>`,
  },
];

/** Copies the link, or selects it where the browser won't let a page copy. */
async function copy(e: Event) {
  const button = e.currentTarget as HTMLButtonElement;
  const field = button.closest("section")!.querySelector<HTMLInputElement>("input[readonly]")!;
  try {
    await navigator.clipboard.writeText(field.value);
    button.dataset.copied = "";
    setTimeout(() => delete button.dataset.copied, 2000);
  } catch {
    field.focus();
    field.select();
  }
}

/** Signing in through a normal tab, then bringing back the address it ends on. */
export function pasteGuide(app: TalonApp, account: AccountStatus): TemplateResult {
  return html`<div class="paste-guide">
    <h2>Sign in with a link</h2>
    <ol class="install-steps">
      ${steps.map(
        (step) =>
          html`<li>
            <svg viewBox="0 0 200 110" aria-hidden="true" focusable="false">${step.picture}</svg>
            <span>${step.caption}</span>
          </li>`,
      )}
    </ol>
    <section class="paste-link" aria-label="Sign-in link">
      <a class="open" href=${account.signIn.url!} target="_blank" rel="noopener noreferrer"
        >Open sign-in</a
      >
      <input
        readonly
        aria-label="Sign-in link"
        .value=${account.signIn.url!}
        @click=${(e: Event) => (e.target as HTMLInputElement).select()}
      />
      <button @click=${copy}>
        <span class="before">Copy link</span><span class="after" role="status">Copied</span>
      </button>
    </section>
    <form autocomplete="off" @submit=${(e: SubmitEvent) => app.paste(e)}>
      <label>Address from the error page<input name="callback" type="password" required /></label>
      <div class="actions">
        <button class="primary" ?disabled=${app.linking}>Finish sign-in</button>
        <button
          type="button"
          class="link"
          aria-label="Cancel ${account.name} sign-in"
          @click=${() => app.cancelLink(account.id)}
        >
          Cancel
        </button>
      </div>
    </form>
    <p class="note">Keep both addresses private. They stop working after 10 minutes.</p>
  </div>`;
}
