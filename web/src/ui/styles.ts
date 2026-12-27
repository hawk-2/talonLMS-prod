import { css } from "lit";

/*
 * Tokens live on :host so they inherit into the calendar's shadow root.
 * Fonts are declared once in index.html (shadow DOM cannot declare them).
 */
export const styles = css`
  /* Tabs */
  .who {
    margin: 0;
    font-size: 13px;
    font-weight: 600;
    color: var(--fg-muted);
    overflow-wrap: anywhere;
    text-align: right;
  }
  nav ul {
    display: flex;
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .top-nav ul {
    gap: 28px;
  }
  .band .nav-item,
  .band .nav-item:hover:not(:disabled) {
    color: var(--fg-muted);
  }
  .band .nav-item[aria-current="page"] {
    color: var(--fg);
    box-shadow: inset 0 -3px var(--gold);
    border-radius: 0;
  }
  .nav-item {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    margin: 0;
    padding: 0;
    font: 600 16px/1.2 var(--font-body);
    color: var(--night-muted);
    background: none;
    border: 0;
  }
  .nav-item:hover:not(:disabled) {
    color: var(--night-text);
    background: none;
  }
  .nav-item[aria-current="page"],
  .nav-item[aria-current="page"]:hover {
    color: var(--gold);
  }
  .nav-item svg {
    flex: none;
  }

  /* Title row */
  .band {
    display: flex;
    align-items: center;
    gap: 32px;
    box-sizing: border-box;
    min-height: var(--band-height);
    padding: calc(8px + var(--safe-top)) max(var(--gutter), calc((100% - var(--content-width)) / 2))
      8px;
    background: var(--band-bg);
    flex: none;
  }
  .page-title {
    flex: 1;
    min-width: 0;
    margin: 0;
    font: 400 var(--title-size) / 1.1 var(--font-display);
    color: var(--title-color);
    overflow-wrap: anywhere;
  }
  .page-title.xlong {
    font-size: var(--title-size-long);
  }
  @media (max-width: 699.98px) {
    .page-title.long,
    .page-title.xlong {
      font-size: var(--title-size-long);
    }
  }

  @media (max-width: 349.98px) {
    .page-title {
      font-size: var(--title-size-long);
    }
  }
  /* Hallmark · component: header hawk · genre: atmospheric · theme: Talon's night tokens */
  .band.with-hawk {
    position: relative;
    isolation: isolate;
    align-items: flex-start;
    height: calc(216px + var(--safe-top));
    overflow: hidden;
    background: var(--night-bg);
    --title-color: var(--night-text);
    --fg: var(--night-text);
    --fg-muted: var(--night-muted);
  }
  .band.with-hawk .sky-backdrop {
    position: absolute;
  }
  .band.with-hawk .sky-backdrop {
    --city-h: 64px;
    --ground: 0px;
  }
  .band.with-hawk .disc {
    display: none;
  }
  /* The hawk's box: its width, its top and its middle. Its rooftop starts where its feet are, and
     --roof is how far left of the middle that building begins. */
  .app {
    --hawk: 152px;
    --hawk-top: calc(48px + var(--safe-top));
    --hawk-middle: 50%;
    --roof: calc(var(--hawk) * 0.6);
    --building: calc(var(--hawk) * 1.5);
  }
  .band talon-hawk,
  .band .perch {
    position: absolute;
    left: var(--hawk-middle);
    pointer-events: none;
  }
  .band talon-hawk {
    top: var(--hawk-top);
    width: var(--hawk);
    height: var(--hawk);
    margin-left: calc(var(--hawk) / -2);
  }
  /* Linking one school: the page is on the left, and the hawk is on the building across from it. */
  .app[data-side="left"] {
    --hawk-middle: 72%;
    --roof: calc(var(--hawk) * 0.9);
  }
  .band.with-hawk .skyline {
    width: 125%;
  }
  .app[data-side="left"] .band .skyline {
    transform: translateX(-20%);
  }
  .perch {
    width: var(--building);
    overflow: hidden;
  }
  .band .perch {
    top: calc(var(--hawk-top) + var(--hawk) * 0.71);
    bottom: 0;
    margin-left: calc(var(--roof) * -1);
  }
  .perch svg {
    display: block;
    width: 100%;
    height: auto;
  }
  .perch .wall {
    fill: var(--perch);
  }
  .perch .ledge {
    fill: var(--perch-ledge);
  }
  .perch .pane {
    fill: var(--perch-ledge);
    fill-opacity: 0.75;
  }
  .perch .lit {
    fill: var(--gold);
    fill-opacity: 0.8;
  }
  .app[data-opening] talon-hawk {
    visibility: hidden;
  }
  /* While the page rises, opening.ts draws the sky behind it. */
  .app[data-rising] .band {
    background: none;
  }
  .app[data-rising] .band > * {
    opacity: var(--unveil, 0);
  }
  .app[data-rising] .band > :is(.page-title, .top-nav, .who, .settings-button) {
    opacity: var(--words, 0);
  }
  /* Content */
  main {
    flex: 1;
    box-sizing: border-box;
    width: 100%;
    max-width: calc(var(--content-width) + var(--gutter) * 2);
    margin-inline: auto;
    padding: 24px var(--gutter) calc(var(--action-bar-height) + var(--bottom-nav-height) + 32px);
  }
  section {
    margin: 0;
  }
  h2,
  h3 {
    font-family: var(--font-body);
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  h2 {
    font-size: var(--heading-size);
    margin: 0 0 8px;
  }
  h3 {
    font-size: calc(var(--heading-size) * 0.85);
    margin: 20px 0 6px;
  }
  p {
    margin-block: 0 12px;
    overflow-wrap: anywhere;
  }
  ul,
  ol {
    padding-left: calc(var(--gutter) / 2 + 12px);
  }
  label {
    display: block;
    margin-block: 8px;
    font-weight: 600;
    color: var(--fg-muted);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  /* Buttons: secondary by default, gold for the one primary action */
  button.primary {
    color: var(--on-gold);
    background: var(--gold);
    border-color: var(--gold);
  }
  button:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  @media (prefers-reduced-motion: no-preference) {
    button {
      transition: background-color 0.15s;
    }
    .bottom-nav ul::before {
      transition: transform 0.42s cubic-bezier(0.22, 1, 0.36, 1);
    }
    button.nav-item {
      transition: color 0.3s cubic-bezier(0.22, 1, 0.36, 1);
    }
  }

  /* Action bar: fixed at the bottom, above the phone nav */
  .action-bar {
    position: fixed;
    inset: auto 0 var(--bottom-nav-height) 0;
    z-index: 5;
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 16px;
    box-sizing: border-box;
    height: var(--action-bar-height);
    padding: 0 max(var(--gutter), calc((100% - var(--content-width)) / 2));
    background: var(--bg);
    border-top: 1px solid var(--rule);
  }
  .action-bar button {
    min-width: 225px;
    height: 54px;
    margin: 0;
    padding: 0 18px;
  }
  .app[data-theme="night"] .action-bar {
    background: var(--night-bg);
  }
  @media (max-width: 699.98px) {
    .action-bar {
      gap: 10px;
    }
    .action-bar button {
      flex: 1;
      min-width: 0;
      height: 49px;
    }
    .action-bar .back {
      flex: 0 0 96px;
    }
  }

  /* Bottom nav: phone only */
  .bottom-nav {
    display: none;
  }
  /* A small tablet has the top tabs too, so the title gives way to them. */
  @media (min-width: 700px) and (max-width: 899.98px) {
    .app {
      --title-size: 23px;
      --title-size-long: 23px;
    }
    .band {
      gap: 16px;
    }
    .top-nav ul {
      gap: 14px;
    }
    .who {
      display: none;
    }
  }
  @media (max-width: 699.98px) {
    .top-nav {
      display: none;
    }
    .band {
      gap: 12px;
    }
    .who {
      font-size: 12px;
      max-width: 52px;
    }
    .bottom-nav {
      position: fixed;
      inset: auto 0 0 0;
      z-index: 6;
      display: block;
      box-sizing: border-box;
      height: var(--bottom-nav-height);
      padding-bottom: var(--safe-bottom);
      background: var(--night-bg);
    }
    .bottom-nav ul {
      position: relative;
      height: 100%;
    }
    /* One highlight slides between the tabs. */
    .bottom-nav ul::before {
      content: "";
      position: absolute;
      inset: 6px auto 6px 8px;
      width: calc(100% / 4 - 16px);
      background: var(--night-raised);
      border-radius: 16px;
      transform: translateX(calc(var(--tab) * (100% + 16px)));
    }
    .bottom-nav li {
      flex: 1;
    }
    .bottom-nav .nav-item {
      position: relative;
      width: 100%;
      height: 100%;
      flex-direction: column;
      justify-content: center;
      gap: 4px;
      font-size: 13px;
    }
  }

  /* Messages */
  .banner {
    margin: 0 0 16px;
    padding: 12px 16px;
    background: var(--card);
    border-radius: var(--radius);
    font-weight: 500;
  }
  .visit-form {
    margin: 0;
  }
  .visit-form textarea {
    display: block;
    box-sizing: border-box;
    width: 100%;
    margin: 6px 0 12px;
    padding: 10px 14px;
    color: var(--night-text);
    font: 500 16px/1.4 var(--font-body);
    background: var(--night-raised);
    border: 1px solid var(--night-outline);
    border-radius: var(--radius);
    resize: none;
  }
  .visit-form textarea:focus-visible {
    outline: var(--focus-width) solid var(--gold);
    outline-offset: 1px;
  }
  .visit-pages {
    margin: 0 0 4px;
    font-size: 15px;
    overflow-wrap: anywhere;
  }
  ul.visit-pages {
    margin-bottom: 12px;
  }
  .warning {
    margin: 0 0 16px;
    padding: 12px 16px;
    color: var(--ember-ink);
    background: var(--ember-card);
    border-radius: var(--radius);
    font-weight: 600;
  }

  /* Sample controls: a small collapsed panel, not product UI */
  .sample-controls {
    margin-top: 40px;
    padding: 6px 12px;
    font-size: 13px;
    color: var(--fg-muted);
    border: 1px dashed var(--rule);
    border-radius: var(--radius);
  }
  .sample-controls summary {
    cursor: pointer;
    font-weight: 600;
  }
  .sample-controls[open],
  .sample-controls details[open] {
    padding-bottom: 8px;
  }
  .sample-controls label {
    font-size: 13px;
  }
  .sample-controls label:has([type="checkbox"]) {
    display: flex;
    gap: 8px;
    align-items: center;
  }
  .sample-controls [type="checkbox"] {
    width: auto;
    margin: 0;
  }
  .sample-controls button {
    padding: 6px 10px;
    font-size: 13px;
  }
  fieldset {
    border: 1px solid var(--rule);
  }

  .num {
    font-family: var(--font-display);
    font-variant-numeric: tabular-nums;
  }
  .hawk-slot {
    width: 220px;
    height: 200px;
    margin-inline: auto;
  }
`;
