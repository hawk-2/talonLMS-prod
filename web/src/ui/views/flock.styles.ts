import { css } from "lit";

/* Hallmark · component: tab page · genre: atmospheric · theme: Talon's night tokens */
/** The Flock tab, and the hawk picker in Settings. */
export const flockStyles = css`
  .flock-sky ul {
    position: relative;
    margin: 0 0 18px;
  }
  .flock-sky li {
    position: absolute;
    bottom: 0;
    display: flex;
    width: calc(100% / 3);
    flex-direction: column;
    align-items: center;
    color: var(--night-muted);
    transition: transform 0.8s cubic-bezier(0.22, 1, 0.36, 1);
  }
  .bird {
    display: block;
    object-fit: contain;
  }
  .landed-rows .bird {
    width: 54px;
    height: 32px;
  }
  .hawk-picker {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 8px;
    max-width: 420px;
    margin: 0 0 28px;
    padding: 0;
    border: 0;
  }
  .hawk-picker legend {
    margin-bottom: 10px;
    padding: 0;
    font: 600 20px/1.3 var(--font-body);
    color: var(--fg);
  }
  .hawk-picker label {
    position: relative;
    display: grid;
    place-items: center;
    height: 68px;
    margin: 0;
    background: var(--night-surface);
    border-radius: 14px;
    cursor: pointer;
  }
  .hawk-picker label:hover {
    background: var(--night-raised);
  }
  .hawk-picker label:active img {
    transform: scale(0.95);
  }
  .hawk-picker input {
    position: absolute;
    inset: 0;
    z-index: 1;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }
  .hawk-picker img {
    max-width: 88%;
    object-fit: contain;
  }
  .hawk-picker label:has(:checked) {
    box-shadow: inset 0 0 0 3px var(--gold);
  }
  .hawk-picker label:has(:focus-visible) {
    outline: var(--focus-width) solid var(--gold);
    outline-offset: 2px;
  }
  .flock-sky li .name {
    max-width: 100%;
    overflow: hidden;
    font-size: 14px;
    font-weight: 600;
    line-height: 1.4;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--night-text);
  }
  .flock-sky li.you,
  .flock-sky li.you .name {
    color: var(--gold);
  }
  /* The rooftops run to both edges of the screen at every width. */
  .rooftops {
    display: block;
    width: 100vw;
    max-width: none;
    height: 60px;
    margin-left: calc(var(--gutter) * -1);
  }
  .rooftops path {
    fill: var(--night-raised);
  }
  .other-plan button + button {
    margin-top: 12px;
  }
  .flock-side h4 {
    margin: 32px 0 6px;
    font: 600 18px/1.3 var(--font-body);
    color: var(--night-text);
  }
  .landed-rows li {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 0;
    border-top: 1px solid var(--night-divider);
  }
  .landed-rows .name {
    flex: 1;
    min-width: 0;
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .landed-rows .amount {
    color: var(--night-muted);
    white-space: nowrap;
  }
  .landed-rows li.you .name {
    color: var(--gold);
  }
  .join {
    display: grid;
    gap: 8px;
    margin-top: 32px;
    padding: 20px;
    background: var(--night-surface);
    border-radius: 16px;
  }
  .join h4 {
    margin: 0 0 4px;
    font: 600 20px/1.3 var(--font-body);
    color: var(--night-text);
  }
  .join input {
    box-sizing: border-box;
    width: 100%;
    min-width: 0;
  }
  .join button {
    width: 100%;
    margin: 0;
  }
  .join-note {
    margin: 0 0 6px;
    font-size: 15px;
    color: var(--night-muted);
  }
  .join-problem {
    margin: 0;
    color: var(--gold);
  }
  .back-to-flight {
    width: 100%;
    margin-top: 28px;
  }
  .flock-switch {
    display: flex;
    gap: 12px;
    align-items: center;
    min-height: 44px;
  }
  .flock-rename {
    display: grid;
    gap: 8px;
    max-width: 420px;
    margin-top: 8px;
  }
  /* On a wide screen the Flock flies over the real city, with everyone else beside it. */
  @media (min-width: 900px) {
    .tab-scene.flock-scene .sky-backdrop {
      --ground: 0px;
    }
    .tab-scene.flock-scene .sky-backdrop .city {
      display: flex;
    }
    .tab-scene.flock-scene .sky-backdrop .sky {
      opacity: 0.6;
    }
    .rooftops {
      display: none;
    }
    .flock-scene .tab-body {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(320px, 380px);
      column-gap: clamp(40px, 6vw, 120px);
      align-items: start;
      max-width: none;
      min-height: calc(100svh - 110px);
      padding-top: 24px;
      box-sizing: border-box;
    }
    .flock-scene .tab-lead {
      grid-column: 1 / -1;
      margin-bottom: 24px;
    }
    .flock-scene .tab-lead h3 {
      font-size: clamp(34px, 3.4vw, 56px);
    }
    .flock-scene .flock-sky .bird {
      width: clamp(150px, 13vw, 220px);
      height: auto;
    }
    .flock-scene .flock-sky .name {
      font-size: 18px;
    }
    .flock-side > :first-child {
      margin-top: 0;
    }
    .flock-scene .landed-rows .bird {
      width: 84px;
      height: 50px;
    }
    .flock-scene .landed-rows .name {
      font-size: 18px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .flock-sky li {
      transition: none;
    }
  }

  @media (min-width: 1800px) {
    .flock-scene .tab-body {
      grid-template-columns: minmax(0, 1fr) minmax(420px, 520px);
    }
    .flock-scene .flock-sky .bird {
      width: 280px;
    }
    .flock-scene .flock-sky .name,
    .flock-scene .landed-rows .name {
      font-size: 23px;
    }
    .flock-scene .landed-rows .amount {
      font-size: 19px;
    }
    .flock-scene .landed-rows .bird {
      width: 116px;
      height: 70px;
    }
    .flock-side h4 {
      font-size: 24px;
    }
  }
`;
