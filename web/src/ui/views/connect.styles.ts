import { css } from "lit";

/* Linking a school, and settings. Tokens come from styles.ts. */
export const connectStyles = css`
  .connect {
    /* This screen has no phone nav, so its action bar sits at the very bottom. */
    --bottom-nav-height: 0px;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 320px;
    align-items: start;
    gap: 32px 64px;
  }
  .connect .lead {
    max-width: 34em;
    margin: 0 0 16px;
  }
  .settings {
    max-width: 760px;
  }
  /* A link, because it leaves Talon. Drawn like the buttons beside it. */
  .report-bug {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    min-height: 48px;
    margin-bottom: 16px;
    padding: 12px 18px;
    font: 600 16px/1.2 var(--font-body);
    color: var(--fg);
    text-decoration: none;
    background: var(--btn-bg);
    border: 1px solid var(--btn-border);
    border-radius: var(--radius);
  }
  .report-bug:focus-visible {
    outline: var(--focus-width) solid var(--gold);
    outline-offset: 2px;
  }
  .settings h2:not(:first-child) {
    margin-top: 40px;
  }
  .connect .note,
  .settings .note,
  .account-state {
    color: var(--fg-muted);
  }
  .connect:focus {
    outline: none;
  }
  /* One button for each school service */
  .schools {
    display: grid;
    gap: 12px;
    max-width: 750px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .schools + .note {
    margin-top: 16px;
  }
  .schools + .note a {
    display: inline-block;
    padding: 8px 0;
  }
  .schools .warning {
    margin: 8px 0 4px;
  }
  .school {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 4px 16px;
    box-sizing: border-box;
    width: 100%;
    min-height: 68px;
    margin: 0;
    padding: 12px 20px;
    font: 700 var(--quiz-answer-size) / 1.3 var(--font-body);
    text-align: left;
    overflow-wrap: anywhere;
    border-radius: var(--radius);
  }
  .school:hover {
    background: var(--fixed);
  }
  .school:active {
    background: var(--band);
  }
  @media (prefers-reduced-motion: no-preference) {
    .school {
      transition:
        background-color 0.15s,
        border-color 0.15s;
    }
  }
  .school b {
    font-size: var(--heading-size);
    font-weight: 600;
  }
  .school svg {
    flex: none;
  }
  .school:is(.done, .off) {
    flex-wrap: wrap;
    color: var(--fg-muted);
    border: 1px dashed var(--rule);
  }
  .school.off span {
    flex-basis: 100%;
  }
  .school.done b {
    color: var(--fg);
  }
  .settings button,
  .connect-side button {
    min-height: 48px;
  }
  /* Linked accounts, in Settings */
  .connect .note a {
    color: inherit;
  }
  .accounts {
    margin: 0 0 16px;
    padding: 0;
    list-style: none;
  }
  .account {
    padding: 20px 0;
    border-top: 1px solid var(--rule);
  }
  .account:first-child {
    padding-top: 0;
    border-top: 0;
  }
  .account:last-child {
    border-bottom: 1px solid var(--rule);
  }
  .account h3 {
    margin: 0 0 6px;
    font-size: var(--heading-size);
  }
  .account p {
    margin: 0;
  }
  .account-row {
    display: flex;
    align-items: center;
    gap: 16px;
  }
  .account-row > div {
    flex: 1;
    min-width: 0;
  }
  .hard-list {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .hard-list label {
    display: flex;
    align-items: center;
    gap: 14px;
    min-height: 48px;
    margin: 0;
    color: var(--fg);
    border-bottom: 1px solid var(--rule);
    cursor: pointer;
  }
  .hard-list span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .hard-list input {
    flex: none;
    width: 24px;
    height: 24px;
    margin: 0;
    accent-color: var(--ink);
  }
  .connect-side h3 {
    margin: 0 0 8px;
  }
  button.link {
    border: 0;
    padding-inline: 0;
    background: none;
    text-decoration: underline;
  }
  /* The talon, drawn like the app's icon. */
  .settings-button {
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 46px;
    height: 46px;
    margin: 0;
    padding: 0;
    color: var(--gold);
    background: var(--night-bg);
    border: 0;
    border-radius: 13px;
  }
  .app[data-theme="night"] .settings-button {
    background: var(--night-raised);
  }
  .settings-button[aria-pressed="true"] {
    outline: 2px solid var(--gold);
    outline-offset: 2px;
  }
  @media (max-width: 899.98px) {
    .connect {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  /* Signing in with a pasted address */
  .paste-guide {
    grid-column: 1 / -1;
    width: 100%;
    max-width: 480px;
  }
  .paste-guide h2 {
    margin-bottom: 14px;
  }
  .paste-guide .install-steps {
    margin-bottom: 16px;
    counter-reset: step;
  }
  .paste-guide .install-steps span {
    font-size: 14px;
  }
  .paste-guide .install-steps span::before {
    counter-increment: step;
    content: counter(step) ". ";
  }
  .paste-link {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    gap: 8px;
    align-items: center;
  }
  .paste-link input,
  .paste-link button,
  .paste-link .open,
  .paste-guide form input,
  .paste-guide form button {
    box-sizing: border-box;
    min-height: 44px;
    margin: 0;
  }
  .paste-link input {
    width: 100%;
    color: var(--fg-muted);
  }
  .paste-link .open {
    display: flex;
    align-items: center;
    padding: 0 16px;
    font-size: 16px;
    font-weight: 600;
    color: var(--page);
    text-decoration: none;
    white-space: nowrap;
    background: var(--ink);
    border-radius: var(--radius);
  }
  .paste-link .open:hover {
    background: var(--night-raised);
  }
  .paste-link .open:active {
    background: var(--night-surface);
  }
  .paste-link button {
    display: grid;
    white-space: nowrap;
  }
  .paste-link button span {
    grid-area: 1 / 1;
  }
  .paste-link button:not([data-copied]) .after,
  .paste-link button[data-copied] .before {
    visibility: hidden;
  }
  @media (max-width: 479.98px) {
    .paste-link {
      grid-template-columns: 1fr 1fr;
    }
    .paste-link .open {
      justify-content: center;
    }
    .paste-link input {
      grid-column: 1 / -1;
      grid-row: 2;
    }
  }
  .paste-guide form {
    margin: 12px 0;
  }
  .link-guide .manual {
    flex-basis: 100%;
    text-align: left;
  }
  .link-guide [role="status"] {
    margin: 0 0 12px;
  }
  .paste-guide form input {
    display: block;
    width: 100%;
    margin-top: 6px;
  }
  .paste-guide .actions {
    flex-wrap: wrap;
    gap: 8px 20px;
    margin-top: 12px;
  }
  .paste-guide .note {
    margin: 0;
    font-size: 14px;
  }

  /* On a wide screen the hawk fills the page, and signing in is a square card on the right. */
  .front-title {
    display: none;
  }
  @media (min-width: 900px) {
    .app[data-front] {
      --square: clamp(430px, 34vw, 560px);
      --edge: clamp(28px, 5vw, 150px);
      --free: calc(100vw - var(--square) - var(--edge));
      --hawk: min(calc(var(--free) * 0.88), 76vh);
      --roof: calc(var(--hawk-middle) - 4vw);
      --building: calc(var(--free) * 1.25);
      --hawk-top: calc(58vh - var(--hawk) * 0.71);
      --hawk-middle: calc(var(--free) / 2);
    }
    .band.with-hawk.front {
      position: fixed;
      inset: 0;
      z-index: 0;
      height: auto;
    }
    .band.front .page-title {
      display: none;
    }
    .band.front .sky-backdrop {
      --city-h: 20vh;
      --ground: 0px;
    }
    .band.with-hawk.front .city {
      display: flex;
    }
    .band.with-hawk.front .disc {
      left: calc(var(--free) * 0.88);
      display: block;
    }
    /* The same scene the other way round. */
    .app[data-side="left"] {
      --hawk-middle: calc(100vw - var(--free) / 2);
      --roof: calc(var(--free) * 0.75 + 4vw);
    }
    .app[data-side="left"] .band.with-hawk.front .disc {
      left: calc(100vw - var(--free) * 0.88);
    }
    .app[data-front][data-side="left"] main {
      margin: auto auto auto var(--edge);
    }
    .app[data-front] main {
      position: relative;
      z-index: 1;
      display: flex;
      flex: none;
      flex-direction: column;
      width: var(--square);
      min-height: var(--square);
      max-height: calc(100vh - 40px);
      margin: auto var(--edge) auto auto;
      padding: 26px 32px;
      overflow-y: auto;
      background: var(--page);
      border-radius: 22px;
      box-shadow: 0 24px 60px rgb(11 20 40 / 0.45);
    }
    .front-title {
      display: block;
      margin: 0 0 18px;
      font: 400 27px/1.15 var(--font-display);
    }
    .app[data-front] .connect {
      flex: 1;
      grid-template-columns: minmax(0, 1fr);
      align-content: space-between;
      gap: 18px;
    }
    /* Shorter pictures on a short screen, so the whole guide fits. */
    .app[data-front] .paste-guide {
      max-width: none;
    }
    .app[data-front] .install-steps svg {
      height: clamp(64px, 12.5vh, 118px);
    }
    .app[data-front] .link-guide .install-steps svg {
      height: clamp(44px, 8vh, 100px);
    }
    .app[data-front] .paste-guide .note,
    .app[data-front] .paste-guide form,
    .app[data-front] .paste-guide .install-steps {
      margin-bottom: 10px;
    }
    .app[data-front] .paste-guide .note {
      margin-bottom: 0;
    }
    .app[data-front] .school {
      min-height: 76px;
    }
    .app[data-front] .connect-side button {
      font-size: 15px;
    }
    .app[data-front] .connect .note {
      margin: 0;
      font-size: 14px;
    }
    .app[data-front] .connect-side {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px 14px;
      padding: 0;
      background: none;
      border: 0;
      box-shadow: none;
    }
    .app[data-front] .connect-side h3 {
      display: none;
    }
    .app[data-front] .connect-side button {
      margin: 0;
    }
    .app[data-front] .action-bar {
      position: static;
      height: auto;
      padding: 0;
      background: none;
      border: 0;
    }
    .app[data-front] .action-bar button {
      width: 100%;
    }
  }
`;
