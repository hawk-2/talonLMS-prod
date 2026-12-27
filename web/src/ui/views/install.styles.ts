import { css } from "lit";

export const installStyles = css`
  .install,
  .calendar-offer dialog {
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
  .install::backdrop,
  .calendar-offer dialog::backdrop {
    background: rgb(11 20 40 / 0.6);
  }
  .install h2,
  .calendar-offer h2 {
    font-size: 22px;
  }
  .calendar-offer {
    margin: 0 0 16px;
  }
  .calendar-offer .stack :is(button, input),
  .calendar-offer .link {
    box-sizing: border-box;
    width: 100%;
  }
  .place {
    display: flex;
    flex-wrap: wrap;
    align-items: end;
    gap: 6px 10px;
    margin: 0 0 20px;
  }
  .place label {
    flex: 1 1 200px;
    max-width: 320px;
    margin: 0;
    overflow-wrap: anywhere;
  }
  .place input {
    box-sizing: border-box;
    width: 100%;
  }
  .place button {
    margin: 0;
  }
  .place .note {
    flex-basis: 100%;
    margin: 0;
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
  .calendar-offer .install-steps,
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
    background: var(--sky-ink);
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
  .quiz-offer ul {
    margin: 0 0 16px;
    padding: 0;
    list-style: none;
    text-align: left;
  }
  .quiz-offer li {
    padding: 12px 0;
    border-top: 1px solid var(--rule);
  }
  .quiz-offer li :is(b, span) {
    display: block;
    overflow-wrap: anywhere;
  }
  .quiz-offer li span {
    font-size: 15px;
    color: var(--ink-muted);
  }
  .quiz-offer li a {
    color: inherit;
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
  .ask-alerts svg {
    display: block;
    width: 100%;
    margin-bottom: 18px;
    border-radius: 14px;
  }
  .quiz-offer .link,
  .ask-alerts .link {
    color: var(--ink);
  }
  .ask-alerts h2 {
    margin-bottom: 16px;
    text-align: center;
    text-wrap: balance;
  }
  .ask-log h2 {
    margin-bottom: 20px;
    font-size: 22px;
    line-height: 1.35;
    text-wrap: balance;
  }
`;
