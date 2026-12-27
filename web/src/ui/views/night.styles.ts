import { css } from "lit";

/*
 * Night scenes: the running block and the end of a Flight. The sky and city sit
 * fixed behind the whole page, so the title row floats over them. Everything here is scoped to a page that holds a `.night-scene`.
 * Nothing moves except the hold-to-finish fill, which is a timer.
 */
export const nightStyles = css`
  .app:has(.night-scene) {
    isolation: isolate;
  }
  /* The header band keeps its heading (screen readers and tests rely on it) but becomes a quiet label. */
  .app:has(.night-scene) .band {
    min-height: 0;
    padding-top: calc(10px + var(--safe-top));
    padding-bottom: 0;
  }
  .app:has(.night-scene) .band .page-title {
    font: 600 13px/1.2 var(--font-body);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--night-muted);
  }

  /* Backdrop */
  .sky-backdrop {
    --city-h: 200px;
    --ground: 163px;
    position: fixed;
    inset: 0;
    z-index: -1;
    overflow: hidden;
    pointer-events: none;
    background: var(--night-bg);
  }
  .end-scene .sky-backdrop {
    --ground: calc(var(--action-bar-height) + var(--bottom-nav-height));
  }
  @media (max-width: 699.98px) {
    .sky-backdrop {
      --city-h: 150px;
      --ground: calc(204px + var(--safe-bottom));
    }
  }
  .sky-backdrop .sky,
  .sky-backdrop .veil,
  .sky-backdrop .stars {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  .sky-backdrop .veil {
    background: var(--night-bg);
  }
  .sky-backdrop .disc {
    position: absolute;
    left: 78%;
    width: 64px;
    height: 64px;
    margin: -32px 0 0 -32px;
  }
  .sky-backdrop .city {
    position: absolute;
    inset: auto 0 0 0;
    display: flex;
    flex-direction: column;
  }
  .sky-backdrop .skyline {
    position: relative;
    height: var(--city-h);
  }
  .sky-backdrop .skyline svg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  .sky-backdrop .ground {
    height: var(--ground);
    background: var(--night-bg);
  }

  /* Stage: title, time, hawk slot */
  /* The dock is taller than the page's own bottom padding; keep the sample controls clear of it. */
  .app:has(.flight-scene) .sample-controls {
    margin-bottom: 60px;
  }
  .app:has(.flight-scene.asks) .sample-controls {
    margin-bottom: 118px;
  }
  .night-scene {
    --hold-h: 51px;
    --dock-h: calc(var(--hold-h) + 10px + var(--action-bar-height) + var(--bottom-nav-height));
  }
  /* The end of a Flight: a small hawk and the answers together, so nothing waits below the fold. */
  .night-scene.end-scene .hawk-slot {
    position: static;
    width: auto;
    height: auto;
    margin: 0;
    --hawk: min(200px, 26vh);
  }
  .night-scene.end-scene .hawk-slot talon-hawk {
    margin: 0 auto;
  }
  /* The rooftop stops where the answers start. */
  .night-scene.end-scene .hawk-slot .perch {
    height: calc(var(--hawk) * 0.29);
  }
  .night-scene.end-scene .after {
    padding: 20px 0 24px;
  }
  .night-scene.end-scene .block-title {
    margin-bottom: 16px;
  }
  .end-scene .finished {
    margin: 16px 0 0;
    padding: 4px 18px;
    list-style: none;
    background: var(--night-bg);
    border: 1px solid var(--night-divider);
    border-radius: var(--radius);
  }
  .end-scene .finished li {
    display: flex;
    gap: 12px;
    padding: 12px 0;
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .end-scene .finished li + li {
    border-top: 1px solid var(--night-divider);
  }
  .end-scene .finished li::before {
    flex: none;
    width: 6px;
    height: 11px;
    margin: 3px 4px 0;
    border: solid var(--gold);
    border-width: 0 2px 2px 0;
    content: "";
    transform: rotate(45deg);
  }
  @media (min-width: 900px) {
    .night-scene.end-scene {
      display: grid;
      grid-template-columns: minmax(0, 560px) minmax(0, 1fr);
      gap: 48px;
      align-items: center;
      min-height: calc(100svh - 190px - var(--action-bar-height));
    }
    .night-scene.end-scene .after {
      grid-area: 1 / 1;
      padding: 0;
      background: none;
      box-shadow: none;
      clip-path: none;
    }
    .night-scene.end-scene .hawk-slot {
      grid-area: 1 / 2;
      --hawk: min(34vw, 62vh);
      --building: calc(var(--hawk) * 1.25);
    }
    /* Beside the answers, it runs all the way down. */
    .night-scene.end-scene .hawk-slot .perch {
      --down: calc(50svh + 55px - var(--hawk) * 0.21);
      height: var(--down);
      margin-bottom: calc(var(--hawk) * 0.29 - var(--down));
    }
  }
  .night-scene.end-scene {
    --hold-h: 0px;
    --dock-h: calc(var(--action-bar-height) + var(--bottom-nav-height));
  }
  .night-scene .stage {
    position: relative;
    min-height: 260px;
    padding-bottom: 24px;
  }
  /* While a block runs, the stage fills the screen above the actions so the city shows under it. */
  .night-scene.tall .stage {
    min-height: calc(100svh - var(--safe-top) - 80px - var(--dock-h));
  }
  /* What follows the stage sits on a solid panel, full width, so it never fights the skyline. */
  .night-scene.tall .after {
    padding-top: calc(var(--hold-h) + 26px);
  }
  .night-scene .after {
    position: relative;
    padding: 12px 0 16px;
    background: var(--night-bg);
    box-shadow: 0 0 0 100vmax var(--night-bg);
    clip-path: inset(0 -100vmax);
  }
  .night-scene .block-title {
    margin: 0;
    font: 400 21px/1.2 var(--font-display);
    color: var(--night-text);
    overflow-wrap: anywhere;
  }
  .night-scene .time-label {
    margin: 6px 0 0;
    font-size: 14px;
    font-weight: 600;
    color: var(--night-muted);
  }
  .night-scene .digits {
    display: flex;
    margin: 18px 0 0;
    font: 400 var(--timer-size) / 1 var(--font-display);
    color: var(--night-text);
  }
  .night-scene .digits .cell {
    display: inline-block;
    width: 0.86em;
    text-align: center;
  }
  .night-scene .digits .colon {
    display: inline-block;
    width: 0.4em;
    text-align: center;
  }
  .night-scene .planned {
    margin: 12px 0 0;
    font-size: 16px;
    color: var(--night-muted);
  }
  .night-scene .planned .num {
    font-size: 20px;
    font-weight: 400;
    margin-right: 4px;
  }
  .night-scene .hawk-slot {
    display: flow-root;
    height: 0;
    margin-top: 28px;
    pointer-events: none;
  }
  /* Its canvas fills the nearest positioned box, which has to be this one. */
  .hawk-slot {
    --hawk: min(300px, 76vw);
    --roof: calc(var(--hawk) * 0.6);
    --building: calc(var(--hawk) * 1.5);
  }
  .hawk-slot talon-hawk {
    position: relative;
    z-index: 1;
    display: block;
    width: var(--hawk);
    aspect-ratio: 1;
    margin: -20px auto 0;
  }
  /* It runs on down behind what follows the stage. */
  .hawk-slot .perch {
    height: 100vh;
    margin: calc(var(--hawk) * -0.29) 0 0 calc(50% - var(--roof));
  }
  @media (max-height: 759.98px) {
    .hawk-slot {
      --hawk: 200px;
    }
    .hawk-slot talon-hawk {
      margin-top: -50px;
    }
  }
  /* The smallest phones have room for the time or the hawk, and the time matters more. */
  @media (max-height: 619.98px) {
    .hawk-slot {
      --hawk: 140px;
    }
    .hawk-slot talon-hawk {
      margin-top: 12px;
    }
    .stage-buttons:has(button) ~ .hawk-slot {
      display: none;
    }
  }
  .night-scene [data-pose="dip"] .hawk-slot {
    margin-top: 150px;
  }
  .stage-buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 14px;
  }
  /* What else moved after a typed change. It crosses the hawk's sky, so nothing jumps. */
  .flight-scene .moved-note {
    position: relative;
    z-index: 2;
    max-width: 34em;
    margin: 12px 0 0;
    font-size: 15px;
    line-height: 1.35;
  }
  .flight-scene .moved-note:empty {
    margin: 0;
  }
  @media (max-width: 699.98px) and (max-height: 699.98px) {
    .flight-scene .moved-note:not(:empty) {
      margin-top: 6px;
      font-size: 13px;
      line-height: 1.3;
    }
  }
  /* The smallest phones have no room for it. Their schedule is a tap away and has the new times. */
  @media (max-width: 699.98px) and (max-height: 619.98px) {
    .flight-scene.one-screen .moved-note {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: 0;
      overflow: hidden;
      clip-path: inset(50%);
    }
  }
  .night-scene .stage-links {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-top: 8px;
  }
  .night-scene .ghost {
    margin: 0;
    padding: 8px 12px;
    font-size: 14px;
    color: var(--night-muted);
    background: rgb(18 29 56 / 0.7);
    border-color: var(--night-divider);
  }
  /* With room for it, the schedule sits right on the sky. Between blocks it does on a phone too. */
  @media (min-width: 700px) {
    .flight-scene .after {
      background: none;
      box-shadow: none;
      clip-path: none;
    }
  }
  .flight-scene:not(:has(.dock)) .after {
    background: none;
    box-shadow: none;
    clip-path: none;
  }
  /* The sky turns orange at sunset, so the schedule's text brings its own contrast. */
  @media (min-width: 700px) {
    .flight-scene .after :is(.what, .when, .schedule-title) {
      color: var(--night-text);
      text-shadow:
        0 0 3px var(--night-bg),
        0 1px 8px var(--night-bg);
    }
  }
  .flight-scene:not(:has(.dock)) .after :is(.what, .when, .schedule-title) {
    color: var(--night-text);
    text-shadow:
      0 0 3px var(--night-bg),
      0 1px 8px var(--night-bg);
  }
  /* With no dock over it, the city stands right on the tabs, clear of a short schedule. */
  @media (max-width: 699.98px) {
    .flight-scene:not(:has(.dock)) .sky-backdrop {
      --ground: calc(var(--bottom-nav-height) + 24px);
    }
    .flight-scene:not(:has(.dock)) ul.schedule li {
      border-color: var(--night-outline);
    }
  }
  @media (min-width: 700px) and (max-width: 899.98px) {
    /* Here the schedule scrolls over the city, so its windows are out. */
    .flight-scene .sky-backdrop .city {
      display: none;
    }
    .night-scene.flight-scene.tall .stage {
      min-height: 420px;
    }
    .night-scene.flight-scene.tall .after {
      padding-top: 12px;
    }
  }
  @media (min-width: 700px) {
    .night-scene .block-title {
      font-size: 44px;
    }
    .night-scene .time-label {
      margin-top: 8px;
      font-size: 18px;
    }
    .night-scene .digits {
      margin-top: 24px;
    }
    .night-scene .planned {
      font-size: 18px;
    }
    .night-scene .hawk-slot {
      position: absolute;
      top: 90px;
      right: 8%;
      margin: 0;
    }
    .night-scene [data-pose="dip"] .hawk-slot {
      top: 190px;
      margin: 0;
    }
  }

  /* A wide screen shows it all at once: the block on the left, the night's schedule on the right. */
  @media (min-width: 900px) {
    .flight-scene {
      --room: calc(100svh - 72px - var(--dock-h));
      display: grid;
      grid-template-columns: minmax(0, 7fr) minmax(340px, 4fr);
      grid-template-rows: repeat(6, auto) minmax(0, 1fr);
      column-gap: clamp(48px, 6vw, 120px);
      min-height: var(--room);
    }
    .app:has(.flight-scene):not(:has(.sample-controls)) main {
      padding-bottom: var(--dock-h);
    }
    .flight-scene > * {
      grid-column: 1;
      min-width: 0;
    }
    .night-scene.flight-scene.tall .stage {
      grid-row: 1 / -1;
      min-height: 0;
      padding-bottom: 0;
    }
    .night-scene.flight-scene .after,
    .night-scene.flight-scene.tall .after {
      display: flex;
      grid-column: 2;
      grid-row: 1 / -1;
      flex-direction: column;
      box-sizing: border-box;
      width: auto;
      align-self: start;
      padding: 0;
    }
    /* The schedule never scrolls. fitSchedule() picks how tightly a busy night is set. */
    .flight-scene .plan .what {
      display: -webkit-box;
      overflow: hidden;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      line-clamp: 2;
    }
    .flight-scene .plan[data-fit] .what {
      -webkit-line-clamp: 1;
      line-clamp: 1;
      font-size: 17px;
      line-height: 1.25;
    }
    .flight-scene .plan[data-fit] ul.schedule li {
      padding: 6px 0;
    }
    .flight-scene .plan[data-fit="left"] li:is([data-state="done"], [data-state="moved"]) {
      display: none;
    }
    .flight-scene .plan .schedule-title:first-child {
      margin-top: 0;
      font-size: 20px;
    }
    .flight-scene .after > :is(.stage-links, .calendar-link) {
      flex: none;
      order: 1;
    }
    .flight-scene .after > .calendar-link {
      width: 100%;
      max-width: none;
      box-sizing: border-box;
      margin: 12px 0 0;
    }
    .flight-scene .stage-links {
      margin-top: 16px;
    }
    .flight-scene ul.schedule li {
      padding: 14px 0;
      border-color: var(--night-outline);
    }
    .schedule .what {
      font-size: 18px;
    }
    .flight-scene .planned .num {
      font-size: 24px;
    }
    .flight-scene .stage .hawk-slot,
    .flight-scene .stage[data-pose="dip"] .hawk-slot {
      position: static;
      margin: 0;
    }
    .flight-scene .hawk-slot talon-hawk {
      width: clamp(200px, calc(100svh - 72px - var(--dock-h) - 250px), 52vh);
      margin: -24px auto 0;
    }
    .flight-scene .sky-backdrop .disc {
      left: 52%;
    }
  }

  /* A short window gives the hawk its room back. */
  @media (min-width: 900px) and (max-height: 760px) {
    .night-scene.flight-scene .block-title {
      font-size: 26px;
    }
    .flight-scene .hawk-slot talon-hawk {
      width: 170px;
    }
  }
  @media (min-width: 1800px) {
    .night-scene.flight-scene .block-title {
      font-size: 64px;
    }
    .flight-scene {
      --timer-size: 168px;
    }
    .flight-scene .plan .schedule-title:first-child {
      font-size: 26px;
    }
    .flight-scene .plan:not([data-fit]) ul.schedule li {
      padding: 20px 0;
    }
    .flight-scene .plan:not([data-fit]) .schedule .what {
      font-size: 23px;
    }
    .flight-scene .schedule .when,
    .flight-scene .planned {
      font-size: 19px;
    }
  }

  /* A question about the last block comes first on a phone: nothing flies or floats over it. */
  @media (max-width: 699.98px) {
    .night-scene:has(> .card) .hawk-slot,
    .night-scene:has(> .card) .dock-primary {
      display: none;
    }
    .night-scene:has(> .card) .stage {
      min-height: 0;
    }
  }

  /* Cards: blocks that ended, the minutes form */
  .night-scene .card {
    margin: 0 0 12px;
    padding: 16px 18px;
    background: var(--night-surface);
    border: 1px solid var(--night-divider);
    border-radius: var(--radius);
  }
  .night-scene .card h3 {
    margin: 0 0 12px;
    font: 400 20px/1.25 var(--font-display);
    color: var(--night-text);
  }
  .night-scene .card p {
    margin: 0 0 10px;
    color: var(--night-muted);
  }
  .night-scene .card .actions button {
    margin: 0;
  }
  .night-scene .sheet label {
    margin: 0 0 8px;
    color: var(--night-muted);
  }
  .night-scene .sheet input {
    width: 100%;
    margin: 6px 0 0;
  }
  .night-scene .chips {
    display: flex;
    gap: 8px;
    margin: 8px 0 12px;
  }
  .night-scene .chips button {
    flex: 1;
    margin: 0;
    height: 48px;
    padding: 0 6px;
    white-space: nowrap;
  }
  .night-scene .chips .num {
    font-size: 18px;
    margin-right: 4px;
  }
  .night-scene .sheet .actions {
    margin-top: 12px;
  }
  .night-scene .sheet .actions button {
    margin: 0;
  }

  .night-scene textarea,
  .night-scene input {
    color-scheme: dark;
  }

  /* Between blocks */
  .night-scene .next-actions,
  .night-scene .adjust {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
    max-width: 420px;
  }
  .night-scene .next-actions {
    margin-top: 20px;
  }
  .night-scene .next-actions button {
    min-height: 52px;
    margin: 0;
    padding-inline: 10px;
  }
  /* iPhones give a time field its own width and height unless told otherwise. */
  .night-scene .adjust input {
    -webkit-appearance: none;
    appearance: none;
    min-width: 0;
    height: 50px;
    text-align: left;
  }
  .night-scene .adjust input::-webkit-date-and-time-value {
    text-align: left;
  }
  .night-scene:not(.tall) .stage:has(.next-actions, .block-title) {
    min-height: 0;
  }

  /* Schedule */
  .night-scene .schedule-title {
    margin: 24px 0 6px;
  }
  .night-scene ul.schedule {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .night-scene ul.schedule li {
    padding: 12px 0;
    font-size: 15px;
    font-weight: 500;
    color: var(--night-text);
    border-top: 1px solid var(--night-divider);
    overflow-wrap: anywhere;
  }
  .night-scene .schedule:has(.tile) li {
    display: grid;
    grid-template-columns: 44px minmax(0, 1fr) 24px;
    column-gap: 14px;
    align-items: center;
  }
  .schedule .tile {
    grid-row: 1 / 3;
    display: grid;
    place-items: center;
    height: 44px;
    color: var(--night-bg);
    border-radius: 12px;
  }
  .schedule .what {
    font-size: 16px;
    font-weight: 600;
    line-height: 1.3;
  }
  .schedule .when {
    grid-column: 2;
    color: var(--night-muted);
  }
  .schedule .add {
    grid-area: 1 / 3 / 3 / 4;
    z-index: 1;
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    margin: 0 -10px;
    color: var(--gold);
    border-radius: 12px;
  }
  .schedule .add:focus-visible {
    outline: var(--focus-width) solid var(--gold);
  }
  .schedule .state {
    grid-area: 1 / 3 / 3 / 4;
    display: grid;
  }
  .schedule [data-state="running"] .state,
  .schedule [data-state="unconfirmed"] .state {
    color: var(--gold);
  }
  .schedule [data-state="done"] .tile,
  .schedule [data-state="moved"] .tile {
    opacity: 0.55;
  }
  .night-scene .quiet {
    margin: 12px 0;
    color: var(--night-muted);
  }

  /* Dock: hold to finish above a bar with the two secondary actions */
  .night-scene .dock {
    position: fixed;
    inset: auto 0 var(--bottom-nav-height) 0;
    z-index: 5;
  }
  .night-scene .dock-primary,
  .night-scene .dock-bar {
    box-sizing: border-box;
    display: flex;
    justify-content: flex-end;
    padding-inline: max(var(--gutter), calc((100% - var(--content-width)) / 2));
  }
  .night-scene .dock-primary {
    padding-bottom: 10px;
  }
  .night-scene .dock-primary hold-button {
    width: 330px;
    height: var(--hold-h);
  }
  .night-scene .dock-bar {
    align-items: center;
    gap: 10px;
    height: var(--action-bar-height);
    background: var(--night-bg);
    border-top: 1px solid var(--night-divider);
  }
  .night-scene .dock-bar button {
    min-width: 225px;
    height: 54px;
    margin: 0;
    padding: 0 18px;
  }
  /* Hallmark · component: text field with a send button · theme: Talon night
   * states: default · hover · focus · active · disabled · loading · error · success */
  .night-scene.asks {
    --ask-h: 58px;
    --dock-h: calc(
      var(--hold-h) + 10px + var(--ask-h) + var(--action-bar-height) + var(--bottom-nav-height)
    );
  }
  .night-scene .ask {
    display: flex;
    gap: 8px;
    align-items: end;
    justify-content: flex-end;
    box-sizing: border-box;
    height: var(--ask-h);
    margin: 0;
    padding-block: 10px 0;
    padding-inline: max(var(--gutter), calc((100% - var(--content-width)) / 2));
    background: var(--night-bg);
    border-top: 1px solid var(--night-divider);
  }
  .night-scene .ask + .dock-bar {
    border-top-color: transparent;
  }
  .night-scene .ask input {
    flex: 0 1 404px;
    min-width: 0;
    height: 48px;
    margin: 0;
    padding: 0 14px;
    box-sizing: border-box;
    color: var(--night-text);
    font: 500 16px/1.2 var(--font-body);
    background: var(--night-raised);
    border: 1px solid var(--night-outline);
    border-radius: var(--radius);
  }
  .night-scene .ask input::placeholder {
    color: var(--night-muted);
    opacity: 1;
  }
  .night-scene .ask input:focus-visible {
    outline: var(--focus-width) solid var(--gold);
    outline-offset: 1px;
  }
  .night-scene .ask button {
    display: grid;
    flex: none;
    place-items: center;
    width: 48px;
    min-width: 0;
    height: 48px;
    min-height: 0;
    margin: 0;
    padding: 0;
  }
  .night-scene .ask button:active {
    transform: translateY(1px);
  }
  .night-scene .ask svg {
    width: 22px;
    height: 22px;
    fill: none;
    stroke: currentColor;
    stroke-width: 2.5;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .night-scene .ask .spinner {
    width: 18px;
    height: 18px;
    border: 3px solid currentColor;
    border-right-color: transparent;
    border-radius: 50%;
    animation: ask-turn 0.8s linear infinite;
  }
  @keyframes ask-turn {
    to {
      transform: rotate(1turn);
    }
  }
  @media (hover: hover) {
    .night-scene .ask input:hover {
      border-color: var(--night-muted);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .night-scene .ask .spinner {
      animation-duration: 2.4s;
    }
  }
  @media (max-width: 699.98px) {
    .night-scene .ask input {
      flex: 1;
    }
    .app:has(.one-screen.asks) main {
      padding-bottom: calc(73px + 58px + var(--action-bar-height) + var(--bottom-nav-height));
    }
  }
  @media (max-width: 699.98px) {
    .night-scene {
      --hold-h: 77px;
    }
    .night-scene .dock-primary hold-button {
      width: 100%;
    }
    .night-scene .dock-bar button {
      flex: 1;
      min-width: 0;
      height: 49px;
    }
  }

  /* A short phone gives up some of the hold button and the timer, so the box covers nothing. */
  @media (max-width: 699.98px) and (max-height: 759.98px) {
    .night-scene.asks {
      --hold-h: 52px;
      --timer-size: 56px;
    }
    .night-scene.asks .hawk-slot {
      --hawk: 150px;
    }
    .night-scene.asks .hawk-slot talon-hawk {
      margin-top: -34px;
    }
    .app:has(.one-screen.asks) main {
      padding-bottom: calc(48px + 58px + var(--action-bar-height) + var(--bottom-nav-height));
    }
  }
  /* The smallest have no room left for the hawk. */
  @media (max-width: 699.98px) and (max-height: 639.98px) {
    .night-scene.asks {
      --timer-size: 46px;
    }
    .night-scene.asks .digits {
      margin-top: 8px;
    }
    .night-scene.asks .planned {
      margin-top: 4px;
    }
    .night-scene.asks .hawk-slot {
      display: none;
    }
  }

  .calendar-link {
    display: grid;
    place-items: center;
    max-width: 420px;
    min-height: 50px;
    margin: 16px auto;
    padding: 0 18px;
    color: var(--night-text);
    font: 600 16px/1.2 var(--font-body);
    text-decoration: none;
    background: var(--night-raised);
    border: 1px solid var(--night-outline);
    border-radius: var(--radius);
  }
  .calendar-link:focus-visible {
    outline: var(--focus-width) solid var(--gold);
    outline-offset: 2px;
  }
  dialog.after {
    display: block;
    inset: auto;
    width: auto;
    max-width: none;
    height: auto;
    max-height: none;
    margin: 0;
    border: 0;
    color: inherit;
  }
  .open-schedule,
  .close-schedule {
    display: none;
  }
  @media (max-width: 699.98px) {
    .night-scene .open-schedule {
      display: inline-block;
    }
    dialog.after:not([open]) {
      display: none;
    }
    .night-scene dialog.after[open] {
      position: fixed;
      inset: 0;
      box-sizing: border-box;
      width: calc(100vw - 28px);
      height: fit-content;
      max-height: calc(
        100dvh - 32px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px)
      );
      margin: auto;
      padding: 18px;
      overflow-y: auto;
      overscroll-behavior: contain;
      background: var(--night-bg);
      border-radius: 22px;
      box-shadow: none;
      clip-path: none;
    }
    dialog.after::backdrop {
      background: rgb(11 20 40 / 0.6);
    }
    .close-schedule {
      display: block;
      width: 100%;
      margin-top: 18px;
    }
    /* A running block is one screen. Only a phone too short for it scrolls, and only inside. */
    .app:has(.one-screen) {
      position: fixed;
      inset: 0;
      min-height: 0;
      overflow: hidden;
    }
    .app:has(.one-screen) main {
      min-height: 0;
      padding-bottom: calc(73px + var(--action-bar-height) + var(--bottom-nav-height));
      overflow-y: auto;
      overscroll-behavior: none;
    }
    .night-scene.one-screen .stage {
      min-height: 0;
      padding-bottom: 0;
    }
    .night-scene.one-screen .stage .hawk-slot {
      margin-top: 0;
    }
    /* A passing message floats beside the logo, so nothing jumps and the assignment stays in view. */
    .app:has(.flight-scene) .banner {
      position: fixed;
      inset: calc(var(--safe-top) + 6px) calc(var(--gutter) + 56px) auto var(--gutter);
      z-index: 4;
      margin: 0;
      padding: 8px 12px;
      font-size: 14px;
      line-height: 1.3;
    }
    /* Text crosses the moon on a narrow screen. */
    .sky-backdrop .disc {
      left: 88%;
      filter: opacity(0.35);
    }
  }
  /* Between blocks on a phone, the schedule crosses the sun and moon's side of the sky. */
  @media (max-width: 699.98px) {
    .flight-scene:not(:has(.dock)) .sky-backdrop .disc {
      display: none;
    }
  }
  /* Between blocks, a long title and its buttons take the moon's place in the sky. */
  .flight-scene:has(.next-actions) .sky-backdrop .disc {
    display: none;
  }
  /* Under the rooftop, the answers sit on solid ground all the way down. */
  @media (max-width: 899.98px) {
    .end-scene .sky-backdrop {
      --ground: 60svh;
    }
    .end-scene .sky-backdrop :is(.disc, .skyline) {
      display: none;
    }
  }
  /* The timer fills the width of the smallest phones. */
  @media (max-width: 359.98px) {
    .flight-scene .sky-backdrop .disc {
      display: none;
    }
  }
  @media (min-width: 700px) {
    .calendar-link {
      margin-inline: 0;
    }
  }
`;
