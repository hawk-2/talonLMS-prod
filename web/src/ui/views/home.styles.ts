import { css } from "lit";

/*
 * Home: the hawk on its rooftop, what's due and one button. It always fits the screen, so the hawk takes
 * the room that's left. --hawk is its box, which is about twice as wide as the bird in it.
 */
export const homeStyles = css`
  .app:has(.home-scene) {
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    height: 100vh;
    height: 100dvh;
    min-height: 0;
    overflow: clip;
  }
  .app:has(.home-scene) main {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    padding-block: 14px calc(var(--action-bar-height) + var(--bottom-nav-height) + 20px);
  }
  .home-scene {
    position: relative;
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }
  .home-scene .sky-backdrop {
    --city-h: 285px;
    --ground: calc(var(--action-bar-height) + var(--bottom-nav-height));
  }
  .home-scene.landed .sky-backdrop .disc {
    top: 27% !important;
    left: 17%;
  }
  /* The title sits where the first cloud would be. */
  .home-scene .sky-backdrop .cloud.c1 {
    display: none;
  }
  .home-lead,
  .home-card {
    position: relative;
    z-index: 1;
  }
  .home-title {
    margin: 0;
    font: 400 clamp(24px, 8.4vw, 34px) / 1.15 var(--font-display);
    color: var(--night-text);
    overflow-wrap: anywhere;
  }
  .home-note {
    margin: 6px 0 0;
    font-size: 16px;
    color: var(--night-muted);
  }
  .home-scene .digits {
    margin-top: 8px;
  }

  /* The hawk's feet sit at --feet, and the building runs down from there behind everything else. */
  .night-scene.home-scene .hawk-slot {
    position: relative;
    display: block;
    flex: 1;
    width: 100%;
    height: auto;
    min-height: 0;
    margin: 0;
    container-type: size;
  }
  .home-scene .hawk-slot > * {
    --hawk: max(120px, min(500px, 128vw, calc((100cqh - 20px) / 0.5)));
    --feet: calc(var(--hawk) * 0.33 + 14px);
  }
  .home-scene .hawk-slot talon-hawk {
    position: absolute;
    top: calc(var(--feet) - var(--hawk) * 0.71);
    left: calc(50% - var(--hawk) * 0.53);
    width: var(--hawk);
    height: var(--hawk);
    margin: 0;
  }
  .home-scene .hawk-slot .perch {
    position: absolute;
    top: var(--feet);
    left: calc(50% - 62vw);
    width: 124vw;
    height: 100vh;
    margin: 0;
  }
  .home-scene.flying .hawk-slot > * {
    --hawk: max(120px, min(320px, 82vw, 100cqh));
  }
  .home-scene.flying .hawk-slot talon-hawk {
    top: calc(50% - var(--hawk) / 2);
    left: calc(50% - var(--hawk) / 2);
  }

  .home-rows {
    margin: 0;
    padding: 4px 18px;
    list-style: none;
    background: var(--night-surface);
    border: 1px solid var(--night-divider);
    border-radius: 12px;
  }
  .home-rows li,
  .home-rows li button {
    display: grid;
    grid-template-columns: 12px minmax(0, 1fr) auto;
    gap: 12px;
    align-items: center;
    min-height: 53px;
  }
  .home-rows li:has(button) {
    display: block;
  }
  .home-rows li + li {
    border-top: 1px solid var(--night-divider);
  }
  .home-rows li button {
    width: 100%;
    margin: 0;
    padding: 0;
    font: inherit;
    color: inherit;
    text-align: left;
    background: none;
    border: 0;
    border-radius: 0;
  }
  .home-rows .swatch {
    width: 12px;
    height: 30px;
    border-radius: 3px;
  }
  .home-rows .name {
    overflow: hidden;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .home-rows .amount,
  .home-rows .more {
    font-size: 14px;
    color: var(--night-muted);
    white-space: nowrap;
  }
  .home-rows li.more {
    display: flex;
    margin: 0;
    padding: 0;
  }
  .home-scene .action-bar {
    border-top: 0;
  }
  /* The hawk keeps most of a short phone's room. */
  @media (max-height: 719.98px) and (max-width: 899.98px) {
    .home-rows li,
    .home-rows li button {
      min-height: 42px;
    }
    .home-rows .swatch {
      height: 24px;
    }
  }
  @media (max-height: 599.98px) and (max-width: 899.98px) {
    .home-scene .hawk-slot {
      visibility: hidden;
    }
  }

  @media (min-width: 900px) {
    .app:has(.home-scene) main {
      padding-block: 24px 32px;
    }
    .home-scene {
      display: grid;
      grid-template-columns: minmax(0, 1fr) clamp(400px, 37.5vw, 560px);
      gap: 48px;
      align-items: start;
    }
    .home-scene .sky-backdrop {
      --city-h: 40vh;
      --ground: 0px;
    }
    .home-scene.landed .sky-backdrop .disc {
      top: 30% !important;
      left: 45%;
    }
    .home-title {
      font-size: clamp(34px, 3.75vw, 60px);
    }
    .home-note {
      margin-top: 10px;
      font-size: 18px;
    }
    /* Here the hawk is placed on the window, not in the column. */
    .night-scene.home-scene .hawk-slot {
      position: fixed;
      inset: 0;
      z-index: 0;
    }
    .home-scene .hawk-slot > * {
      --feet: 62vh;
      --hawk: min(62vw, calc((62vh - 190px) / 0.34));
    }
    .home-scene .hawk-slot talon-hawk {
      left: calc(25vw - var(--hawk) * 0.53);
    }
    .home-scene .hawk-slot .perch {
      left: -3vw;
      width: 60vw;
    }
    .home-scene.flying .hawk-slot > * {
      --hawk: min(44vw, 56vh);
    }
    .home-scene.flying .hawk-slot talon-hawk {
      top: calc(62vh - var(--hawk) / 2);
      left: calc(30vw - var(--hawk) / 2);
    }
    .home-card {
      padding: 10px 26px 26px;
      background: var(--night-surface);
      border: 1px solid var(--night-divider);
      border-radius: 12px;
      box-shadow: 0 24px 60px rgb(11 20 40 / 0.35);
    }
    .home-card:not(:has(.home-rows)) {
      padding-top: 26px;
    }
    .home-rows {
      padding: 0;
      margin-bottom: 16px;
      background: none;
      border: 0;
    }
    .home-rows li,
    .home-rows li button {
      min-height: 65px;
    }
    .home-scene .action-bar {
      position: static;
      height: auto;
      padding: 0;
      background: none;
    }
    .home-scene .action-bar button {
      flex: 1;
    }
  }
`;
