/* Hallmark · Topics: constellation list · Report and next-day report: skyline chart · theme: Talon night (existing tokens) · anchor hue: gold */
import { css } from "lit";

/** The Topics and Report tabs. They share the Flight's sky, without its city. */
export const tabStyles = css`
  .tab-scene .sky-backdrop .city,
  .tab-scene .sky-backdrop .disc {
    display: none;
  }
  /* These pages are for reading, so the sky stays dark even at sunset. */
  .tab-scene .sky-backdrop .sky {
    opacity: 0.22;
  }
  .tab-scene .sky-backdrop .stars.clear {
    opacity: 0.8 !important;
  }
  .tab-body {
    max-width: 720px;
    padding-top: 10px;
  }
  .tab-lead {
    margin: 0 0 36px;
  }
  .tab-lead .lead-label,
  .tab-lead .lead-note {
    margin: 0;
    color: var(--night-muted);
  }
  .tab-lead .lead-label {
    font-size: 14px;
    font-weight: 600;
  }
  .tab-lead h3 {
    margin: 6px 0 10px;
    font: 400 clamp(24px, 7vw, 40px) / 1.2 var(--font-display);
    color: var(--night-text);
  }
  .tab-lead h3::first-letter {
    text-transform: uppercase;
  }
  .tab-body > h4 {
    margin: 32px 0 6px;
    font: 600 18px/1.3 var(--font-body);
    color: var(--night-text);
    overflow-wrap: anywhere;
  }
  .tab-body ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* Topics: each class is a constellation, and a known topic is a lit star. */
  .stars-list li {
    display: grid;
    grid-template-columns: 64px minmax(0, 1fr);
    column-gap: 12px;
    align-items: stretch;
  }
  .stars-list .path {
    position: relative;
    min-height: 72px;
  }
  .stars-list .path .line {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    fill: none;
    stroke: var(--night-outline);
    stroke-width: 1.5;
  }
  .stars-list .star {
    position: absolute;
    top: 50%;
    width: 28px;
    height: 28px;
    margin: -14px 0 0 -14px;
    fill: var(--night-bg);
    stroke: var(--night-muted);
    stroke-width: 1.5;
  }
  .stars-list .star.half {
    stroke: var(--gold);
  }
  .stars-list .star.lit {
    fill: var(--gold);
    stroke: var(--gold);
  }
  .stars-list .about {
    align-self: center;
    padding-block: 10px;
  }
  .stars-list .name {
    display: block;
    font-size: 17px;
    font-weight: 600;
    line-height: 1.3;
    overflow-wrap: anywhere;
  }
  .stars-list .name::first-letter {
    text-transform: uppercase;
  }
  .stars-list .status {
    font-size: 15px;
    color: var(--night-muted);
  }
  .stars-list .lit-text {
    color: var(--gold);
  }

  /* Report: tonight's work as a skyline */
  .skyline-chart {
    display: flex;
    align-items: flex-end;
    gap: 8px;
    height: 190px;
    border-bottom: 1px solid var(--night-outline);
  }
  .skyline-chart .building {
    position: relative;
    flex: 1;
    min-width: 0;
    max-width: 96px;
    height: 100%;
  }
  .skyline-chart .worked,
  .skyline-chart .planned-top {
    position: absolute;
    inset: auto 0 0 0;
    box-sizing: border-box;
    border-radius: 4px 4px 0 0;
  }
  .skyline-chart .planned-top {
    border: 1.5px solid var(--night-muted);
    border-bottom: 0;
  }
  .skyline-key {
    margin: 10px 0 18px;
    font-size: 14px;
    color: var(--night-muted);
  }
  .report-rows li {
    display: grid;
    grid-template-columns: 14px minmax(0, 1fr) auto;
    column-gap: 12px;
    align-items: baseline;
    padding: 13px 0;
    border-top: 1px solid var(--night-divider);
  }
  .report-rows .swatch {
    width: 14px;
    height: 14px;
    border-radius: 4px;
    transform: translateY(2px);
  }
  .report-rows .name {
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .report-rows .amount {
    font-size: 15px;
    color: var(--night-muted);
    white-space: nowrap;
  }
  .past-rows li {
    display: grid;
    grid-template-columns: 92px minmax(0, 1fr) auto;
    column-gap: 12px;
    align-items: center;
    padding: 13px 0;
    border-top: 1px solid var(--night-divider);
  }
  .past-rows .windows {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .past-rows .windows i {
    width: 10px;
    height: 14px;
    border: 1.5px solid var(--night-outline);
    border-radius: 2px;
  }
  .past-rows .windows i.lit {
    background: var(--gold);
    border-color: var(--gold);
  }
  .past-rows .amount {
    font-size: 15px;
    color: var(--night-muted);
  }

  /* Next-day report: the Report tab, led by the rating */
  .rating {
    margin: 0;
  }
  .rating .lead-label {
    display: block;
  }
  .rating-digits {
    display: block;
    margin: 4px 0 6px;
    font: 400 clamp(56px, 17vw, 96px) / 1.05 var(--font-display);
    color: var(--gold);
  }
  .rating-digits.none {
    font-size: clamp(24px, 7vw, 40px);
    color: var(--night-text);
  }
  .rating-digits .digit {
    display: inline-block;
    width: 0.82em;
    text-align: center;
  }
  .advice {
    margin: 18px 0 0;
    color: var(--night-muted);
  }
  .tab-body .group-rows {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .group-rows li {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 13px 0;
    border-top: 1px solid var(--night-divider);
  }
  .group-rows .name {
    font-weight: 600;
  }
  .group-rows .amount {
    color: var(--night-muted);
  }
  .group-rows .you,
  .group-rows .you .amount,
  .date-rows .lit-text {
    color: var(--gold);
  }
  .date-rows li {
    padding: 14px 0;
    border-top: 1px solid var(--night-divider);
  }
  .date-rows .name {
    margin: 0;
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .date-rows .date-detail {
    margin: 2px 0 10px;
    font-size: 15px;
    color: var(--night-muted);
    overflow-wrap: anywhere;
  }
  .date-actions,
  .date-actions form {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 12px 20px;
  }
  .date-actions form {
    align-items: flex-end;
    padding-top: 10px;
  }
  .date-actions summary {
    min-height: 44px;
    align-content: center;
    cursor: pointer;
  }
  .date-actions label,
  .date-actions input,
  .date-actions button {
    margin: 0;
  }

  @media (prefers-reduced-motion: no-preference) {
    .tab-body {
      animation: tab-in 0.42s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .skyline-chart .worked {
      transform-origin: bottom;
      animation: rise 0.6s cubic-bezier(0.22, 1, 0.36, 1);
    }
  }
  @keyframes tab-in {
    from {
      opacity: 0;
      transform: translateY(10px);
    }
  }
  @keyframes rise {
    from {
      transform: scaleY(0);
    }
  }
`;
