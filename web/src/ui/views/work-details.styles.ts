import { css } from "lit";

/* Hallmark · component: reading dialog · genre: atmospheric · theme: Talon's day tokens
 * states: default · hover · focus · active · loading (reading) · error (try again) · empty */
export const workDetailsStyles = css`
  .work-details dialog {
    width: min(1120px, calc(100vw - 32px));
    max-width: none;
    height: fit-content;
    max-height: calc(100dvh - 48px);
    margin: auto;
    padding: 0;
    overflow: hidden;
    color: var(--ink);
    background: var(--page);
    border: 0;
    border-radius: 20px;
  }
  .work-details dialog::backdrop {
    background: color-mix(in srgb, var(--night-bg) 60%, transparent);
  }
  .work-details form {
    display: flex;
    flex-direction: column;
    max-height: calc(100dvh - 48px);
    padding: 24px;
    box-sizing: border-box;
  }
  .work-details h2 {
    margin: 0 0 6px;
    color: var(--ink);
    font-size: 20px;
    line-height: 1.25;
    overflow-wrap: anywhere;
  }
  .work-details .about {
    margin: 0;
    color: var(--ink-muted);
  }
  .work-details .jumps {
    display: none;
  }
  .work-details .reading {
    flex: 1 1 auto;
    min-height: 0;
    margin: 16px 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    color: var(--ink);
    line-height: 1.5;
    overflow-wrap: anywhere;
  }
  .work-details .part + .part {
    margin-top: 24px;
    padding-top: 20px;
    border-top: 1px solid var(--line);
  }
  .work-details .part h3 {
    margin: 0 0 2px;
    font-size: 17px;
    color: var(--ink);
  }
  .work-details .part p {
    margin: 0;
  }
  .work-details .part h3 ~ p:not(.about) {
    margin-top: 12px;
  }
  .work-details .part p + .about {
    margin-top: 12px;
  }
  .work-details .add-files {
    margin-top: 24px;
  }
  .work-details .text {
    white-space: pre-wrap;
  }
  .work-details .reading a {
    color: var(--ink);
  }
  .work-details :is(.reading, .jumps) button {
    color: var(--ink);
    background: var(--page);
    border-color: var(--line);
  }
  /* A wide screen has room to read: what it is on the left, all of it on the right. */
  @media (min-width: 900px) {
    .work-details form {
      display: grid;
      grid-template-columns: 300px minmax(0, 1fr);
      grid-template-rows: minmax(0, 1fr) auto;
      column-gap: 48px;
      height: min(860px, calc(100dvh - 64px));
      padding: 40px;
    }
    .work-details header {
      min-height: 0;
      overflow-y: auto;
    }
    .work-details h2 {
      margin-bottom: 14px;
      font: 400 28px/1.2 var(--font-display);
    }
    .work-details .reading {
      grid-column: 2;
      grid-row: 1 / 3;
      margin: 0;
      padding: 0 24px 0 48px;
      font-size: 18px;
      line-height: 1.6;
      border-left: 1px solid var(--line);
    }
    .work-details .part {
      max-width: 68ch;
    }
    .work-details .part h3 {
      font-size: 20px;
    }
    .work-details .jumps {
      display: block;
      margin: 28px 0 0;
      padding: 0;
      list-style: none;
    }
    .work-details .jumps button {
      width: 100%;
      min-height: 44px;
      margin: 0;
      padding: 8px 0;
      overflow: hidden;
      text-align: left;
      text-overflow: ellipsis;
      white-space: nowrap;
      border: 0;
      border-top: 1px solid var(--line);
      border-radius: 0;
    }
    .work-details .jumps button:hover {
      text-decoration: underline;
    }
    .work-details form > .primary {
      margin: 20px 0 0;
    }
  }
`;
