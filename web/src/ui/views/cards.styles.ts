import { css } from "lit";

/* Hallmark · component: page card · genre: atmospheric · theme: Talon's night sky and day tokens */
/** On a wide screen, a day page is a card over the sky. shell.ts picks which card a page gets. */
export const cardStyles = css`
  @media (min-width: 900px) {
    .app {
      --content-width: max(1184px, 70vw);
    }
  }
  .app[data-card] {
    --edge: max(var(--gutter), calc((100vw - var(--content-width)) / 2));
    --head: 72px;
    --inset: 32px;
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    padding-bottom: 24px;
    height: 100vh;
    height: 100dvh;
    min-height: 0;
    overflow: clip;
  }
  .app[data-card] .band {
    position: static;
    isolation: auto;
    align-items: center;
    height: var(--head);
    overflow: visible;
  }
  .app[data-card] .band > :where(:not(.sr-only)) {
    position: relative;
    z-index: 1;
  }
  /* One line, sized to the space the tabs leave. */
  .app[data-card] .page-title {
    overflow: hidden;
    font-size: clamp(20px, calc((100vw - var(--edge) * 2 - 600px) / 12.5), var(--title-size));
    line-height: 1.3;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .app[data-card] .band .sky-backdrop {
    --city-h: 20vh;
    --ground: 0px;
    position: fixed;
    z-index: 0;
  }
  .app[data-card] .band .city {
    display: flex;
  }
  .app[data-card] .band :where(talon-hawk, .perch) {
    position: fixed;
    z-index: 0;
  }
  .app[data-card] main {
    position: relative;
    z-index: 1;
    display: flex;
    flex: 0 1 auto;
    flex-direction: column;
    width: var(--sheet);
    max-width: none;
    min-height: 0;
    margin: auto;
    padding: 28px var(--inset) 0;
    overflow-y: auto;
    overscroll-behavior: contain;
    background: var(--page);
    border-radius: 22px;
    box-shadow: 0 24px 60px rgb(11 20 40 / 0.45);
  }
  .app[data-card] main:not(:has(.action-bar)) {
    padding-bottom: 28px;
  }
  /* The page's parts sit in the card itself, so its buttons can stay at the bottom of it. */
  .app[data-card] main > section {
    display: contents;
  }
  .app[data-card] main > *,
  .app[data-card] main > section > * {
    flex: none;
    max-width: none;
  }
  .app[data-card] .action-bar {
    position: sticky;
    inset: auto;
    bottom: 0;
    order: 9;
    margin: auto calc(var(--inset) * -1) 0;
    padding: 0 var(--inset);
  }
  .app[data-card] .action-bar button {
    flex: 1;
    min-width: 0;
  }
  .app[data-card] .action-bar .back {
    flex: 0 0 120px;
  }
  /* Room between the last thing in the card and its buttons. */
  .app[data-card] main > section:has(.action-bar)::after {
    order: 8;
    flex: none;
    height: 24px;
    content: "";
  }
  .app[data-card] .sample-controls {
    margin: 24px 0 0;
  }
  .app[data-card] .settings > h2:not(:first-child) {
    margin-top: 28px;
  }
  .app[data-card] .settings > button {
    margin-inline: 0;
  }

  /* Beside the hawk, which fills the rest of the sky */
  .app[data-card="side"] {
    --sheet: clamp(440px, 40vw, 700px);
    --free: calc(100vw - var(--sheet) - var(--edge));
    --hawk: min(calc(var(--free) * 0.88), calc((100vh - var(--head)) * 0.8));
    --roof: calc(var(--hawk-middle) - 4vw);
    --building: calc(var(--free) * 1.25);
    --hawk-top: calc((100vh + var(--head)) * 0.52 - var(--hawk) * 0.71);
    --hawk-middle: calc(var(--free) / 2);
  }
  .app[data-card="side"] main {
    min-height: min(440px, calc(100vh - var(--head) - 24px));
    margin: auto var(--edge) auto auto;
  }
  .app[data-card="side"] .band .disc {
    left: calc(var(--free) * 0.88);
    display: block;
  }

  /* The plan keeps the full width for its timeline, and a small hawk lands on the top of its card. */
  .app[data-card="full"] {
    --hawk: clamp(150px, min(16vw, 24vh), 340px);
    --above: calc(var(--hawk) * 0.4);
    --hawk-top: calc(var(--head) + var(--above) - var(--hawk) * 0.71 + 4px);
    --sheet: calc(100vw - var(--edge) * 2 + var(--inset) * 2);
    --calendar-view: calc(100dvh - var(--head) - var(--above) - var(--action-bar-height) - 24px);
  }
  .app[data-card="full"] main {
    flex: 1 1 auto;
    margin: var(--above) auto 0;
    padding-top: 20px;
  }
  .app[data-card="full"] .band .perch {
    display: none;
  }
  .app[data-card="full"] .action-bar button {
    flex: 0 0 225px;
  }

  /* Questions sit alone in the middle, with nothing moving around them. */
  .app[data-card="middle"] {
    --sheet: min(800px, calc(100vw - var(--edge) * 2));
  }
  .app[data-card="middle"] .band .disc {
    left: 92%;
    display: block;
  }
  .app[data-card="middle"] .result-list {
    grid-template-columns: minmax(0, 1fr);
  }
`;
