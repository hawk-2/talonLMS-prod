import { css } from "lit";

export const installStyles = css`
  .install {
    box-sizing: border-box;
    width: min(calc(100vw - 28px), 420px);
    max-height: calc(100dvh - 32px);
    padding: 22px 18px 16px;
    overflow-y: auto;
    color: var(--ink);
    background: var(--page);
    border: 0;
    border-radius: 22px;
    box-shadow: 0 24px 60px rgb(11 20 40 / 0.45);
  }
  .install::backdrop {
    background: rgb(11 20 40 / 0.6);
  }
  .install h2 {
    font-size: 22px;
  }
  .feed {
    margin: 0 0 20px;
    padding-bottom: 20px;
    border-bottom: 1px solid var(--rule);
  }
  .feed .warning {
    margin: 10px 0;
  }
  .feed summary {
    min-height: 44px;
    font-weight: 600;
    line-height: 44px;
  }
  .feed .install-steps {
    max-width: 420px;
    margin-top: 14px;
  }
  .feed-from {
    display: flex;
    gap: 8px;
  }
  .feed-from [aria-pressed="true"] {
    color: var(--page);
    background: var(--ink);
  }
  .install-steps {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
    margin: 0 0 12px;
    padding: 0;
    list-style: none;
  }
  .install-steps svg {
    display: block;
    width: 100%;
    background: var(--night-bg);
    border-radius: 12px;
  }
  .install-steps span {
    display: block;
    margin-top: 6px;
    font-size: 15px;
    font-weight: 600;
    line-height: 1.3;
    text-align: center;
  }
  .install-note {
    font-size: 14px;
    color: var(--ink-muted);
  }
  .install img {
    display: block;
    margin: 8px auto 20px;
    border-radius: 22px;
  }
  .install button {
    width: 100%;
    min-height: 50px;
    margin: 4px 0 0;
  }
  .get-extension {
    width: min(calc(100vw - 28px), 560px);
  }
  .get-extension .install-steps button {
    width: auto;
    min-height: 44px;
    margin-top: 6px;
    padding: 0 14px;
  }
  .get-extension a {
    color: var(--ink);
  }
  .ask-log h3 {
    margin: 18px 0 8px;
    font-size: 16px;
  }
  .ask-log ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .ask-log li {
    display: flex;
    gap: 10px;
    padding: 4px 0;
  }
  .ask-log li::before {
    flex: none;
    width: 1em;
    font-weight: 700;
    content: "✓" / "";
  }
  .ask-log .left-out li::before {
    color: var(--ember-ink);
    content: "✕" / "";
  }
  .ask-log .install-note {
    margin: 18px 0 14px;
  }
`;
