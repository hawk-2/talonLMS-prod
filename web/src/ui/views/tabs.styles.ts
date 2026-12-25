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
  .tab-body h4 {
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
  /* A long note goes under the name, so the name keeps its width. */
  @media (max-width: 699.98px) {
    .report-rows .amount.note {
      grid-column: 2;
    }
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
  /* What's next after a Flight. A wide screen has room for it beside the rating. */
  @media (min-width: 900px) {
    .tab-body:has(.next-steps) {
      max-width: none;
    }
    .tab-body:has(.next-steps) .report-top {
      display: grid;
      grid-template-columns: minmax(0, 7fr) minmax(0, 5fr);
      gap: 72px;
      max-width: none;
    }
    .tab-body:has(.next-steps) > :not(.habits, .action-bar, .report-top) {
      max-width: 720px;
    }
    .next-steps h4 {
      margin-top: 0;
    }
  }
  .next-rows li {
    border-top: 1px solid var(--night-divider);
  }
  .next-rows button {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) 10px;
    gap: 16px;
    align-items: center;
    width: 100%;
    min-height: 52px;
    margin: 0;
    padding: 0 4px 0 0;
    text-align: left;
    background: none;
    border: 0;
    border-radius: 4px;
  }
  .next-rows button::after {
    width: 7px;
    height: 7px;
    border: solid var(--night-muted);
    border-width: 2px 2px 0 0;
    content: "";
    transform: rotate(45deg);
  }
  .next-rows .name {
    font-weight: 600;
    color: var(--night-text);
  }
  .next-rows .name::first-letter {
    text-transform: uppercase;
  }
  .next-rows .amount {
    overflow: hidden;
    font-size: 15px;
    font-weight: 400;
    color: var(--night-muted);
    text-align: right;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .next-rows button:hover .name,
  .next-rows button:active .name {
    color: var(--gold);
  }
  .more {
    margin-top: 12px;
    border-top: 1px solid var(--night-divider);
  }
  .more summary {
    min-height: 48px;
    align-content: center;
    color: var(--night-muted);
    cursor: pointer;
  }
  .more form {
    margin-bottom: 20px;
  }
  .more textarea {
    box-sizing: border-box;
    width: 100%;
  }
  .advice {
    margin: 18px 0 0;
    color: var(--night-muted);
  }
  /* The space is held while the report is written, so nothing below it moves when it arrives. */
  .written.held {
    min-height: 470px;
  }
  .written p {
    margin: 0 0 12px;
    overflow-wrap: anywhere;
  }
  .written-by,
  .written .written-by {
    font-size: 14px;
    color: var(--night-muted);
  }
  .written li {
    padding: 13px 0;
    border-top: 1px solid var(--night-divider);
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .written h4 + ul {
    margin-top: 10px;
  }
  @media (min-width: 700px) {
    .written.held {
      min-height: 380px;
    }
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

  /* Estimates over time: the line is the estimate, and a dot is how far from it the work came. */
  .accuracy {
    margin: 0 0 44px;
  }
  .accuracy h4 + .accuracy-sample {
    margin: 0 0 6px;
    font-size: 14px;
    font-weight: 600;
    color: var(--night-muted);
  }
  .accuracy-chart {
    position: relative;
    margin-top: 18px;
  }
  .accuracy-chart .scale {
    display: block;
    font-size: 14px;
    color: var(--night-muted);
  }
  /* It sits between the dots and their dates. */
  .accuracy-chart .scale.low {
    position: absolute;
    bottom: 28px;
  }
  .accuracy-chart ol {
    display: flex;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .accuracy-chart li {
    flex: 1;
    min-width: 0;
    text-align: center;
  }
  .accuracy-chart .dots {
    position: relative;
    display: flex;
    justify-content: center;
    gap: 1px;
    height: 160px;
    margin: 12px 0 40px;
  }
  .accuracy-chart .dots::before {
    position: absolute;
    inset: calc(50% - 1px) 0 auto;
    height: 2px;
    background: var(--night-muted);
    content: "";
  }
  .accuracy-chart i {
    position: relative;
    flex: 0 1 12px;
    min-width: 0;
  }
  .accuracy-chart i.over {
    align-self: flex-start;
    margin-top: auto;
    margin-bottom: 80px;
  }
  .accuracy-chart i.under {
    margin-top: 80px;
  }
  .accuracy-chart i::before {
    position: absolute;
    inset: 0 calc(50% - 1px);
    background: var(--night-outline);
    content: "";
  }
  .accuracy-chart i::after {
    position: absolute;
    left: calc(50% - 5px);
    width: 10px;
    height: 10px;
    background: var(--gold);
    border-radius: 50%;
    content: "";
  }
  .accuracy-chart i.over::after {
    top: -5px;
  }
  .accuracy-chart i.under::after {
    bottom: -5px;
  }
  .accuracy-chart .date {
    display: block;
    height: 20px;
    font-size: 13px;
    line-height: 20px;
    color: var(--night-muted);
    white-space: nowrap;
  }
  @media (max-width: 349.98px) {
    .accuracy-chart .date {
      font-size: 11px;
    }
  }
  .accuracy .report-rows li {
    grid-template-columns: minmax(0, 1fr) auto;
  }
  .accuracy .report-rows .date {
    font-size: 14px;
    color: var(--night-muted);
  }

  /* When the student works best: each hour is a tower, filled by the share of it spent on task. */
  .habits {
    margin: 0 0 44px;
  }
  .habit-lead {
    display: grid;
    gap: 20px;
  }
  .habit-lead p {
    margin: 0;
  }
  .habit-lead :is(.lead-label, .lead-note) {
    display: block;
    color: var(--night-muted);
  }
  .habit-lead .lead-label {
    font-size: 15px;
    font-weight: 600;
  }
  .habit-lead strong {
    display: block;
    margin: 4px 0 6px;
    font: 400 clamp(26px, 8vw, 34px) / 1.15 var(--font-display);
    color: var(--night-text);
    text-wrap: balance;
  }
  .habit-lead .good strong {
    color: var(--gold);
  }
  .tab-body .hour-chart {
    display: flex;
    gap: clamp(6px, 1.4vw, 20px);
    margin: 28px 0 0;
    padding: 0;
    list-style: none;
  }
  .hour-chart li {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
    text-align: center;
  }
  .hour-chart .tower {
    display: flex;
    flex: 1;
    align-items: flex-end;
    box-sizing: border-box;
    min-height: 170px;
    border: 1.5px solid var(--night-outline);
    border-bottom-color: var(--night-muted);
    border-radius: 4px 4px 0 0;
  }
  .hour-chart .tower i {
    width: 100%;
    background: var(--night-outline);
    border-radius: 2px 2px 0 0;
  }
  .hour-chart .best .tower i {
    background: var(--gold);
  }
  .hour-chart .worst .tower i {
    background: var(--night-muted);
  }
  .hour-chart .hour {
    margin-top: 10px;
    font-size: 15px;
    font-weight: 600;
  }
  .hour-chart .share {
    font-size: 15px;
    color: var(--night-muted);
  }
  .hour-chart .best .share {
    color: var(--gold);
  }
  .next-time {
    margin-top: 30px;
  }
  .next-time h4 {
    margin: 0 0 6px;
    font: 600 15px/1.3 var(--font-body);
    color: var(--night-muted);
  }
  .next-time li {
    padding: 12px 0;
    font-size: 19px;
    font-weight: 600;
    line-height: 1.35;
    overflow-wrap: anywhere;
  }
  .next-time li + li {
    border-top: 1px solid var(--night-divider);
  }
  /* On a wide screen it's the whole first view: words on the left, the evening on the right. */
  @media (min-width: 900px) {
    .tab-body:has(.habits) {
      max-width: none;
    }
    .tab-body:has(.habits) > :not(.habits, .action-bar) {
      max-width: 720px;
    }
    .habits {
      display: grid;
      grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
      grid-template-rows: auto minmax(0, 1fr);
      column-gap: 72px;
      box-sizing: border-box;
      min-height: max(520px, calc(100svh - 84px - var(--action-bar-height)));
      padding-bottom: 36px;
    }
    .habit-lead {
      gap: 32px;
    }
    .habit-lead :is(.lead-label, .lead-note) {
      font-size: 18px;
    }
    .habit-lead strong {
      margin: 6px 0 8px;
      font-size: clamp(36px, 3.7vw, 60px);
    }
    .tab-body .hour-chart {
      grid-column: 2;
      grid-row: 1 / 3;
      margin: 0;
    }
    .hour-chart :is(.hour, .share) {
      font-size: 17px;
    }
    .next-time {
      align-self: end;
    }
    .next-time h4 {
      font-size: 18px;
    }
    .next-time li {
      padding: 16px 0;
      font-size: 24px;
    }
  }
  /* A long day: the towers carry the shares, and only the ends name their hour. */
  .tab-body .hour-chart.many {
    gap: clamp(3px, 0.7vw, 10px);
  }
  .many :is(.hour, .share) {
    white-space: nowrap;
  }
  .many .share,
  .many li:not(:first-child, :last-child) .hour {
    visibility: hidden;
  }
  .many .share {
    height: 0;
  }
  .many li:first-child .hour {
    align-self: flex-start;
  }
  .many li:last-child .hour {
    align-self: flex-end;
  }

  @media (prefers-reduced-motion: no-preference) {
    .tab-body {
      animation: tab-in 0.42s cubic-bezier(0.22, 1, 0.36, 1);
    }
    .skyline-chart .worked,
    .hour-chart .tower i {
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
