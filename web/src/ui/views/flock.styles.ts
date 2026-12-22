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
  @media (prefers-reduced-motion: reduce) {
    .flock-sky li {
      transition: none;
    }
  }
`;
