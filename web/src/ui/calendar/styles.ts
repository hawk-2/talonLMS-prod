import { css } from "lit";

/**
 * Every color reads a custom property the app defines (`--ink`, `--gold`, ...). The hex after each
 * comma is the design value, so the calendar looks right on its own as well. Class colors are set
 * per block through `--tone`.
 */
export const calendarStyles = css`
  :host {
    --_ink: var(--ink, #202b3b);
    --_muted: var(--ink-muted, #4b5970);
    --_line: var(--line, #e3e8f0);
    --_fixed: var(--fixed, #eef2f7);
    --_gold: var(--gold, #f2bd6b);
    --_on-gold: var(--on-gold, #1a1830);
    --_ember: var(--ember, #f08a5d);
    --_ember-ink: var(--ember-ink, #a64d1f);
    --_page: var(--page, #fcfdff);
    --_hour-line: color-mix(in srgb, var(--_line) 85%, var(--_muted));
    --_half-line: color-mix(in srgb, var(--_line) 60%, var(--_page));
    --_now: #a55c13;
    --calendar-hour: 96px;
    --calendar-label-width: 48px;
    --calendar-gap: 10px;
    --calendar-radius: 8px;
    --calendar-title: 14px;
    --calendar-heading: 17px;
    --calendar-list-min: 8rem;
    display: block;
    color: var(--_ink);
    font-family: "Figtree", system-ui, sans-serif;
    font-size: 16px;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }
  @media (min-width: 700px) {
    :host {
      --calendar-gap: 40px;
      --calendar-title: 17px;
      --calendar-heading: 24px;
    }
  }
  * {
    box-sizing: border-box;
  }
  button {
    font: inherit;
    color: inherit;
  }
  svg {
    display: block;
    flex: none;
  }

  /* Layout: timeline on the left, the blocks still to place on the right. */
  .calendar {
    display: grid;
    grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
    gap: var(--calendar-gap);
    align-items: start;
  }
  @media (min-width: 700px) {
    .calendar {
      grid-template-columns: minmax(0, 2fr) minmax(var(--calendar-list-min), 1fr);
    }
  }
  /* Two lanes need room: once a phone has nothing left to place, the timeline takes the full width. */
  @media (max-width: 699px) {
    .calendar.crowded {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  h2 {
    margin: 0 0 8px;
    font-size: var(--calendar-heading);
    font-weight: 600;
    line-height: 1.25;
  }
  .timeline {
    min-width: 0;
  }

  /* Time grid: 96 px per hour. */
  .track-wrap {
    padding: 10px 0;
  }
  .track {
    position: relative;
    height: calc(var(--hours) * var(--calendar-hour));
    margin-left: var(--calendar-label-width);
  }
  .tick {
    position: absolute;
    left: 0;
    right: 0;
    height: 0;
    border-top: 1px solid var(--_hour-line);
    pointer-events: none;
  }
  .tick.half {
    border-top-color: var(--_half-line);
  }
  .tick span {
    position: absolute;
    right: calc(100% + 6px);
    top: 0;
    transform: translateY(-50%);
    width: calc(var(--calendar-label-width) - 6px);
    font-family: "Krona One", sans-serif;
    font-size: 12px;
    line-height: 1;
    color: var(--_muted);
    white-space: nowrap;
  }

  /* Blocks and fixed events. */
  .block,
  .fixed {
    position: absolute;
    top: calc(var(--top) + 1px);
    height: max(calc(var(--height) - 2px), 22px);
    left: calc(var(--left, 0%) + 1px);
    width: calc(var(--width, 100%) - 2px);
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border-radius: var(--calendar-radius);
    background: var(--tone, var(--_fixed));
    color: var(--_ink);
  }
  .fixed {
    padding: 4px 30px 4px 10px;
    background: var(--_fixed);
    color: var(--_muted);
  }
  .fixed.off {
    background: transparent;
    border: 1px dashed var(--_muted);
    box-sizing: border-box;
    font-weight: 400;
    text-decoration: line-through;
  }
  .switch {
    position: absolute;
    inset: 0;
    z-index: 2;
    padding: 0;
    background: transparent;
    border: 0;
    border-radius: inherit;
    cursor: pointer;
  }
  .switch:focus-visible {
    outline: 3px solid var(--_gold);
    outline-offset: -3px;
  }
  .block.editing {
    box-shadow:
      0 0 0 2px var(--_ink),
      0 4px 12px rgba(32, 43, 59, 0.2);
    z-index: 3;
  }
  .block.lifted {
    opacity: 0.45;
  }
  .ghost {
    position: fixed;
    z-index: 21;
    max-width: 200px;
    padding: 10px 12px;
    transform: translate(-50%, -50%);
    border-radius: var(--calendar-radius);
    background: var(--tone);
    color: var(--_ink);
    font-size: var(--calendar-title);
    font-weight: 700;
    line-height: 18px;
    box-shadow:
      0 0 0 2px var(--_ink),
      0 4px 12px rgba(32, 43, 59, 0.2);
    pointer-events: none;
  }
  .block:has(:focus-visible) {
    z-index: 3;
    outline: 3px solid var(--_gold);
    outline-offset: 1px;
    box-shadow: inset 0 0 0 1.5px var(--_ink);
  }
  .block-button {
    position: relative;
    z-index: 1;
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 1px;
    width: 100%;
    min-height: 0;
    padding: 4px 10px;
    background: transparent;
    border: 0;
    text-align: left;
    cursor: grab;
    touch-action: none;
    outline: none;
  }
  .block-button:disabled {
    cursor: default;
    color: var(--_muted);
  }
  .title,
  .fixed {
    font-size: var(--calendar-title);
    font-weight: 700;
    line-height: 18px;
    overflow-wrap: anywhere;
  }
  .title {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: var(--lines, 1);
    line-clamp: var(--lines, 1);
    overflow: hidden;
    padding-right: 18px;
  }
  .editable .title {
    padding-right: 0;
  }
  .when {
    font-size: 13px;
    line-height: 16px;
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    color: var(--_muted);
  }
  .when.to {
    margin-top: auto;
  }
  /* Too short for a line each: the times and the title share what there is. */
  .compact .block-button {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    grid-template-rows: 18px 1fr;
    column-gap: 6px;
    align-items: baseline;
    padding-block: 2px;
  }
  .compact .when.to {
    align-self: end;
  }
  .compact .when {
    line-height: 14px;
  }
  .short .block-button {
    flex-direction: row;
    gap: 4px;
    align-items: center;
    padding-block: 0;
    padding-right: 10px;
  }
  .short .when {
    flex: none;
    margin: 0;
    font-size: 12px;
  }
  .warning .title {
    padding-right: 20px;
  }
  .lock {
    position: absolute;
    top: 6px;
    right: 8px;
    z-index: 2;
    color: var(--_muted);
  }
  .fixed .name {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: var(--lines, 1);
    line-clamp: var(--lines, 1);
    overflow: hidden;
  }

  /* Overlap: the shared minutes are shaded ember inside each block. */
  .shade {
    position: absolute;
    left: 0;
    right: 0;
    background: color-mix(in srgb, var(--_ember) 45%, transparent);
    border-block: 1px dashed var(--_ember);
    pointer-events: none;
  }
  .warning-text {
    position: absolute;
    top: 5px;
    right: 8px;
    z-index: 2;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--_ember-ink);
    font-size: 12px;
    font-weight: 600;
    line-height: 16px;
  }
  .warning-text + .warning-text {
    right: 28px;
  }
  .locked .warning-text {
    right: 28px;
  }
  .warning-text .label {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
  .fixed-warning {
    position: absolute;
    top: 5px;
    right: 28px;
    color: var(--_ember-ink);
  }

  /* Resize handle: a grip in the middle of the bottom edge, clear of the end time. */
  .resize {
    position: absolute;
    left: 50%;
    bottom: 0;
    z-index: 2;
    width: 56px;
    height: 14px;
    padding: 0;
    transform: translateX(-50%);
    background: transparent;
    border: 0;
    cursor: ns-resize;
    touch-action: none;
    outline: none;
  }
  .resize::after {
    content: "";
    position: absolute;
    left: 50%;
    bottom: 4px;
    width: 24px;
    height: 3px;
    transform: translateX(-50%);
    border-radius: 2px;
    background: color-mix(in srgb, var(--_muted) 60%, transparent);
  }
  @media (pointer: coarse) {
    .resize {
      height: 18px;
    }
  }

  /* Current time. */
  .now {
    position: absolute;
    left: 0;
    right: 0;
    top: var(--top);
    height: 0;
    z-index: 4;
    pointer-events: none;
  }
  .now .rule {
    position: absolute;
    left: 0;
    right: 0;
    height: 1.5px;
    transform: translateY(-50%);
    background: var(--_now);
    border-radius: 1px;
  }
  .now .rule::before {
    content: "";
    position: absolute;
    left: -3px;
    top: 50%;
    width: 6px;
    height: 6px;
    margin-top: -3px;
    border-radius: 50%;
    background: var(--_now);
  }
  .now .chip {
    position: absolute;
    right: calc(100% + 3px);
    transform: translateY(-50%);
    padding: 3px 5px;
    border-radius: 5px;
    background: color-mix(in srgb, var(--_gold) 55%, var(--_page));
    color: var(--_on-gold);
    font-family: "Krona One", sans-serif;
    font-size: 12px;
    line-height: 1;
    white-space: nowrap;
  }
  .digit {
    display: inline-block;
    width: 0.78em;
    text-align: center;
  }
  .digit.colon {
    width: 0.4em;
  }

  /* Blocks still to place. */
  /* The page scrolls the timeline. The list stays in view beside it and scrolls by itself. */
  .unplaced {
    min-width: 0;
    position: sticky;
    top: 0;
    max-height: calc(100vh - var(--action-bar-height, 0px) - var(--bottom-nav-height, 0px));
    max-height: var(
      --calendar-view,
      calc(100dvh - var(--action-bar-height, 0px) - var(--bottom-nav-height, 0px))
    );
    padding-top: 8px;
    margin-top: -8px;
    overflow-y: auto;
  }
  /* Where a placed block comes off: the whole list side, or a bar over the bottom on a phone. */
  .drop-here,
  .drop {
    display: grid;
    place-items: center;
    padding: 12px;
    border: 2px dashed var(--_muted);
    border-radius: 12px;
    background: var(--_fixed);
    color: var(--_ink);
    font-size: 15px;
    font-weight: 700;
    text-align: center;
  }
  .drop-here {
    min-height: min(50vh, 320px);
    margin: 0;
    box-sizing: border-box;
  }
  .over .drop-here,
  .over .drop {
    border-style: solid;
    border-color: var(--_ink);
    background: var(--_gold);
    color: var(--_on-gold);
  }
  .drop {
    display: none;
  }
  @media (max-width: 699px) {
    .crowded .drop-here {
      display: none;
    }
    .drop {
      position: fixed;
      inset: auto 0 0;
      z-index: 20;
      display: grid;
      height: max(88px, calc(var(--action-bar-height, 0px) + var(--bottom-nav-height, 0px)));
      border-radius: 16px 16px 0 0;
    }
  }
  .calendar.crowded .unplaced {
    position: static;
    max-height: none;
  }
  .unplaced .block {
    position: static;
    width: auto;
    height: auto;
    margin: 0 0 10px;
  }
  .unplaced .block-button {
    gap: 6px;
    padding: 10px 12px;
  }
  .unplaced .title {
    -webkit-line-clamp: 3;
    line-clamp: 3;
    padding-right: 0;
  }
  .amount {
    font-family: "Krona One", sans-serif;
    font-size: 14px;
    line-height: 1.2;
  }
  .amount .unit {
    margin-left: 4px;
    font-family: "Figtree", system-ui, sans-serif;
    font-size: 13px;
    font-weight: 700;
    color: var(--_muted);
  }
  @media (min-width: 700px) {
    .unplaced .block-button {
      padding: 12px 14px;
    }
    .amount {
      font-size: 17px;
    }
    .amount .unit {
      font-size: 16px;
    }
  }
  .hint,
  .instructions,
  .empty {
    margin: 0 0 12px;
    font-size: 14px;
    line-height: 1.4;
    color: var(--_muted);
  }
  .instructions {
    margin-top: 12px;
  }
  .for-touch {
    display: none;
  }
  @media (hover: none) {
    .instructions,
    .for-mouse {
      display: none;
    }
    .for-touch {
      display: inline;
    }
  }

  /* The pop-up a block opens into. */
  .scrim {
    position: fixed;
    inset: 0;
    z-index: 999;
    background: color-mix(in srgb, var(--_ink) 45%, transparent);
    animation: fade 200ms ease-out;
  }
  .sheet {
    position: fixed;
    inset: 0;
    z-index: 1000;
    width: min(calc(100vw - 28px), 400px);
    height: fit-content;
    max-height: calc(100vh - 40px);
    max-height: calc(100dvh - 40px);
    margin: auto;
    overflow-y: auto;
    overscroll-behavior: contain;
    border-radius: 22px;
    background: var(--_page);
    box-shadow:
      0 2px 6px rgba(32, 43, 59, 0.18),
      0 24px 60px rgba(32, 43, 59, 0.38);
    outline: none;
  }
  .sheet-body {
    padding: 22px 16px 12px;
  }
  .sheet.leaving {
    pointer-events: none;
  }
  .sheet h2 {
    margin: 0;
    font-size: 21px;
    font-weight: 700;
    line-height: 1.25;
    overflow-wrap: anywhere;
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    overflow: hidden;
  }
  .sheet .sub {
    margin: 4px 0 0;
    font-size: 15px;
    font-weight: 600;
    color: var(--_muted);
  }
  .sheet .reason,
  .sheet .given {
    margin: 0 0 10px;
    font-size: 15px;
    line-height: 1.4;
    overflow-wrap: anywhere;
  }
  .sheet .given {
    max-height: 6.2em;
    padding: 10px 12px;
    overflow-y: auto;
    border-radius: 10px;
    background: var(--_fixed);
    color: var(--_muted);
    white-space: pre-line;
  }
  .sheet .file-note {
    margin: 0 0 10px;
    font-size: 15px;
    line-height: 1.4;
    text-align: center;
    overflow-wrap: anywhere;
  }
  .sheet .file-note:empty {
    display: none;
  }

  /* On a wide screen the instructions get a page of their own beside the minutes. */
  @media (min-width: 900px) {
    .sheet {
      width: 440px;
    }
    .sheet-body {
      padding: 28px 28px 16px;
    }
    .sheet.reads {
      width: min(1120px, calc(100vw - 64px));
    }
    .sheet.reads .sheet-body {
      position: relative;
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
      min-height: min(700px, calc(100dvh - 64px));
      padding: 36px calc(100% - 408px) 24px 36px;
    }
    .sheet.reads .primary {
      flex: none;
      margin-top: auto;
    }
    .sheet.reads .given {
      position: absolute;
      inset: 36px 36px 36px 456px;
      max-height: none;
      margin: 0;
      padding: 28px 32px;
      font-size: 18px;
      line-height: 1.6;
      color: inherit;
    }
  }

  /* The bar under the finger is the tallest, and its neighbors fall away from it. */
  .bars {
    display: flex;
    height: 112px;
    margin: 0 0 14px;
    border-radius: 10px;
    cursor: ew-resize;
    touch-action: none;
    outline: none;
  }
  .bars:focus-visible {
    outline: 3px solid var(--_gold);
    outline-offset: 2px;
  }
  .bar {
    position: relative;
    flex: 1;
    min-width: 0;
    height: 92px;
  }
  .bar i {
    position: absolute;
    inset: 0 22%;
    border-radius: 4px;
    background: var(--_hour-line);
    transform: scaleY(var(--h));
    transform-origin: bottom;
    transition: transform 160ms ease-out;
  }
  .bar.on i {
    background: var(--_ink);
  }
  .held .bar i {
    transition-duration: 50ms;
  }
  .bar b {
    position: absolute;
    top: calc(100% + 4px);
    left: 50%;
    transform: translateX(-50%);
    font-size: 12px;
    font-weight: 600;
    line-height: 16px;
    color: var(--_muted);
  }
  .stepper {
    display: grid;
    grid-template-columns: 64px minmax(0, 1fr) 64px;
    align-items: center;
    gap: 12px;
    margin: 16px 0 14px;
  }
  .step {
    display: grid;
    place-items: center;
    height: 52px;
    border: 1px solid var(--_line);
    border-radius: 10px;
    background: var(--_page);
    cursor: pointer;
  }
  .step:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .sheet .number {
    display: flex;
    align-items: baseline;
    justify-content: center;
    gap: 6px;
    font-family: "Krona One", sans-serif;
    font-size: 40px;
    line-height: 1;
  }
  .sheet .number .unit {
    font-family: "Figtree", system-ui, sans-serif;
    font-size: 17px;
    font-weight: 700;
    color: var(--_muted);
  }
  .sheet .notes {
    margin: 0 0 12px;
    padding: 0;
    list-style: none;
    display: grid;
    gap: 6px;
  }
  .sheet .notes li {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 10px;
    border-radius: 8px;
    background: #fae8df;
    color: var(--_ember-ink);
    font-size: 14px;
    font-weight: 600;
  }
  .primary,
  .quiet {
    width: 100%;
    height: 52px;
    border-radius: 10px;
    font-weight: 700;
    cursor: pointer;
  }
  .primary {
    border: 0;
    background: var(--_gold);
    color: var(--_on-gold);
  }
  .primary:active {
    background: var(--gold-pressed, #d9a253);
  }
  .pair {
    display: flex;
    gap: 8px;
  }
  .quiet {
    margin-top: 4px;
    height: 44px;
    border: 0;
    background: transparent;
    color: var(--_muted);
  }
  .step:focus-visible,
  .primary:focus-visible,
  .quiet:focus-visible {
    outline: 3px solid var(--_gold);
    outline-offset: 2px;
    box-shadow: 0 0 0 1px var(--_ink);
  }
  @keyframes fade {
    from {
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .bar i {
      transition: none;
    }
    .sheet,
    .scrim {
      animation: fade 120ms linear;
    }
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
`;
