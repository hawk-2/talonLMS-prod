/* Hallmark · Topics: class list beside an open class (Workbench) · theme: Talon night (existing tokens) · anchor hue: gold
 * states: default · hover · focus · active · disabled (answered) · error (wrong) · success (right) */
import { css } from "lit";

export const topicsStyles = css`
  .topics {
    padding-top: 10px;
  }
  .topics ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .topics h4 {
    margin: 0 0 10px;
    font: 600 18px/1.3 var(--font-body);
    color: var(--night-text);
  }
  .topics .lead-note {
    margin: 0;
    color: var(--night-muted);
  }
  .class-list li {
    border-top: 1px solid var(--night-divider);
  }
  .class-row {
    display: grid;
    grid-template-columns: 14px minmax(0, 1fr) auto;
    column-gap: 14px;
    align-items: center;
    width: 100%;
    min-height: 76px;
    margin: 0;
    padding: 12px 10px;
    text-align: left;
    background: none;
    border: 0;
    border-radius: 0;
  }
  .class-row:hover {
    background: var(--night-surface);
  }
  .class-row:active,
  .class-row[aria-current="true"] {
    background: var(--night-raised);
  }
  .class-row .swatch {
    grid-row: 1 / 3;
    width: 14px;
    height: 44px;
    border-radius: 4px;
  }
  .class-row .name {
    font-size: 18px;
    font-weight: 600;
    line-height: 1.3;
    color: var(--night-text);
    overflow-wrap: anywhere;
  }
  .class-note {
    grid-area: 2 / 2;
    font-size: 15px;
    font-weight: 500;
    color: var(--night-muted);
  }
  .class-note.due {
    color: var(--gold);
  }
  .mini-stars {
    grid-area: 1 / 3 / 3 / 4;
    display: flex;
  }
  .mini-stars svg {
    width: 18px;
    height: 18px;
    fill: none;
    stroke: var(--night-muted);
    stroke-width: 2;
  }
  .mini-stars svg.lit {
    fill: var(--gold);
    stroke: var(--gold);
  }

  .class-page header {
    display: flex;
    flex-wrap: wrap;
    gap: 16px 32px;
    align-items: center;
    justify-content: space-between;
    margin-bottom: 32px;
  }
  .class-page h3 {
    min-width: 0;
    margin: 0;
    font: 400 clamp(24px, 3.4vw, 52px) / 1.15 var(--font-display);
    color: var(--night-text);
    overflow-wrap: anywhere;
    outline: none;
  }
  .class-page header button {
    min-height: 52px;
    margin: 0;
    padding: 0 24px;
    white-space: nowrap;
  }
  .topics .link {
    min-height: 44px;
    margin: 0 0 8px;
    padding: 0;
    color: var(--night-muted);
    background: none;
    border: 0;
    text-decoration: underline;
  }
  .class-parts {
    display: grid;
    gap: 36px;
  }
  .class-part h4:not(:first-child) {
    margin-top: 32px;
  }
  .class-work li {
    border-top: 1px solid var(--night-divider);
  }
  .work-link {
    display: grid;
    gap: 2px;
    width: 100%;
    min-height: 64px;
    margin: 0;
    padding: 12px 0;
    text-align: left;
    color: var(--night-muted);
    background: none;
    border: 0;
    border-radius: 0;
  }
  .work-link strong {
    font-size: 17px;
    line-height: 1.3;
    color: var(--night-text);
    overflow-wrap: anywhere;
  }
  .work-link span {
    font-size: 15px;
    font-weight: 500;
  }
  .work-link:hover {
    background: none;
  }
  .work-link:hover strong {
    text-decoration: underline;
  }
  .work-link:active strong {
    color: var(--gold);
  }

  .practice {
    max-width: 820px;
  }
  .practice-count {
    margin: 0 0 8px;
    font-weight: 600;
    color: var(--night-muted);
  }
  .practice h4 {
    margin-bottom: 24px;
    font-size: clamp(20px, 2.2vw, 30px);
    overflow-wrap: anywhere;
  }
  .practice-choices {
    display: grid;
    gap: 10px;
    margin-bottom: 20px;
  }
  .practice-choices button {
    display: flex;
    gap: 16px;
    align-items: center;
    justify-content: space-between;
    min-height: 60px;
    margin: 0;
    padding: 12px 18px;
    font-size: 17px;
    text-align: left;
    overflow-wrap: anywhere;
  }
  .practice-choices button:hover:not(:disabled) {
    background: var(--night-raised);
  }
  .practice-choices .right {
    color: var(--gold);
    border-color: var(--gold);
    opacity: 1;
  }
  .practice-choices .wrong {
    opacity: 1;
  }
  .practice .mark {
    flex: none;
    font-size: 14px;
  }
  .practice > .primary {
    min-height: 52px;
    margin: 0;
    padding: 0 28px;
  }

  /* A wide screen keeps every class in view beside the open one. */
  @media (min-width: 900px) {
    .tab-scene.topics-scene .sky-backdrop {
      --ground: 0px;
      --city-h: 24vh;
    }
    .tab-scene.topics-scene .sky-backdrop .city {
      display: flex;
    }
    .tab-scene.topics-scene .sky-backdrop .sky {
      opacity: 0.6;
    }
    .topics {
      display: grid;
      grid-template-columns: minmax(300px, 4fr) minmax(0, 9fr);
      column-gap: clamp(40px, 5vw, 96px);
      align-items: start;
      min-height: calc(100svh - 110px);
      padding-top: 24px;
    }
    .class-list {
      position: sticky;
      top: 24px;
      max-height: calc(100svh - 110px);
      overflow-y: auto;
    }
    .class-row {
      min-height: 88px;
      padding-inline: 16px;
    }
    .class-row .name {
      font-size: 20px;
    }
    .class-page header {
      margin-bottom: 44px;
    }
    .class-parts {
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: clamp(40px, 4vw, 80px);
    }
    .topics h4 {
      font-size: 20px;
    }
    .class-part .stars-list .name,
    .work-link strong {
      font-size: 19px;
    }
    .practice h4 {
      font-size: clamp(24px, 2.2vw, 30px);
    }
  }

  @media (min-width: 1800px) {
    .topics {
      grid-template-columns: minmax(0, 4fr) minmax(0, 9fr);
      padding-top: 48px;
    }
    .class-row {
      min-height: 124px;
      padding-inline: 24px;
    }
    .class-row .swatch {
      height: 64px;
    }
    .class-row .name {
      font-size: 26px;
    }
    .class-note,
    .topics .lead-note,
    .topics .status,
    .work-link span {
      font-size: 19px;
    }
    .mini-stars svg {
      width: 26px;
      height: 26px;
    }
    .class-page h3 {
      font-size: 68px;
    }
    .class-page header {
      margin-bottom: 64px;
    }
    .class-page header button,
    .practice > .primary {
      min-height: 64px;
      padding-inline: 34px;
      font-size: 20px;
    }
    .topics h4 {
      font-size: 26px;
    }
    .class-part .stars-list .name,
    .work-link strong {
      font-size: 25px;
    }
    .practice {
      max-width: 1080px;
    }
    .practice h4 {
      font-size: 38px;
    }
    .practice-choices button {
      min-height: 76px;
      font-size: 22px;
    }
    .practice p {
      font-size: 20px;
    }
  }
`;
