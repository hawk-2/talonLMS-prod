import { css } from "lit";

/*
 * Daytime. main.ts marks the page with data-sky, and whatever sits straight on the sky swaps to dark
 * ink on light panels. Night needs nothing here. This sheet comes last so it wins.
 */
export const daylightStyles = css`
  /* The sun's clouds. They only get drawn by day, behind all the text. */
  .sky-backdrop .cloud {
    position: absolute;
    width: clamp(116px, 15vw, 250px);
    height: auto;
    opacity: 0.75;
  }
  .sky-backdrop .cloud.c1 {
    top: 11%;
    left: -28px;
  }
  .sky-backdrop .cloud.c2 {
    top: 27%;
    left: 66%;
    width: clamp(92px, 11vw, 180px);
    opacity: 0.6;
  }
  .sky-backdrop .cloud.c3 {
    top: 52%;
    left: 22%;
    width: clamp(76px, 8vw, 130px);
    opacity: 0.45;
  }

  /* The header over the sky */
  .app[data-sky="day"] .band.with-hawk {
    --title-color: var(--sky-ink);
    --fg: var(--sky-ink);
    --fg-muted: var(--sky-muted);
  }
  .app[data-sky="day"] .band.with-hawk .nav-item[aria-current="page"],
  .app[data-sky="day"][data-theme="night"] .band .nav-item[aria-current="page"] {
    box-shadow: inset 0 -3px var(--sky-ink);
  }
  .app[data-sky="day"] :is(.band, .night-scene, .bottom-nav) :focus-visible {
    outline-color: var(--sky-accent);
  }
  .app[data-sky="day"][data-card] main,
  .app[data-sky="day"][data-front] main {
    box-shadow: 0 24px 60px var(--day-shadow);
  }

  /* Phone tabs */
  .app[data-sky="day"] .bottom-nav {
    background: var(--day-bg);
    border-top: 1px solid var(--day-divider);
  }
  .app[data-sky="day"] .bottom-nav ul::before {
    background: var(--day-raised);
  }
  .app[data-sky="day"] .bottom-nav .nav-item {
    color: var(--sky-muted);
  }
  .app[data-sky="day"] .bottom-nav .nav-item[aria-current="page"] {
    color: var(--sky-accent);
  }

  /* Full page scenes: the night colors become day ones. */
  .app[data-sky="day"][data-theme="night"] {
    --night-bg: var(--day-bg);
    --night-surface: var(--day-surface);
    --night-raised: var(--day-raised);
    --night-divider: var(--day-divider);
    --night-outline: var(--day-outline);
    --night-text: var(--sky-ink);
    --night-muted: var(--sky-muted);
  }
  .app[data-sky="day"][data-theme="night"] .settings-button {
    background: var(--sky-ink);
  }
  /* These two keep the sky dim at night so it can be read over. By day it shows in full. */
  .app[data-sky="day"] .tab-scene .sky-backdrop .sky,
  .app[data-sky="day"] .tab-scene:is(.topics-scene, .flock-scene) .sky-backdrop .sky {
    opacity: 1;
  }
  .app[data-sky="day"] .night-scene :is(input, textarea) {
    color-scheme: light;
  }
  .app[data-sky="day"] .night-scene .ghost {
    background: var(--day-surface);
  }
  .app[data-sky="day"] .flight-scene .after :is(.what, .when, .schedule-title) {
    text-shadow: none;
  }
  .app[data-sky="day"] .sky-backdrop .disc {
    filter: none;
  }
  /* The sun keeps clear of the time on a phone. */
  @media (max-width: 699.98px) {
    .app[data-sky="day"] .flight-scene .sky-backdrop .disc {
      left: 88%;
    }
  }
  .app[data-sky="day"] .schedule .tile {
    color: var(--sky-ink);
  }

  /* Gold is too faint to read on light, so words and thin lines go darker. */
  .app[data-sky="day"][data-theme="night"] :is(.night-scene, .top-nav) {
    .schedule .add,
    .schedule [data-state="running"] .state,
    .schedule [data-state="unconfirmed"] .state,
    .stars-list .lit-text,
    .class-note.due,
    .work-link:active strong,
    .practice-choices .right,
    .rating-digits:not(.none),
    .habit-lead .good strong,
    .hour-chart .best .share,
    .group-rows .you,
    .group-rows .you .amount,
    .date-rows .lit-text,
    .flock-sky li.you,
    .flock-sky li.you .name,
    .landed-rows li.you .name,
    .next-rows button:is(:hover, :active) .name,
    .join-problem {
      color: var(--sky-accent);
    }
    .practice-choices .right {
      border-color: var(--sky-accent);
    }
    .stars-list .star.half,
    .stars-list .star.lit,
    .mini-stars svg.lit {
      stroke: var(--day-gold);
    }
    .accuracy-chart i::after,
    .hour-chart .best .tower i {
      background: var(--day-gold);
    }
    .past-rows .windows i.lit {
      border-color: var(--day-gold);
    }
    /* Pale class colors need an edge. */
    .skyline-chart .worked,
    .report-rows .swatch,
    .class-row .swatch,
    .schedule .tile {
      box-shadow: inset 0 0 0 1px var(--day-outline);
    }
  }
`;
