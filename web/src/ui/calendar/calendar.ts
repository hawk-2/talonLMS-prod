import { LitElement, css, html, nothing, type PropertyValues } from "lit";
import type { Assignment, Block, FixedEvent } from "../../core/records/index.ts";
import {
  MIN_BLOCK_PX,
  PX_PER_MINUTE,
  courseColor,
  courseOrder,
  findSpanOverlaps,
  layoutLanes,
  linesThatFit,
  overlapRanges,
  shownEnd,
  type Span,
} from "./layout.ts";
import { barHeight, barLabel, positionAt, positionOf, stopsUpTo } from "./bars.ts";
import { calendarStyles } from "./styles.ts";

const STEP = 5 * 60_000;
/** An hour's label this close to the current time would sit under its marker. */
const NOW_ROOM = 13 * 60_000;
const snap = (value: number) => Math.round(value / STEP) * STEP;
const stamp = (value: number) => new Date(value).toISOString();
const time = (value: number) =>
  new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(
    new Date(value),
  );

/** Clock face without AM or PM, for the grid labels and the current-time chip. */
const clock = (value: number) =>
  new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" })
    .formatToParts(new Date(value))
    .filter((part) => part.type !== "dayPeriod")
    .map((part) => part.value)
    .join("")
    .trim();
/** Each character in its own equal-width cell so changing numbers do not jitter. */
const cells = (text: string) =>
  [...text].map(
    (char) =>
      html`<span class="digit ${/\d/.test(char) ? "" : "colon"}" aria-hidden="true">${char}</span>`,
  );

const lockIcon = html`<svg
  class="lock"
  role="img"
  aria-label="Locked"
  width="13"
  height="15"
  viewBox="0 0 13.4 15.4"
  fill="none"
  stroke="currentColor"
  stroke-width="1.4"
  stroke-linecap="round"
  stroke-linejoin="round"
>
  <path
    d="M2.7 6.7V4.7C2.7 3.64 3.12 2.62 3.87 1.87C4.62 1.12 5.64.7 6.7.7C7.76.7 8.78 1.12 9.53 1.87C10.28 2.62 10.7 3.64 10.7 4.7V6.7M.7 6.7H12.7V14.7H.7V6.7Z"
  />
</svg>`;
const warningIcon = html`<svg
  width="16"
  height="16"
  viewBox="0 0 16 16"
  fill="none"
  stroke="currentColor"
  stroke-width="1.5"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
  <path d="M8 2.2L14.6 13.6H1.4L8 2.2Z" />
  <path d="M8 6.6V9.8" />
  <path d="M8 11.8V11.9" />
</svg>`;
const minusIcon = html`<svg
  width="18"
  height="18"
  viewBox="0 0 18 18"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  aria-hidden="true"
>
  <path d="M4 9H14" />
</svg>`;
const plusIcon = html`<svg
  width="18"
  height="18"
  viewBox="0 0 18 18"
  fill="none"
  stroke="currentColor"
  stroke-width="2"
  stroke-linecap="round"
  aria-hidden="true"
>
  <path d="M4 9H14M9 4V14" />
</svg>`;

export interface UnplacedBlock {
  block: Block;
  minutes: number;
  /** Its length isn't known yet, so it can't be placed. */
  pending?: boolean;
}
/** What the pop-up shows about an assignment, beyond its length. */
export interface BlockDetail {
  suggested?: number;
  reason?: string;
  instructions?: string;
  /** Shown under the instructions, such as buttons for adding a file. */
  more?: unknown;
}
export interface CalendarChange {
  blocks: Block[];
  unplaced: UnplacedBlock[];
}
/** One side of an overlap: a block the student placed, or a fixed event. */
export interface OverlapParty {
  id: string;
  title: string;
  fixed: boolean;
}
/** Two items that share time. `first` starts earlier; `start` and `end` are ISO timestamps. */
export interface CalendarOverlap {
  first: OverlapParty;
  second: OverlapParty;
  start: string;
  end: string;
  minutes: number;
}
interface Layout {
  spans: Span[];
  lanes: Map<string, { lane: number; lanes: number }>;
  order: string[];
}
type Mode = "move" | "resize";
interface Edit {
  id: string;
  mode: Mode;
  before: CalendarChange;
  startY: number;
  pointerId?: number;
  active: boolean;
  fromList: boolean;
  offset: number;
  startX: number;
  /** Kept from the start of a pointer drag, so the layout doesn't jump under the finger. */
  shown?: number;
  crowded?: boolean;
  moved?: boolean;
  /** Where the pointer is during a drag, and whether that's over the list. */
  x?: number;
  y?: number;
  overList?: boolean;
}
/** How far a placed block goes sideways before it can leave the timeline. */
const LEAVE_PX = 32;
/** A block needs this many minutes to show its two times on separate lines, or to be resized. */
const TWO_LINES = 25;
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
/** Dragging this close to the top or bottom of the screen scrolls the timeline. */
const EDGE_PX = 64;

/** Holding or dragging a block would otherwise select the text around it. */
function selectable(on: boolean) {
  const { style } = document.documentElement;
  for (const name of ["user-select", "-webkit-user-select"])
    if (on) style.removeProperty(name);
    else style.setProperty(name, "none");
}

/** A controlled calendar: listen for calendar-change and persist its detail. */
export class TalonCalendar extends LitElement {
  static styles = [
    calendarStyles,
    css`
      :host {
        display: block;
      }
    `,
  ];
  static properties = {
    opening: { attribute: false },
    stopTime: { attribute: false },
    blocks: { attribute: false },
    unplaced: { attribute: false },
    assignments: { attribute: false },
    fixedEvents: { attribute: false },
    offEvents: { attribute: false },
    switchable: { attribute: false },
    now: { attribute: false },
    details: { attribute: false },
    announcement: { state: true },
    sheet: { state: true },
    clock: { state: true },
    finger: { state: true },
  };
  declare opening: string;
  declare stopTime: string;
  declare blocks: Block[];
  declare unplaced: UnplacedBlock[];
  declare assignments: Assignment[];
  declare fixedEvents: FixedEvent[];
  /** Calendar events the student switched off. They're drawn, and nothing overlaps them. */
  declare offEvents: FixedEvent[];
  /** The events, on or off, that a tap switches. */
  declare switchable: string[];
  /** Time shown by the current-time line (ISO string or epoch ms). Defaults to the real clock. */
  declare now: string | number | undefined;
  /** Shown in a block's pop-up, by assignment id. */
  declare details: Record<string, BlockDetail>;
  /** Where the finger is along the length bars, while it's on them. */
  declare private finger: number | undefined;
  declare private announcement: string;
  declare private sheet: string | undefined;
  declare private clock: number;

  constructor() {
    super();
    this.opening = "";
    this.stopTime = "";
    this.blocks = [];
    this.unplaced = [];
    this.assignments = [];
    this.fixedEvents = [];
    this.offEvents = [];
    this.switchable = [];
    this.announcement = "";
    this.sheet = undefined;
    this.now = undefined;
    this.details = {};
    this.finger = undefined;
    this.clock = Date.now();
  }
  private edit?: Edit;
  /** A drag ends with a click on the same block, which mustn't open the pop-up. */
  private dragged = false;
  private ticker?: ReturnType<typeof setInterval>;
  private scroller?: number;
  private sheetReturn?: string;

  connectedCallback() {
    super.connectedCallback();
    this.ticker = setInterval(() => (this.clock = Date.now()), 30_000);
    // Safari only lets a page stop a touch from scrolling if this was here before the touch began.
    this.addEventListener("touchmove", this.touchMove, { passive: false });
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    clearInterval(this.ticker);
    this.removeEventListener("touchmove", this.touchMove);
    this.cancel();
    this.sheet = undefined;
    this.detach();
  }
  protected updated(changed: PropertyValues) {
    if (!changed.has("sheet")) return;
    if (this.sheet) {
      this.renderRoot.querySelector<HTMLElement>(".sheet")?.focus({ preventScroll: true });
      this.grow();
    } else if (this.sheetReturn) {
      const id = CSS.escape(this.sheetReturn);
      this.sheetReturn = undefined;
      this.renderRoot
        .querySelector<HTMLElement>(`[data-block="${id}"] .block-button`)
        ?.focus({ preventScroll: true });
    }
  }
  /** Moves the pop-up's box onto its block, so it can grow out of it and shrink back into it. */
  private fromBlock(sheet: HTMLElement, id: string): Keyframe | undefined {
    const block = this.renderRoot.querySelector<HTMLElement>(`[data-block="${CSS.escape(id)}"]`);
    if (!block) return undefined;
    const from = block.getBoundingClientRect(),
      to = sheet.getBoundingClientRect();
    if (!from.width || !to.width || !to.height) return undefined;
    const x = from.left + from.width / 2 - (to.left + to.width / 2),
      y = from.top + from.height / 2 - (to.top + to.height / 2);
    return {
      transform: `translate(${x}px, ${y}px) scale(${from.width / to.width}, ${from.height / to.height})`,
      backgroundColor: getComputedStyle(block).backgroundColor,
    };
  }
  /** The block opens into the pop-up. Everything in it works while it's still moving. */
  private grow() {
    const sheet = this.renderRoot.querySelector<HTMLElement>(".sheet");
    const from = sheet && this.sheet && !calm() ? this.fromBlock(sheet, this.sheet) : undefined;
    if (!sheet || !from) return;
    sheet.animate([from, {}], { duration: 340, easing: "cubic-bezier(0.2, 0.9, 0.25, 1)" });
    sheet
      .querySelector(".sheet-body")
      ?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.25 }, { opacity: 1 }], { duration: 300 });
  }
  /** A picture of the pop-up shrinks back into the block. The planner underneath already works. */
  private shrink() {
    const sheet = this.renderRoot.querySelector<HTMLElement>(".sheet");
    const id = this.sheet;
    if (!sheet || !id || calm()) return;
    const copy = sheet.cloneNode(true) as HTMLElement;
    copy.classList.add("leaving");
    copy.inert = true;
    copy.setAttribute("aria-hidden", "true");
    for (const el of [copy, ...copy.querySelectorAll("[id]")]) el.removeAttribute("id");
    void this.updateComplete.then(() => {
      this.renderRoot.append(copy);
      const to = this.fromBlock(copy, id);
      copy.querySelector(".sheet-body")?.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 110,
        fill: "forwards",
      });
      const done = () => copy.remove();
      copy
        .animate([{}, { ...to, opacity: to ? 0.6 : 0 }], {
          duration: 220,
          easing: "cubic-bezier(0.4, 0, 0.6, 1)",
        })
        .finished.then(done, done);
    });
  }
  /** Pairs of items that share time, for a parent that shows an overlap card. */
  get overlaps(): CalendarOverlap[] {
    const party = (span: Span): OverlapParty => {
      const fixed = span.key.startsWith("f:");
      const id = span.key.slice(2);
      const title = fixed
        ? (this.fixedEvents.find((e) => e.id === id)?.title ?? "Event")
        : (() => {
            const block = this.blocks.find((b) => b.id === id);
            return block ? this.blockTitle(block) : "Work";
          })();
      return { id, title, fixed };
    };
    return findSpanOverlaps(this.spans()).map(({ a, b, start, end, minutes }) => {
      const [first, second] = a.start <= b.start ? [a, b] : [b, a];
      return {
        first: party(first),
        second: party(second),
        start: stamp(start),
        end: stamp(end),
        minutes,
      };
    });
  }
  private spans(): Span[] {
    return [
      ...this.blocks.map((b) => ({
        key: `b:${b.id}`,
        start: Date.parse(b.start),
        end: Date.parse(b.end),
      })),
      ...this.fixedEvents.map((e) => ({
        key: `f:${e.id}`,
        start: Date.parse(e.start),
        end: Date.parse(e.end),
        fixed: true,
      })),
    ];
  }
  /** Everything drawn side by side, which counts the events that are off. */
  private drawn(spans = this.spans()): Span[] {
    return [
      ...spans,
      ...this.offEvents.map((e) => ({
        key: `f:${e.id}`,
        start: Date.parse(e.start),
        end: Date.parse(e.end),
        fixed: true,
      })),
    ];
  }
  private get nowMs() {
    const given = typeof this.now === "string" ? Date.parse(this.now) : this.now;
    return typeof given === "number" && Number.isFinite(given) ? given : this.clock;
  }
  private get start() {
    return Date.parse(this.opening);
  }
  private get stop() {
    return Date.parse(this.stopTime);
  }
  /** End of the drawn timeline. A pointer drag keeps the end it started with. */
  private get shown() {
    if (this.edit?.shown !== undefined) return this.edit.shown;
    const now = this.nowMs;
    return shownEnd(this.start, this.stop, [
      ...this.blocks.map((b) => Date.parse(b.end)),
      ...[...this.fixedEvents, ...this.offEvents]
        .filter((e) => Date.parse(e.start) < this.stop)
        .map((e) => Date.parse(e.end)),
      ...this.unplaced.map((u) => this.start + u.minutes * 60_000),
      ...(now < this.stop ? [now] : []),
    ]);
  }
  /** Length of the drawn timeline. */
  private get duration() {
    return this.shown - this.start;
  }
  private blockTitle(block: Block) {
    return (
      this.assignments.find((a) => a.id === block.assignmentId)?.title ?? block.topic ?? "Work"
    );
  }
  private snapshot(): CalendarChange {
    return {
      blocks: this.blocks.map((b) => ({ ...b })),
      unplaced: this.unplaced.map((u) => ({ ...u, block: { ...u.block } })),
    };
  }
  private announce(block: Block, prefix: string) {
    const warnings = this.warnings(block);
    this.announcement = `${prefix} ${this.blockTitle(block)}, ${time(Date.parse(block.start))} to ${time(Date.parse(block.end))}${warnings.length ? `. ${warnings.join(". ")}` : ""}.`;
  }
  private warnings(block: Block): string[] {
    const start = Date.parse(block.start),
      end = Date.parse(block.end);
    const overlap = [...this.blocks.filter((b) => b.id !== block.id), ...this.fixedEvents].some(
      (other) => start < Date.parse(other.end) && end > Date.parse(other.start),
    );
    const assignment = this.assignments.find((a) => a.id === block.assignmentId);
    return [
      ...(overlap ? ["Overlaps another event"] : []),
      ...(assignment && end > Date.parse(assignment.dueAt) ? ["Past deadline"] : []),
    ];
  }
  private begin(id: string, mode: Mode, startY: number, pointerId?: number, startX = 0) {
    const block =
      this.blocks.find((b) => b.id === id) ?? this.unplaced.find((u) => u.block.id === id)?.block;
    if (!block || block.locked || this.edit) return;
    const fromList = !this.blocks.some((b) => b.id === id);
    const rect = this.renderRoot.querySelector<HTMLElement>(".track")?.getBoundingClientRect();
    this.edit = {
      id,
      mode,
      shown: pointerId === undefined ? undefined : this.shown,
      crowded: pointerId === undefined ? undefined : this.crowded(),
      before: this.snapshot(),
      startX,
      startY,
      pointerId,
      active: pointerId === undefined,
      fromList,
      offset:
        rect && !fromList
          ? startY -
            (rect.top +
              ((Date.parse(mode === "resize" ? block.end : block.start) - this.start) /
                this.duration) *
                rect.height)
          : 0,
    };
    if (pointerId === undefined)
      this.announcement = `${this.blockTitle(block)} selected. Use arrow keys to move, R to resize, Delete to remove, Enter to save, Escape to cancel.`;
  }
  private setPosition(start: number, end: number) {
    const edit = this.edit;
    if (!edit) return;
    let block = this.blocks.find((b) => b.id === edit.id);
    const item = this.unplaced.find((u) => u.block.id === edit.id);
    if (!block && item) {
      block = { ...item.block };
      this.unplaced = this.unplaced.filter((u) => u.block.id !== edit.id);
      this.blocks = [...this.blocks, block];
    }
    if (!block) return;
    const next = { ...block, start: stamp(start), end: stamp(end) };
    this.blocks = this.blocks.map((b) => (b.id === edit.id ? next : b));
    if (item && edit.pointerId === undefined)
      void this.updateComplete.then(() =>
        this.renderRoot
          .querySelector<HTMLButtonElement>(
            `.placed[data-block="${CSS.escape(edit.id)}"] .block-button`,
          )
          ?.focus(),
      );
    this.announce(next, edit.mode === "resize" ? "Resized" : "Moved");
  }
  private unplace() {
    const block = this.blocks.find((b) => b.id === this.edit?.id);
    if (!block) return;
    this.blocks = this.blocks.filter((b) => b.id !== block.id);
    this.unplaced = [
      ...this.unplaced,
      { block, minutes: (Date.parse(block.end) - Date.parse(block.start)) / 60_000 },
    ];
    this.announcement = `${this.blockTitle(block)} returned to unplaced blocks.`;
  }
  private commit() {
    if (!this.edit) return;
    this.edit = undefined;
    this.requestUpdate(); // The timeline may grow now that the drag no longer holds its length.
    this.dispatchEvent(
      new CustomEvent<CalendarChange>("calendar-change", {
        detail: this.snapshot(),
        bubbles: true,
        composed: true,
      }),
    );
  }
  private cancel() {
    if (!this.edit) return;
    const before = this.edit.before;
    this.blocks = before.blocks;
    this.unplaced = before.unplaced;
    this.edit = undefined;
    this.announcement = "Change cancelled.";
  }
  private crowded() {
    return (
      !this.unplaced.length &&
      [...layoutLanes(this.drawn()).values()].some((lane) => lane.lanes > 1)
    );
  }
  /** True while a block is being dragged, moved by keyboard, or open in the pop-up. */
  get editing() {
    return !!this.edit || !!this.sheet;
  }
  private get dragging() {
    return this.edit?.pointerId !== undefined && this.edit.active && !this.sheet;
  }
  private touchMove = (event: TouchEvent) => {
    if (this.dragging && event.cancelable) event.preventDefault();
  };
  private pointerDown(event: PointerEvent, block: Block, mode: Mode) {
    if (event.button !== 0 || block.locked) return;
    this.begin(block.id, mode, event.clientY, event.pointerId, event.clientX);
    if (!this.edit) return;
    selectable(false);
    this.dragged = false;
    this.edit.active = true;
    this.requestUpdate();
    if (event.pointerType !== "touch") event.preventDefault();
    window.addEventListener("pointermove", this.pointerMove, { passive: false });
    window.addEventListener("pointerup", this.pointerUp);
    window.addEventListener("pointercancel", this.pointerCancel);
    window.addEventListener("keydown", this.pointerKey);
  }
  private pointerMove = (event: PointerEvent) => {
    const edit = this.edit;
    if (!edit || edit.pointerId !== event.pointerId) return;
    const distance = Math.hypot(event.clientX - edit.startX, event.clientY - edit.startY);
    event.preventDefault();
    if (!edit.moved && distance <= 4) return;
    edit.moved = true;
    edit.x = event.clientX;
    edit.y = event.clientY;
    this.dragTo();
    this.scroller ??= requestAnimationFrame(this.edgeScroll);
  };
  /** Shows the block where the pointer is: snapped to the timeline, or loose over the list. */
  private dragTo() {
    const edit = this.edit;
    if (!edit || edit.x === undefined || edit.y === undefined) return;
    edit.overList = edit.mode === "move" && this.inList(edit.x, edit.y);
    if (edit.overList) {
      this.blocks = edit.before.blocks;
      this.unplaced = edit.before.unplaced;
      this.requestUpdate();
      return;
    }
    const track = this.renderRoot.querySelector<HTMLElement>(".track")?.getBoundingClientRect();
    if (!track) return;
    const at = (y: number) => snap(this.start + ((y - track.top) / track.height) * this.duration);
    const initial = edit.before.blocks.find((b) => b.id === edit.id);
    const item = edit.before.unplaced.find((u) => u.block.id === edit.id);
    const length = initial
      ? Date.parse(initial.end) - Date.parse(initial.start)
      : (item?.minutes ?? 5) * 60_000;
    if (edit.mode === "resize" && initial) {
      const start = Date.parse(initial.start);
      this.setPosition(
        start,
        Math.min(this.shown, Math.max(start + STEP, at(edit.y - edit.offset))),
      );
    } else if (length <= this.duration) {
      const start = Math.min(this.shown - length, Math.max(this.start, at(edit.y - edit.offset)));
      this.setPosition(start, start + length);
    }
  }
  /** Keeps scrolling while a dragged block is held near the top or bottom of the screen. */
  private edgeScroll = () => {
    this.scroller = undefined;
    const edit = this.edit;
    if (!this.dragging || !edit?.moved || edit.y === undefined) return;
    if (!edit.overList) {
      // The app's bars cover the bottom of the screen.
      const style = getComputedStyle(this);
      const bars = ["--action-bar-height", "--bottom-nav-height"].reduce(
        (sum, name) => sum + (Number.parseFloat(style.getPropertyValue(name)) || 0),
        0,
      );
      // On a wide screen the timeline scrolls inside its card, and everywhere else with the page.
      const main = this.closest("main");
      const card = main && getComputedStyle(main).overflowY === "auto" ? main : undefined;
      const view = card?.getBoundingClientRect();
      const above = (view?.top ?? 0) + EDGE_PX - edit.y;
      const below = edit.y - ((view?.bottom ?? window.innerHeight) - bars - EDGE_PX);
      const by = above > 0 ? -above : below > 0 ? below : 0;
      const scrolled = () => card?.scrollTop ?? window.scrollY;
      const from = scrolled();
      if (by) (card ?? window).scrollBy(0, Math.max(-12, Math.min(12, by / 4)));
      if (scrolled() !== from) this.dragTo();
    }
    this.scroller = requestAnimationFrame(this.edgeScroll);
  };
  /**
   * Whether letting go here takes the block off the timeline: anywhere on the list's side of the
   * screen, or in the bar at the bottom when a phone shows the list under the timeline.
   */
  private inList(x: number, y: number) {
    const edit = this.edit;
    const rect = (selector: string) =>
      this.renderRoot.querySelector<HTMLElement>(selector)?.getBoundingClientRect();
    const track = rect(".track"),
      list = rect(".unplaced");
    if (!edit || !track || !list) return false;
    if (list.left >= track.right)
      return x >= list.left && (edit.fromList || x - edit.startX >= LEAVE_PX);
    const drop = rect(".drop");
    return (!!drop?.height && y >= drop.top) || (y >= list.top && y <= list.bottom);
  }
  private pointerUp = (event: PointerEvent) => {
    const edit = this.edit;
    if (!edit || event.pointerId !== edit.pointerId) return;
    this.dragged = !!edit.moved;
    // Nothing moved: the click that follows opens the pop-up. Opening it here would put it under
    // the finger, and an iPhone would then send that click to the backdrop.
    if (!edit.moved) {
      this.edit = undefined;
      this.requestUpdate();
    } else {
      this.dragTo();
      if (edit.overList && edit.fromList) this.cancel();
      else {
        if (edit.overList) this.unplace();
        this.commit();
      }
    }
    this.detach();
  };
  private pressed(block: Block) {
    const { dragged } = this;
    this.dragged = false;
    if (!dragged && !this.edit && !block.locked) this.openSheet(block.id);
  }
  private pointerKey = (event: KeyboardEvent) => {
    if (event.key === "Escape" && this.edit?.pointerId !== undefined) {
      event.preventDefault();
      this.dragged = true;
      this.cancel();
      this.detach();
    }
  };
  private pointerCancel = (event: PointerEvent) => {
    if (this.edit?.pointerId === event.pointerId) {
      this.cancel();
      this.detach();
    }
  };
  private detach() {
    if (this.scroller !== undefined) cancelAnimationFrame(this.scroller);
    this.scroller = undefined;
    selectable(true);
    window.removeEventListener("pointermove", this.pointerMove);
    window.removeEventListener("pointerup", this.pointerUp);
    window.removeEventListener("pointercancel", this.pointerCancel);
    window.removeEventListener("keydown", this.pointerKey);
  }
  private keyDown(event: KeyboardEvent, block: Block) {
    if (block.locked) return;
    if (event.key === "Escape" && this.edit) {
      event.preventDefault();
      this.cancel();
      this.detach();
      return;
    }
    if ((event.key === "Enter" || event.key === " ") && !this.edit) {
      event.preventDefault();
      this.begin(block.id, "move", 0);
      return;
    }
    if (!this.edit || this.edit.id !== block.id || this.edit.pointerId !== undefined) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      this.commit();
      return;
    }
    if (event.key.toLowerCase() === "l") {
      event.preventDefault();
      this.openSheet(block.id);
      return;
    }
    if (event.key.toLowerCase() === "r") {
      event.preventDefault();
      this.edit.mode = this.edit.mode === "move" ? "resize" : "move";
      this.announcement = `${this.edit.mode} mode. Use arrow keys.`;
      return;
    }
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      this.unplace();
      this.commit();
      return;
    }
    if (!["ArrowUp", "ArrowDown"].includes(event.key)) return;
    event.preventDefault();
    const delta = event.key === "ArrowUp" ? -STEP : STEP;
    const current = this.blocks.find((b) => b.id === block.id);
    const item = this.unplaced.find((u) => u.block.id === block.id);
    if (!current && item) {
      const length = item.minutes * 60_000;
      if (length <= this.stop - this.start) this.setPosition(this.start, this.start + length);
      return;
    }
    if (!current) return;
    const start = Date.parse(current.start),
      end = Date.parse(current.end);
    if (this.edit.mode === "resize")
      this.setPosition(start, Math.min(this.stop, Math.max(start + STEP, end + delta)));
    else {
      const next = Math.min(this.stop - (end - start), Math.max(this.start, start + delta));
      this.setPosition(next, next + end - start);
    }
  }
  private openSheet(id: string) {
    if (!this.edit) this.begin(id, "resize", 0);
    if (!this.edit || this.edit.id !== id) return;
    const block =
      this.blocks.find((b) => b.id === id) ?? this.unplaced.find((u) => u.block.id === id)?.block;
    if (!block) return;
    this.edit.mode = "resize";
    this.sheetReturn = id;
    this.sheet = id;
    this.announcement = `${this.blockTitle(block)} length. Use the arrow keys or buttons, then press Done.`;
  }
  /** Length in minutes of the block in the sheet, with the most and least it may have. */
  private sheetState() {
    const id = this.sheet;
    if (!id) return undefined;
    const block = this.blocks.find((b) => b.id === id);
    if (block) {
      const start = Date.parse(block.start);
      return {
        block,
        placed: true,
        minutes: (Date.parse(block.end) - start) / 60_000,
        max: Math.floor((this.stop - start) / STEP) * 5,
      };
    }
    const item = this.unplaced.find((u) => u.block.id === id);
    if (!item) return undefined;
    return {
      block: item.block,
      placed: false,
      minutes: item.minutes,
      max: Math.floor((this.stop - this.start) / STEP) * 5,
    };
  }
  private setLength(wanted: number) {
    const state = this.sheetState();
    if (!state || !this.edit) return;
    const minutes = Math.min(state.max, Math.max(5, wanted));
    if (minutes === state.minutes) return;
    if (state.placed) {
      const start = Date.parse(state.block.start);
      this.setPosition(start, start + minutes * 60_000);
    } else {
      this.unplaced = this.unplaced.map((u) =>
        u.block.id === state.block.id ? { ...u, minutes } : u,
      );
      this.announcement = `${this.blockTitle(state.block)} length ${minutes} minutes.`;
    }
  }
  private stepSheet(direction: 1 | -1) {
    this.setLength((this.sheetState()?.minutes ?? 0) + direction * 5);
  }
  private saveSheet() {
    const edit = this.edit;
    this.closeSheet();
    if (!edit) return;
    if (JSON.stringify(this.snapshot()) === JSON.stringify(edit.before)) this.edit = undefined;
    else this.commit();
  }
  private dismissSheet() {
    this.closeSheet();
    this.cancel();
  }
  private takeOff() {
    this.closeSheet();
    this.unplace();
    this.commit();
  }
  private closeSheet() {
    this.shrink();
    this.finger = undefined;
    this.sheet = undefined;
  }
  private barsPointer(event: PointerEvent) {
    const bars = event.currentTarget as HTMLElement;
    if (event.type === "pointerdown") {
      if (event.button !== 0) return;
      event.preventDefault();
      bars.focus({ preventScroll: true });
      bars.setPointerCapture(event.pointerId);
    } else if (!bars.hasPointerCapture(event.pointerId)) return;
    const state = this.sheetState();
    if (!state) return;
    const stops = stopsUpTo(state.max);
    const { left, width } = bars.getBoundingClientRect();
    this.finger = positionAt(event.clientX, left, width, stops.length);
    this.setLength(stops[Math.round(this.finger)]!);
  }
  private barsTemplate(minutes: number, max: number, title: string) {
    const stops = stopsUpTo(max);
    const at = positionOf(minutes, stops);
    const position = this.finger ?? at;
    const release = () => (this.finger = undefined);
    const move = (e: PointerEvent) => this.barsPointer(e);
    return html`<div
      class="bars ${this.finger === undefined ? "" : "held"}"
      role="slider"
      tabindex="0"
      aria-label=${`Minutes for ${title}`}
      aria-valuemin="5"
      aria-valuemax=${max}
      aria-valuenow=${minutes}
      aria-valuetext=${`${minutes} minutes`}
      @pointerdown=${move}
      @pointermove=${move}
      @pointerup=${release}
      @pointercancel=${release}
      @lostpointercapture=${release}
    >
      ${stops.map(
        (stop, i) =>
          html`<span
            class="bar ${i <= at + 0.01 ? "on" : ""}"
            style=${`--h:${barHeight(i, position).toFixed(3)}`}
            ><i></i><b>${barLabel(stop)}</b></span
          >`,
      )}
    </div>`;
  }
  private sheetKey(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      this.dismissSheet();
    } else if (event.key === "ArrowLeft" || event.key === "ArrowDown") {
      event.preventDefault();
      this.stepSheet(-1);
    } else if (event.key === "ArrowRight" || event.key === "ArrowUp") {
      event.preventDefault();
      this.stepSheet(1);
    } else if (event.key === "Tab") {
      const focusable = [
        ...this.renderRoot.querySelectorAll<HTMLElement>(
          ".sheet:not(.leaving) :is(button:not(:disabled), [tabindex='0'])",
        ),
      ];
      const first = focusable[0],
        last = focusable.at(-1);
      const active = (this.renderRoot as ShadowRoot).activeElement;
      if (!first || !last) return;
      if (event.shiftKey && (active === first || active?.classList.contains("sheet"))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    }
  }
  private sheetTemplate() {
    const state = this.sheetState();
    if (!state) return nothing;
    const { block, placed, minutes, max } = state;
    const warnings = placed ? this.warnings(block) : [];
    const title = this.blockTitle(block);
    const detail = this.details[block.assignmentId ?? ""] ?? {};
    const { suggested } = detail;
    return html`<div class="scrim" @click=${() => this.saveSheet()}></div>
      <div
        class="sheet ${detail.instructions ? "reads" : ""}"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheet-title"
        tabindex="-1"
        @keydown=${(e: KeyboardEvent) => this.sheetKey(e)}
      >
        <div class="sheet-body">
          <h2 id="sheet-title">${title}</h2>
          <p class="sub">
            ${placed ? `${time(Date.parse(block.start))} to ${time(Date.parse(block.end))}` : "Not on the timeline yet"}
          </p>
          <div class="stepper">
            <button
              class="step"
              aria-label="Shorten by 5 minutes"
              ?disabled=${minutes <= 5}
              @click=${() => this.stepSheet(-1)}
            >
              ${minusIcon}
            </button>
            <div class="number" role="status" aria-label=${`${minutes} minutes`}>
              ${cells(String(minutes))}<span class="unit" aria-hidden="true">min</span>
            </div>
            <button
              class="step"
              aria-label="Lengthen by 5 minutes"
              ?disabled=${minutes >= max}
              @click=${() => this.stepSheet(1)}
            >
              ${plusIcon}
            </button>
          </div>
          ${this.barsTemplate(minutes, max, title)}
          ${
            warnings.length
              ? html`<ul class="notes">
                  ${warnings.map((w) => html`<li>${warningIcon}${w}</li>`)}
                </ul>`
              : nothing
          }
          ${
            suggested && suggested !== minutes && suggested <= max
              ? html`<button class="quiet" @click=${() => this.setLength(suggested)}>
                  Use Talon's ${suggested} minutes
                </button>`
              : nothing
          }
          ${detail.reason ? html`<p class="reason">${detail.reason}</p>` : nothing}
          ${detail.instructions ? html`<p class="given" tabindex="0" role="region" aria-label="Instructions">${detail.instructions}</p>` : nothing}
          ${detail.more ?? nothing}
          <button class="primary" @click=${() => this.saveSheet()}>Done</button>
          <div class="pair">
            ${
              placed
                ? html`<button class="quiet" @click=${() => this.takeOff()}>
                    Take off timeline
                  </button>`
                : nothing
            }
            <button class="quiet" @click=${() => this.dismissSheet()}>Cancel</button>
          </div>
        </div>
      </div>`;
  }
  private blockTemplate(block: Block, placed: boolean, layout?: Layout) {
    const warnings = placed ? this.warnings(block) : [];
    const title = this.blockTitle(block);
    const tone = courseColor(this.courseOf(block), layout?.order ?? []);
    if (!placed) {
      const item = this.listed().find((u) => u.block.id === block.id);
      const minutes = item?.minutes ?? 0;
      const lifted = this.dragging && this.edit?.id === block.id;
      return html`<div
        class="block ${lifted ? "lifted" : ""}"
        style=${`--tone:${tone}`}
        data-block=${block.id}
      >
        <button
          class="block-button"
          aria-label=${`${title}${block.locked ? ", locked" : ", editable"}, unplaced`}
          ?disabled=${block.locked || item?.pending}
          @pointerdown=${(e: PointerEvent) => this.pointerDown(e, block, "move")}
          @click=${() => this.pressed(block)}
          @keydown=${(e: KeyboardEvent) => this.keyDown(e, block)}
        >
          <span class="title">${title}</span>
          ${
            item?.pending
              ? html`<span class="amount"><span class="unit">Estimating…</span></span>`
              : html`<span class="amount"
                  >${cells(String(minutes))}<span class="unit">min</span></span
                >`
          }
        </button>
      </div>`;
    }
    const start = Date.parse(block.start),
      end = Date.parse(block.end);
    const minutes = (end - start) / 60_000;
    const lane = layout?.lanes.get(`b:${block.id}`) ?? { lane: 0, lanes: 1 };
    const heightPx = Math.max(MIN_BLOCK_PX, minutes * PX_PER_MINUTE) - 2;
    const shape = minutes < TWO_LINES ? "short" : minutes < 45 ? "compact" : "";
    const lines = shape ? 1 : linesThatFit(heightPx - 32, 18, 8);
    const self: Span = { key: `b:${block.id}`, start, end };
    const shades = overlapRanges(self, layout?.spans ?? []);
    const style = [
      `--top:${((start - this.start) / this.duration) * 100}%`,
      `--height:${((end - start) / this.duration) * 100}%`,
      `--left:${(lane.lane / lane.lanes) * 100}%`,
      `--width:${100 / lane.lanes}%`,
      `--tone:${tone}`,
      `--lines:${lines}`,
    ].join(";");
    return html`<div
      class="block placed ${block.locked ? "locked" : "editable"} ${
        shape
      } ${warnings.length ? "warning" : ""} ${
        this.edit?.id === block.id && this.edit.active
          ? this.edit.overList
            ? "lifted"
            : "editing"
          : ""
      }"
      style=${style}
      data-block=${block.id}
    >
      ${shades.map(
        (range) =>
          html`<span
            class="shade"
            style=${`top:${((range.start - start) / (end - start)) * 100}%;height:${((range.end - range.start) / (end - start)) * 100}%`}
          ></span>`,
      )}
      <button
        class="block-button"
        aria-label=${`${title}${block.locked ? ", locked" : ", editable"}, ${time(start)} to ${time(end)}`}
        ?disabled=${block.locked}
        @pointerdown=${(e: PointerEvent) => this.pointerDown(e, block, "move")}
        @click=${() => this.pressed(block)}
        @keydown=${(e: KeyboardEvent) => this.keyDown(e, block)}
      >
        <span class="when from">${clock(start)}</span>
        ${shape === "short" ? html`<span class="when to">– ${clock(end)}</span>` : nothing}
        <span class="title">${title}</span>
        ${shape === "short" ? nothing : html`<span class="when to">${clock(end)}</span>`}
      </button>
      ${block.locked ? lockIcon : nothing}
      ${warnings.map(
        (warning) =>
          html`<span class="warning-text"
            >${warningIcon}<span class="label">${warning}</span></span
          >`,
      )}
      ${
        // It stays during its own drag, however short the block gets: a phone stops sending a
        // touch's moves once the thing it started on is gone.
        !block.locked &&
        (minutes >= TWO_LINES || (this.edit?.id === block.id && this.edit.mode === "resize"))
          ? html`<button
              class="resize"
              aria-label=${`Resize ${title}`}
              @pointerdown=${(e: PointerEvent) => this.pointerDown(e, block, "resize")}
              @keydown=${(e: KeyboardEvent) => this.keyDown(e, block)}
            ></button>`
          : nothing
      }
    </div>`;
  }
  /**
   * The list as drawn. A block dragged out of it keeps its place there until it's dropped, because
   * a phone stops sending a touch's moves once the thing it started on is gone.
   */
  private listed() {
    const edit = this.edit;
    return edit?.fromList && this.dragging ? edit.before.unplaced : this.unplaced;
  }
  /** The block under the pointer while it isn't over the timeline. */
  private ghostTemplate(layout: Layout) {
    const edit = this.edit;
    if (!this.dragging || !edit?.overList) return nothing;
    const block = [...edit.before.blocks, ...edit.before.unplaced.map((u) => u.block)].find(
      (b) => b.id === edit.id,
    );
    if (!block) return nothing;
    const tone = courseColor(this.courseOf(block), layout.order);
    return html`<div
      class="ghost"
      aria-hidden="true"
      style=${`--tone:${tone};left:${edit.x}px;top:${edit.y}px`}
    >
      ${this.blockTitle(block)}
    </div>`;
  }
  private courseOf(block: Block) {
    return (
      this.assignments.find((a) => a.id === block.assignmentId)?.course ?? block.topic ?? "Review"
    );
  }
  private switchEvent(id: string, on: boolean) {
    this.dispatchEvent(new CustomEvent("event-switch", { detail: { id, on } }));
  }
  private fixedTemplate(event: FixedEvent, layout: Layout, on = true) {
    const start = Date.parse(event.start),
      end = Date.parse(event.end);
    const lane = layout.lanes.get(`f:${event.id}`) ?? { lane: 0, lanes: 1 };
    const heightPx = Math.max(MIN_BLOCK_PX, ((end - start) / 60_000) * PX_PER_MINUTE) - 2;
    const self: Span = { key: `f:${event.id}`, start, end, fixed: true };
    const shades = on ? overlapRanges(self, layout.spans) : [];
    const style = [
      `--top:${((start - this.start) / this.duration) * 100}%`,
      `--height:${((end - start) / this.duration) * 100}%`,
      `--left:${(lane.lane / lane.lanes) * 100}%`,
      `--width:${100 / lane.lanes}%`,
      `--lines:${linesThatFit(heightPx, 18, 8)}`,
    ].join(";");
    return html`<div class="fixed ${on ? "" : "off"}" style=${style} data-fixed=${event.id}>
      ${shades.map(
        (range) =>
          html`<span
            class="shade"
            style=${`top:${((range.start - start) / (end - start)) * 100}%;height:${((range.end - range.start) / (end - start)) * 100}%`}
          ></span>`,
      )}
      ${on ? lockIcon : nothing}
      ${
        this.switchable.includes(event.id)
          ? html`<button
              class="switch"
              aria-label=${`Block out ${event.title}`}
              aria-pressed=${on}
              @click=${() => this.switchEvent(event.id, !on)}
            ></button>`
          : nothing
      }
      ${shades.length ? html`<span class="fixed-warning">${warningIcon}</span>` : nothing}
      <span class="name">${event.title}</span>
    </div>`;
  }
  render() {
    if (!Number.isFinite(this.start) || !Number.isFinite(this.stop) || this.stop <= this.start)
      return html`<p>Choose a valid opening and stop time.</p>`;
    const hour = 60 * 60_000;
    const ticks: { at: number; half: boolean; unlabeled?: boolean }[] = [];
    for (let t = this.start; t <= this.shown; t += hour) {
      ticks.push({ at: t, half: false });
      if (t + hour / 2 < this.shown) ticks.push({ at: t + hour / 2, half: true });
    }
    const lastHour = ticks.filter((t) => !t.half).at(-1)!.at;
    if (lastHour !== this.shown)
      ticks.push({ at: this.shown, half: false, unlabeled: this.shown - lastHour < hour / 2 });
    const spans = this.spans();
    const layout: Layout = {
      spans,
      lanes: layoutLanes(this.drawn(spans)),
      order: courseOrder(this.assignments.map((a) => a.course)),
    };
    const crowded = this.edit?.crowded ?? this.crowded();
    const listed = this.listed();
    const edit = this.edit;
    /** A placed block is on the move, so show where it can be taken off. */
    const taking = this.dragging && !!edit?.moved && edit.mode === "move" && !edit.fromList;
    const now = this.nowMs;
    const showNow = now >= this.start && now <= this.shown;
    return html`${
        listed.length
          ? html`<p class="hint">
              Drag a block onto the timeline.
              <span class="for-touch">Tap</span><span class="for-mouse">Click</span> it to change
              its length.
            </p>`
          : nothing
      }
      ${
        this.switchable.length
          ? html`<p class="hint">
              <span class="for-touch">Tap</span><span class="for-mouse">Click</span> a calendar
              event to free up its time.
            </p>`
          : nothing
      }
      <div
        class="calendar ${crowded ? "crowded" : ""} ${taking ? "taking" : ""} ${edit?.overList ? "over" : ""}"
        @contextmenu=${(e: Event) => this.dragging && e.preventDefault()}
      >
        <section class="timeline" aria-label="Evening timeline">
          <h2>Timeline</h2>
          <div class="track-wrap">
            <div class="track" data-testid="timeline" style=${`--hours:${this.duration / hour}`}>
              ${ticks.map(
                (t) =>
                  html`<div
                    class="tick ${t.half ? "half" : ""}"
                    style=${`top:${((t.at - this.start) / this.duration) * 100}%`}
                  >
                    ${t.half || t.unlabeled || (showNow && Math.abs(t.at - now) < NOW_ROOM) ? nothing : html`<span>${clock(t.at)}</span>`}
                  </div>`,
              )}
              ${this.fixedEvents.map((event) => this.fixedTemplate(event, layout))}
              ${this.offEvents.map((event) => this.fixedTemplate(event, layout, false))}
              ${this.blocks.map((block) => this.blockTemplate(block, true, layout))}
              ${
                showNow
                  ? html`<div
                      class="now"
                      role="img"
                      aria-label=${`Current time ${time(now)}`}
                      style=${`--top:${((now - this.start) / this.duration) * 100}%`}
                    >
                      <span class="rule"></span>
                      <span class="chip">${cells(clock(now))}</span>
                    </div>`
                  : nothing
              }
            </div>
          </div>
        </section>
        <section class="unplaced" aria-label="Unplaced blocks">
          <h2>To place</h2>
          ${
            listed.length
              ? listed.map((item) => this.blockTemplate(item.block, false, layout))
              : taking
                ? nothing
                : html`<p class="empty">Everything is placed. Drag a block here to take it off.</p>`
          }
          ${taking ? html`<p class="drop-here">Drop here to take it off</p>` : nothing}
        </section>
        ${taking && crowded ? html`<div class="drop" aria-hidden="true">Drop here to take it off</div>` : nothing}
      </div>
      <p class="instructions">
        Select a block and use arrow keys to move it. Press R to resize, L to set its length, Delete
        to remove, Enter to save, or Escape to cancel.
      </p>
      ${this.ghostTemplate(layout)} ${this.sheetTemplate()}
      <div class="sr-only" aria-live="polite" aria-atomic="true">${this.announcement}</div>`;
  }
}
if (!customElements.get("talon-calendar")) customElements.define("talon-calendar", TalonCalendar);
