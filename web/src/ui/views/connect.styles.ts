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
  .settings h2:not(:first-child) {
    margin-top: 40px;
  }
  .connect .note,
  .settings .note,
  .account-state {
    color: var(--fg-muted);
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
  .account p + button {
    margin-top: 12px;
  }
  .account .warning {
    margin: 8px 0 12px;
  }
  .account form {
    display: grid;
    gap: 12px;
    max-width: 420px;
    justify-items: start;
  }
  .account label,
  .account input {
    width: 100%;
  }
  .account input,
  .account button,
  .settings button,
  .connect-side button {
    min-height: 48px;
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
`;
