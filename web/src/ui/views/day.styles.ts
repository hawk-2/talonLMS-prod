import { css } from "lit";

/* Planning warnings and topic review. Tokens come from styles.ts. */
export const dayStyles = css`
  .app {
    overflow-x: clip;
  }
  .progress.num {
    font-weight: 400;
  }

  /* Planning: overlap warning cards under the calendar */
  .planning .hint {
    color: var(--fg-muted);
  }
  talon-planning-overlaps {
    display: block;
  }
  .overlap-cards {
    display: grid;
    gap: 10px;
    margin: 16px 0 8px;
  }
  .burnout-title {
    margin: 0;
  }
  .plan-check {
    max-width: 640px;
    margin: 24px 0 8px;
    overflow-wrap: anywhere;
  }
  .plan-check h3,
  .plan-check p {
    margin: 0;
  }
  .plan-check h4 {
    margin: 18px 0 4px;
  }
  .plan-check .written-by {
    color: var(--fg-muted);
    font-size: 14px;
  }
  .plan-check ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .plan-check li + li {
    margin-top: 10px;
  }
  /* Three buttons share a phone's width. */
  @media (max-width: 699.98px) {
    .planning .action-bar:has(button:nth-child(3)) button {
      flex: 1 1 auto;
      padding: 0 8px;
    }
    .planning .action-bar:has(button:nth-child(3)) .back {
      flex: 0 0 64px;
    }
  }
  .overlap-card {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 14px;
    padding: 14px 18px;
    color: var(--ember-ink);
    background: var(--ember-card);
    border-radius: var(--radius);
  }
  .overlap-icon {
    display: flex;
  }
  .overlap-body :is(h3, h4) {
    margin: 0;
    font: 700 calc(var(--heading-size) * 0.85) / 1.3 var(--font-body);
    color: var(--ink);
  }
  .overlap-body p {
    margin: 2px 0 0;
    font-size: 16px;
  }
  .overlap-min {
    margin: 0;
    font-weight: 600;
    font-size: 16px;
    white-space: nowrap;
  }
  .overlap-min .num {
    font-size: 20px;
  }
  .problems {
    margin: 0 0 12px;
    padding-left: 20px;
  }
  @media (max-width: 699.98px) {
    .overlap-card {
      grid-template-columns: auto minmax(0, 1fr);
    }
    .overlap-min {
      grid-column: 2;
    }
  }

  /* Topic review */
  .review {
    --accent-blue: #3a4a9f;
  }
  .course-name {
    margin: 0 0 8px;
    font: 700 var(--heading-size) / 1.25 var(--font-body);
  }
  .topic-rows {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .topic-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    column-gap: 16px;
    padding: 12px 0;
    border-top: 1px solid var(--line);
  }
  .topic-name {
    grid-row: span 2;
    font: 700 20px / 1.3 var(--font-body);
    text-transform: capitalize;
    overflow-wrap: anywhere;
  }
  .topic-status {
    font-weight: 700;
    text-align: right;
  }
  .topic-status.review {
    color: var(--ember-ink);
  }
  .topic-status.known {
    color: var(--accent-blue);
  }
  .topic-due {
    font-size: 16px;
    color: var(--ink-muted);
    text-align: right;
  }
  .review-card {
    margin-top: 24px;
    padding: 20px;
    border: 1px solid var(--line);
    border-radius: 12px;
  }
  .review-instruction {
    color: var(--ink-muted);
  }
  .review .question {
    margin: 0 0 16px;
    font-size: calc(var(--heading-size) * 1.2);
  }
  .review .explain {
    font-size: 18px;
  }
  .review .source {
    font-size: 15px;
    color: var(--ink-muted);
  }
  .date-card {
    margin-top: 24px;
    padding: 16px 20px;
    background: var(--fixed);
    border-radius: 12px;
  }
  .date-card h3 {
    margin: 0;
    font: 700 var(--heading-size) / 1.25 var(--font-body);
  }
  .date-where {
    margin: 4px 0 8px;
    font-size: 15px;
    font-weight: 700;
    color: var(--ink-muted);
  }
  .date-quote {
    margin: 0;
    font-size: 18px;
    color: var(--ink-muted);
  }

  .plain {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .plain li + li {
    margin-top: 4px;
  }
`;
