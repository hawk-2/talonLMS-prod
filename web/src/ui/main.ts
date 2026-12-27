import { LitElement, html, nothing } from "lit";
import { talonControls, talonTheme } from "../../vendor/alula/talon.ts";
import { styles } from "./styles.ts";
import { screenStyles } from "./views/screens.styles.ts";
import { nightStyles } from "./views/night.styles.ts";
import { tabStyles } from "./views/tabs.styles.ts";
import { flockStyles } from "./views/flock.styles.ts";
import { topicsStyles } from "./views/topics.styles.ts";
import { topicsView } from "./views/topics.ts";
import { workDetailsStyles } from "./views/work-details.styles.ts";
import type { Source } from "../core/records/index.ts";
import { quizOfferView } from "./views/quiz-offer.ts";
import { flockView, otherPlanView, whoseView } from "./views/flock.ts";
import { WrittenReports } from "./written-report.ts";
import { PlanChecks } from "./plan-check.ts";
import { isSavedReason, sampleRater } from "../sample/written.ts";
import type { Claim } from "./device.ts";
import { StudentAccount, type Flock, type OtherPlan } from "./account.ts";
import { dayStyles } from "./views/day.styles.ts";
import { homeworkStyles } from "./views/homework.styles.ts";
import { cardStyles } from "./views/cards.styles.ts";
import { installStyles } from "./views/install.styles.ts";
import { connectStyles } from "./views/connect.styles.ts";
import "./calendar/index.ts";
import { clearGround, keepGround } from "./ground.ts";
import { hawkArrives, type TalonHawk } from "./hawk/hawk.ts";
import { calm, isLook, openLook, saveLook, wide, wideScreen, type Look } from "./hawk/looks.ts";
import { opened, openingDue, playOpening } from "./hawk/opening.ts";
import { leaveSide, type Crossing } from "./scene/crossing.ts";
import { minuteOfDay } from "./scene/backdrop.ts";
import { isDaylight } from "./scene/sky.ts";
import { daylightStyles } from "./views/daylight.styles.ts";
import type { CalendarChange, TalonCalendar, UnplacedBlock } from "./calendar/calendar.ts";
import { openScene, sceneFromLink, type Scene } from "../sample/index.ts";
import { sampleAnnouncements } from "../sample/announcements.ts";
import { sampleEvening } from "../sample/evening.ts";
import { makeReport, type Report } from "../core/report/index.ts";
import {
  httpRater,
  prepareTalon,
  estimateView,
  needsRating,
  readRating,
  recordFinal,
  type Rater,
} from "../core/estimates/index.ts";
import {
  EXTERNAL,
  NO_INSTRUCTIONS,
  announcementSources,
  finishWork,
  importHomework,
  openWork,
  planTonight,
  reopenWork,
  schoolClasses,
  startedAlready,
  tonightOnly,
} from "../core/live/index.ts";
import {
  act,
  confirm,
  createFlightState,
  minutesWorked,
  settle,
  type Action,
  type FlightState,
} from "../core/flight/index.ts";
import { addFiles, filesWaiting, withFiles } from "../core/files/index.ts";
import { AddedFiles, withAdded } from "./added-files.ts";
import {
  answerQuiz,
  dueReviews,
  knownWork,
  makeQuiz,
  needsArticle,
  recordResults,
  reviewFor,
  skipQuiz,
  startQuiz,
  studyTopics,
  wordsShort,
  chooseSource,
  weakTopics,
  reportWrongEverywhere,
  reviewBlock,
} from "../core/learning/index.ts";
import {
  findTestDates,
  fixDate,
  type DateSource,
  type ZonedTestDate,
} from "../core/test-dates/index.ts";
import { askAction, httpAsker, readAsk, type Ask, type AskBlock } from "../core/ask/index.ts";
import {
  emptyState,
  readState,
  type Assignment,
  type AttachedFile,
  type Block,
  type Flight,
  type Question,
  type QuizAttempt,
  type State,
  type Topic,
} from "../core/records/index.ts";
import { SettableClock, realClock } from "../core/clock/index.ts";
import { clock, zone, iso, parts, localInstant, localValue, nextTime } from "./time.ts";
import { title } from "./views/shared.ts";
import { movedText } from "./moved.ts";
import { controlsView } from "./views/controls.ts";
import { fitSchedule } from "./views/schedule.ts";
import { band, bottomNav, cardFor, isNight } from "./views/shell.ts";
import {
  accountOf,
  askDates,
  askArticle,
  askOrStop,
  askQuestions,
  helperStatus,
  keepLiveAi,
  liveAiChosen,
  modelFetch,
  openMode,
  readHomework,
  readPage,
  rememberLinked,
  rememberMode,
  pasteCallback,
  signIn,
  signOut,
  cancelSignIn,
  type AccountId,
  type AccountStatus,
  type HelperStatus,
  type Mode,
} from "./live.ts";
import { FEED_ID } from "../core/calendar-feed/address.ts";
import {
  allBusy,
  isDistance,
  type Calendars,
  type LinkedCalendar,
} from "../core/calendar-feed/links.ts";
import {
  CALENDAR_KEY,
  addCalendar,
  checkLink,
  forgetCalendar,
  keepPlace,
  switchEvent,
  openCalendars,
  refreshCalendar,
  savedCalendars,
} from "./feed.ts";
import { alertsView } from "./views/alerts.ts";
import { canInstall, installNow, onApple, postponeInstall, watchInstall } from "./install.ts";
import { keep, keepChoices, recording, setRecording, type Recording } from "./choices.ts";
import type { Moment } from "../core/choices/index.ts";
import { kindOfAssignment } from "../core/estimates/kinds.ts";
import { alertsFor, endText, startText } from "../core/alerts/index.ts";
import {
  alertsAnswered,
  askToNotify,
  offerAlerts,
  canNotify,
  serverAlerts,
  showNotification,
} from "./notifications.ts";
import { installView } from "./views/install.ts";
import { homeStyles } from "./views/home.styles.ts";
import { homeView } from "./views/home.ts";
import { homeworkView } from "./views/homework.ts";
import { connectView } from "./views/connect.ts";
import { settingsView } from "./views/settings.ts";
import { reportView } from "./views/sections.ts";
import { goalView } from "./views/goal.ts";
import { estimatesView } from "./views/estimate.ts";
import { planningView, problemText } from "./views/planning.ts";
import { flightView } from "./views/flight.ts";
import { HomeworkVisit } from "./homework-visit.ts";
import { extensionView } from "./views/extension.ts";
import { getExtensionView } from "./views/get-extension.ts";
import { askToRecord } from "./views/choices.ts";
import {
  extensionMessage,
  postToExtension,
  visitStatus,
  type ExtensionVisit,
} from "./extension.ts";
import { endView } from "./views/end.ts";
import { quizView } from "./views/quiz.ts";
import { resultsView } from "./views/results.ts";
import { newDay, nextDayView } from "./views/next-day.ts";
import { reviewView } from "./views/review.ts";

export type Screen =
  | "homework"
  | "goal"
  | "estimate"
  | "planning"
  | "flight"
  | "end"
  | "quiz"
  | "results"
  | "next-day"
  | "review";

const LIVE_KEY = "talon-live-ui";
const SAVED_ESTIMATES = "Talon AI didn't answer, so some of these are saved replies.";
/** Reading the property itself throws when a browser blocks storage. */
const storage = (kind: "localStorage" | "sessionStorage" = "localStorage") => {
  try {
    return globalThis[kind];
  } catch {
    return undefined;
  }
};

export class TalonApp extends LitElement {
  static styles = [
    talonTheme,
    talonControls,
    styles,
    screenStyles,
    nightStyles,
    tabStyles,
    flockStyles,
    topicsStyles,
    workDetailsStyles,
    dayStyles,
    homeworkStyles,
    connectStyles,
    installStyles,
    cardStyles,
    homeStyles,
    daylightStyles,
  ];
  static properties = {
    state: { state: true },
    screen: { state: true },
    draft: { state: true },
    unplaced: { state: true },
    runner: { state: true },
    attempt: { state: true },
    dates: { state: true },
    message: { state: true },
    error: { state: true },
    clockText: { state: true },
    reviewQuestion: { state: true },
    notificationAllowed: { state: true },
    offeringAlerts: { state: true },
    quizOpen: { state: true },
    quizProblem: { state: true },
    report: { state: true },
    requestedAction: { state: true },
    helper: { state: true },
    helperChecked: { state: true },
    panel: { state: true },
    linking: { state: true },
    linkingWith: { state: true },
    syncing: { state: true },
    tonight: { state: true },
    busy: { state: true },
    adjusting: { state: true },
    asking: { state: true },
    movedNote: { state: true },
    newClass: { state: true },
    extensionVisit: { state: true },
    extensionUndo: { state: true },
    installing: { state: true },
    extensionLinked: { state: true },
    gettingExtension: { state: true },
    calendars: { state: true },
    readingCalendars: { state: true },
    addingCalendar: { state: true },
    calendarFailures: { state: true },
    calendarError: { state: true },
    calendarKind: { state: true },
    recording: { state: true },
    flock: { state: true },
    flockError: { state: true },
    flockProblem: { state: true },
    look: { state: true },
    unveiling: { state: true },
    otherPlan: { state: true },
    whose: { state: true },
    openedClass: { state: true },
    practice: { state: true },
    readingPage: { state: true },
    liveAi: { state: true },
  };
  readonly account = new StudentAccount(this);
  readonly written = new WrittenReports(this);
  readonly planCheck = new PlanChecks(this);
  readonly addedFiles = new AddedFiles(this);
  /** Null until it has loaded. */
  declare flock: Flock | null;
  /** Why the page couldn't load. */
  declare flockError: string;
  /** Why joining, renaming or hiding didn't work. */
  declare flockProblem: string;
  /** The student's hawk coloring. */
  declare look: Look;
  /** The opening is over the page, so pop-ups wait. */
  declare unveiling: boolean;
  /** Set while the student picks between this device's plan and another's. */
  declare otherPlan: OtherPlan | null;
  declare whose: Claim | null;
  /** The class open in Topics. */
  declare openedClass: string;
  /** Questions being practiced in Topics. `answer` is null until the current one is answered. */
  declare practice: {
    questions: Question[];
    index: number;
    answer: number | null;
    right: number;
  } | null;
  /** Mock data only: Talon AI answers live unless it's turned off. Saved replies stand in for it. */
  declare liveAi: boolean;
  /** The assignment whose page is being read for its details. */
  declare readingPage: string;
  /** The pop-up that shows how to put Talon on the Home Screen. */
  declare installing: "" | "steps" | "menu" | "button";
  /** The extension has said hello in this tab. */
  declare extensionLinked: boolean;
  declare gettingExtension: boolean;
  declare calendars: Calendars;
  /** The keys of the calendars being read again. */
  declare readingCalendars: string[];
  declare addingCalendar: boolean;
  /** Why a linked calendar's last read failed, by its key. */
  declare calendarFailures: Record<string, string>;
  declare calendarError: string;
  /** Whose steps the import shows. */
  declare calendarKind: "iphone" | "google";
  /** Whether the student said yes to the test log. Empty until they're asked. */
  declare recording: Recording;
  declare helper: HelperStatus | null;
  declare helperChecked: boolean;
  /** Shown over the current screen, which is kept as it was. */
  declare panel: "" | "home" | "connect" | "settings" | "topics" | "flock" | "report";
  /** A sign-in or sign-out request is on its way to the helper. */
  declare linking: boolean;
  /** The steps for linking Canvas are open in place of the list of accounts. */
  /** The school service whose own page is open. */
  declare linkingWith: AccountId | "";
  declare syncing: boolean;
  /** Live only: the assignments picked for tonight, in the order they were picked. */
  declare tonight: string[];
  /** What Talon is waiting for, shown in place of the buttons that would start it twice. */
  declare busy: string;
  /** The assignment whose slider is open on the time screen. */
  declare adjusting: string;
  /** A change to the plan has been sent to the model and hasn't come back. */
  declare asking: boolean;
  /** What else moved after a typed change. It goes away by itself or with the next change. */
  declare movedNote: string;
  /** Adding work for a class that isn't in the list yet. */
  declare newClass: boolean;
  /** Homework already ticked or unticked tonight, so Talon doesn't tick it again. */
  decided: string[] = [];
  private rating = new Set<string>();
  /** Homework whose full page was asked for on this visit. */
  private detailed = new Set<string>();
  /** Work the student added a file to since its number was made. */
  private refiled = new Set<string>();
  mode: Mode = "live";
  syncedAt = "";
  /** Set until the linked accounts have been read, so linking and Continue don't both read them. */
  unread = true;
  undated = 0;
  announcements: DateSource[] = [];
  /** Live only: the classes the school listed at the last read. */
  schoolClasses: string[] = [];
  watching?: ReturnType<typeof setTimeout>;
  declare state: State;
  declare screen: Screen;
  declare draft: Flight;
  declare unplaced: UnplacedBlock[];
  declare runner: FlightState | null;
  declare attempt: QuizAttempt | null;
  declare dates: ZonedTestDate[];
  declare message: string;
  declare error: string;
  declare clockText: string;
  declare reviewQuestion: boolean;
  declare notificationAllowed: boolean;
  declare offeringAlerts: boolean;
  /** The quiz pop-up, opened again from the report after a "Not now". */
  declare quizOpen: boolean;
  /** Why the last try at writing a quiz failed. */
  declare quizProblem: string;
  declare report: Report | null;
  declare requestedAction: {
    type: "more" | "go-back" | "break" | "move" | "adjust";
    blockId: string;
  } | null;
  clock: SettableClock;
  timer?: ReturnType<typeof setInterval>;
  quizIndex = 0;
  completedRunner: FlightState | null = null;
  breakAssignments: Record<string, string> = {};
  sceneVersion = 0;
  declare extensionVisit: ExtensionVisit | null;
  declare extensionUndo: {
    runner: FlightState;
    flights: Flight[];
    breakAssignments: Record<string, string>;
  } | null;
  private lastBlock = "";
  readonly homeworkVisit = new HomeworkVisit(this);
  private seenVisits = new Set<string>();
  constructor() {
    super();
    this.helper = null;
    this.helperChecked = false;
    this.syncing = false;
    this.tonight = [];
    this.busy = "";
    this.adjusting = "";
    this.asking = false;
    this.movedNote = "";
    this.newClass = false;
    this.installing = "";
    this.extensionLinked = false;
    this.gettingExtension = false;
    this.calendars = { links: [], removed: [], places: {} };
    this.readingCalendars = [];
    this.addingCalendar = false;
    this.calendarFailures = {};
    this.calendarError = "";
    this.recording = recording();
    this.flock = null;
    this.flockError = "";
    this.flockProblem = "";
    this.otherPlan = null;
    this.whose = null;
    this.openedClass = "";
    this.practice = null;
    this.readingPage = "";
    this.calendarKind = onApple() ? "iphone" : "google";
    this.extensionVisit = null;
    this.extensionUndo = null;
    this.panel = "";
    this.linking = false;
    this.linkingWith = "";
    const { mode, begun } = openMode(location.href, storage(), storage("sessionStorage"));
    this.mode = mode;
    // A scene link always opens on the saved replies.
    this.liveAi = mode === "demo" && !sceneFromLink(location.href) && liveAiChosen();
    this.unveiling = false;
    this.look = openLook(mode === "live");
    const scene = sceneFromLink(location.href) ?? "planning";
    const sample = openScene(scene);
    this.clock = sample.clock;
    this.state = sample.state;
    this.report = null;
    this.requestedAction = null;
    this.unplaced = [];
    this.runner = null;
    this.attempt = null;
    this.dates = [];
    this.message = "";
    this.error = "";
    this.reviewQuestion = false;
    this.notificationAllowed = canNotify();
    this.offeringAlerts = false;
    this.quizProblem = "";
    this.quizOpen = false;
    // Allowed on an earlier visit, so nobody is asked again. This only gets the worker ready.
    if (this.notificationAllowed) void askToNotify();
    this.clockText = localValue(this.clock.now());
    this.draft = this.newFlight();
    this.screen =
      scene === "planning"
        ? "goal"
        : scene === "block-ending"
          ? "flight"
          : scene === "quiz"
            ? "end"
            : "next-day";
    if (scene === "block-ending") this.runner = this.sampleRunner();
    if (scene === "quiz") this.draft = structuredClone(this.state.flights[0]!);
    if (this.live) {
      this.openLive(begun);
      return;
    }
    if (scene === "next-day") void this.loadSampleEvening();
    if (!sceneFromLink(location.href)) {
      void this.leaveMockData();
      try {
        const raw = localStorage.getItem("talon-sample-ui");
        if (raw) {
          const saved = JSON.parse(raw);
          if (
            saved.version === 1 &&
            saved.state &&
            saved.draft &&
            typeof saved.clock === "string"
          ) {
            this.state = readState(saved.state);
            this.screen = saved.screen;
            this.draft = saved.draft;
            this.unplaced = saved.unplaced;
            this.runner = saved.runner;
            this.completedRunner = saved.completedRunner;
            this.breakAssignments = saved.breakAssignments ?? {};
            this.attempt = saved.attempt;
            this.quizIndex = saved.quizIndex;
            this.clock.set(saved.clock);
            this.clockText = localValue(this.clock.now());
            if (this.screen === "next-day") void this.loadReport();
            // Closed while Talon AI was still working some out.
            void this.rateWork();
          }
        }
      } catch {
        this.message = "The saved sample couldn't be opened, so Talon started a fresh one.";
      }
    }
    void this.loadDates();
  }
  get live() {
    return this.mode === "live";
  }
  /** Whether Talon AI is asked, on either set of data. */
  get asksAi(): boolean {
    return this.live ? !!this.helper?.ai : this.liveAi;
  }
  /** Mock data only: swaps the saved replies for live ones, or back. */
  setLiveAi(on: boolean) {
    this.liveAi = on;
    keepLiveAi(on);
    this.message = "";
    // The model service sleeps when nobody's using it, so this wakes it early.
    if (on) void this.planCheck.lookForAi();
    if (this.screen === "goal" || this.screen === "estimate") {
      this.forgetEstimates();
      this.rating.clear();
      void this.rateWork();
    } else if (this.screen === "next-day") void this.loadReport(on);
    this.save();
  }
  /** Clears numbers the student hasn't changed, along with their blocks, so they're worked out again. */
  private forgetEstimates(which = (_reason: string) => true) {
    const { state } = this;
    const again = new Set(
      state.estimates.flatMap(({ assignmentId: id }) => {
        const { talon, finalMinutes } = estimateView(state, id);
        const changed = finalMinutes !== undefined && finalMinutes !== talon?.shownMinutes;
        return !changed && which(talon?.reason ?? "") ? [id] : [];
      }),
    );
    if (!again.size) return;
    const kept = (id?: string) => !id || !again.has(id);
    this.state = { ...state, estimates: state.estimates.filter((e) => kept(e.assignmentId)) };
    this.unplaced = this.unplaced.filter((u) => kept(u.block.assignmentId));
    this.draft = { ...this.draft, blocks: this.draft.blocks.filter((b) => kept(b.assignmentId)) };
  }
  /** The work this plan covers: all of it in the demo, tonight's picks in live mode. */
  get work(): Assignment[] {
    return this.live ? tonightOnly(this.state, this.tonight).assignments : this.state.assignments;
  }
  /** The school's classes, and any the student typed with their own work. */
  get classes(): string[] {
    const own = this.state.assignments
      .filter((a) => a.source !== "school" && a.course !== EXTERNAL)
      .map((a) => a.course);
    return [...new Set([...this.schoolClasses, ...own])];
  }
  get planned() {
    return this.live ? tonightOnly(this.state, this.tonight) : this.state;
  }
  get reviewTopic(): Topic | undefined {
    if (this.live) return weakTopics(this.state.topics, this.state.goal?.courses)[0];
    const { topics } = this.state;
    return (
      topics.find((t) => t.name === "titration") ??
      // A live quiz names its own topics. This one stays put once its review is answered.
      topics.find((t) => t.history.some((h) => !h.correct)) ??
      topics[0]
    );
  }
  get linkedAccounts(): AccountStatus[] {
    return this.helper?.accounts.filter((a) => a.linked) ?? [];
  }
  openLive(begun: boolean) {
    this.clock = new SettableClock(realClock.now(), realClock, 1);
    this.state = emptyState();
    this.runner = null;
    this.draft = this.newFlight();
    this.screen = "homework";
    const saved = this.restoreLive();
    this.calendars = openCalendars(this.state.fixedEvents);
    this.lastMoment = this.moment();
    if (!begun || !saved) this.panel = "connect";
    // Anything the student is in the middle of opens where they left it.
    else if (this.screen === "homework" || (this.screen === "next-day" && newDay(this)))
      this.panel = "home";
    void this.connect();
    void this.loadDates();
  }
  /** False when this browser has no plans yet. */
  restoreLive(): boolean {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(LIVE_KEY);
      if (!raw) return false;
      const saved = JSON.parse(raw);
      if (saved.version !== 1 || !saved.state || !saved.draft) throw new Error("unreadable");
      this.state = readState(saved.state);
      this.screen = saved.screen;
      this.draft = saved.draft;
      this.unplaced = saved.unplaced;
      this.runner = saved.runner;
      this.completedRunner = saved.completedRunner;
      this.breakAssignments = saved.breakAssignments ?? {};
      this.attempt = saved.attempt;
      this.quizIndex = saved.quizIndex;
      this.tonight = saved.tonight ?? [];
      this.decided = saved.decided ?? [];
      this.announcements = saved.announcements ?? [];
      this.schoolClasses = saved.schoolClasses ?? [];
      // Earlier versions asked about classes and times on screens of their own.
      if (this.screen === "goal" || this.screen === "estimate") this.screen = "homework";
      this.state = { ...this.state, topics: studyTopics(this.state) };
      this.syncedAt = saved.syncedAt ?? "";
      this.undated = saved.undated ?? 0;
      if (isLook(saved.look)) {
        this.look = saved.look;
        saveLook(saved.look);
      }
      this.clockText = localValue(this.clock.now());
      if (this.screen === "next-day") void this.loadReport();
      this.dropOldPlan();
      this.pickToday();
    } catch {
      this.message = "Your saved plans couldn't be opened, so Talon started fresh and kept a copy.";
      try {
        if (raw) localStorage.setItem(`${LIVE_KEY}-unreadable`, raw);
      } catch {
        /* The message still says what happened. */
      }
    }
    return true;
  }
  /** A plan that was never confirmed ends with its night. */
  dropOldPlan() {
    if (this.runner || !["homework", "planning"].includes(this.screen)) return;
    if (this.clock.now().getTime() < Date.parse(this.draft.stopTime)) return;
    this.draft = this.newFlight();
    this.unplaced = [];
    this.tonight = [];
    this.decided = [];
    this.screen = "homework";
    this.pickToday();
    this.save();
  }
  /** Settles once it's known whether Talon AI answers. */
  private model: Promise<void> = Promise.resolve();
  async connect() {
    this.model = this.checkHelper();
    await this.model;
    this.helperChecked = true;
    // Talon AI can take seconds to wake. The school buttons and homework don't wait for it.
    if (this.helper?.hosted) this.model = this.checkHelper(true);
    void this.rateWork();
    void this.model.then(() => this.written.start());
    if (this.signingIn) this.watchSignIn();
    if (!this.linkedAccounts.length) {
      void this.account.start();
      return void this.syncCalendars();
    }
    // Linked in another browser or on an earlier day: there's nothing left to ask.
    if (this.panel === "connect" && !this.signingIn) this.panel = "";
    rememberMode("live");
    await this.sync();
  }
  async checkHelper(withAi = false) {
    const next = await helperStatus(withAi);
    if (next) {
      this.helper = next;
      rememberLinked(this.linkedAccounts.length > 0);
    } else if (this.helper) this.helperStopped();
  }
  /** Keeps what was linked, so a helper that's away for a moment doesn't open up mock data. */
  helperStopped() {
    this.error = "Talon's helper stopped. Start it again on this computer.";
    if (this.helper)
      this.helper = {
        ...this.helper,
        accounts: this.helper.accounts.map((a) => ({ ...a, signIn: { state: "idle" as const } })),
      };
  }
  /** Mock data never stays open over a linked school. */
  async leaveMockData() {
    const helper = await helperStatus();
    if (helper?.accounts.some((a) => a.linked)) this.switchTo("live");
  }
  get signingIn() {
    return !!this.helper?.accounts.some((a) => ["waiting", "finishing"].includes(a.signIn.state));
  }
  /** What Settings goes back to. */
  private settingsOver: "" | "home" = "";
  openSettings() {
    this.settingsOver = this.panel === "home" ? "home" : "";
    this.panel = "settings";
    this.flockProblem = "";
    if (this.live) void this.checkHelper().then(() => (this.helperChecked = true));
    scrollTo(0, 0);
  }
  /** `home` is the tab the current screen belongs to, so going there closes whatever covers it. */
  openTab(tab: "home" | "topics" | "flock" | "report", home: boolean) {
    if (home && tab !== "home") {
      if (this.panel) this.closePanel();
    } else {
      this.error = "";
      this.flockProblem = "";
      this.panel = tab;
      this.openedClass = "";
      this.practice = null;
      if (tab === "flock") void this.account.loadFlock();
    }
    scrollTo(0, 0);
  }
  /** Shows a message that needs no answer, then takes it away. */
  flash(text: string) {
    this.message = text;
    setTimeout(() => {
      if (this.message === text) this.message = "";
    }, 5000);
  }
  /** Asks which school service to link, or goes straight to the page for one of them. */
  openConnect(id: AccountId | "" = "") {
    this.panel = "connect";
    this.openLinking(id);
  }
  openLinking(id: AccountId | "") {
    this.error = "";
    this.linkingWith = id;
    scrollTo(0, 0);
  }
  /** The account whose own page is showing. One that's signing in keeps its page until that's over. */
  get linkingStep(): AccountStatus | undefined {
    if (this.panel !== "connect") return undefined;
    const accounts = this.helper?.accounts ?? [];
    return (
      accounts.find((a) => ["waiting", "finishing"].includes(a.signIn.state)) ??
      accounts.find((a) => a.id === this.linkingWith && a.ready && !a.linked)
    );
  }
  closePanel() {
    this.panel = this.panel === "settings" ? this.settingsOver : "";
    this.error = "";
    // Turned mock data off or signed out, then pressed Done: the student's own homework is next.
    if (this.live) rememberMode("live");
    this.save();
    scrollTo(0, 0);
  }
  /** Leaves the linking screen for the student's own homework. */
  enter() {
    this.closePanel();
    if (this.linkedAccounts.length && this.unread) void this.sync();
  }
  /** Opens the other set of data from a clean start. Each keeps its own saved plans. */
  switchTo(mode: Mode | "connect") {
    const kept = rememberMode(mode);
    location.assign(location.pathname + (!kept && mode === "demo" ? "?mode=demo" : ""));
  }
  /** Finishes a sign-in the student did in a tab of their own. */
  async paste(e: SubmitEvent) {
    e.preventDefault();
    const callback = String(new FormData(e.target as HTMLFormElement).get("callback") ?? "").trim();
    await this.change(() => pasteCallback(callback));
  }
  async link(e: SubmitEvent, account: AccountId) {
    e.preventDefault();
    const data = new FormData(e.target as HTMLFormElement);
    const field = (name: string) => String(data.get(name) ?? "").trim();
    const form = {
      username: field("username"),
      manual: e.submitter?.getAttribute("value") === "manual",
      address: field("address"),
      token: field("token"),
    };
    await this.change(() => signIn(account, form));
    if (this.signingIn) this.watchSignIn();
  }
  async cancelLink(account: AccountId) {
    await this.change(() => cancelSignIn(account));
    if (!this.signingIn) clearTimeout(this.watching);
  }
  async unlink(account: AccountId) {
    await this.change(() => signOut(account));
    // A cancelled sign-in has nothing left to wait for, so it doesn't leave this screen.
    if (!this.signingIn) clearTimeout(this.watching);
    if (!this.account.usable) this.account.stop();
    // Signed out everywhere, so the next visit starts at the linking screen.
    if (this.helper && !this.linkedAccounts.length && !this.signingIn) rememberMode("connect");
  }
  async change(request: () => Promise<HelperStatus>) {
    if (this.linking) return;
    this.linking = true;
    this.error = "";
    try {
      this.helper = await request();
      rememberLinked(this.linkedAccounts.length > 0);
    } catch (error) {
      this.error = error instanceof Error ? error.message : "That didn't go through. Try again.";
    } finally {
      this.linking = false;
    }
  }
  watchSignIn() {
    clearTimeout(this.watching);
    // After a reload too, a sign-in that stops goes back to its own page.
    this.linkingWith = this.linkingStep?.id ?? this.linkingWith;
    this.watching = setTimeout(async () => {
      const next = await helperStatus();
      if (!next) return this.helperStopped();
      this.helper = next;
      rememberLinked(this.linkedAccounts.length > 0);
      if (this.signingIn) return this.watchSignIn();
      this.unread = true;
      if (!this.linkedAccounts.length) return;
      // A sign-in that failed says why on this screen, even if another school is linked.
      const failed = next.accounts.some((a) => a.signIn.state === "failed");
      if (this.panel === "connect" && !failed) this.enter();
      else void this.sync();
    }, 1000);
  }
  async sync() {
    if (this.syncing) return;
    void this.syncCalendars();
    this.syncing = true;
    this.unread = false;
    this.error = "";
    try {
      // Another device's plan comes first, so homework is added to the right one.
      const [school] = await Promise.all([
        readHomework(),
        Promise.race([this.account.start(), new Promise((done) => setTimeout(done, 5000))]),
      ]);
      const now = this.clock.now();
      const result = importHomework(this.state, school, now, localInstant);
      this.state = result.state;
      this.undated = result.undated;
      this.announcements = announcementSources(school, now);
      this.syncedAt = now.toISOString();
      this.dropFinished();
      const classes = schoolClasses(school);
      const complete = school.sources.every((s) => s.ok);
      this.pickToday();
      // A read that missed a source can add classes. Only a complete one can take any away.
      this.schoolClasses = complete ? classes : [...new Set([...this.schoolClasses, ...classes])];
      const failed = school.sources.filter((s) => !s.ok);
      if (failed.length) {
        this.unread = true;
        const told = (list: typeof failed) =>
          list.map((s) => s.message ?? `${s.name} couldn't be read. Try Refresh.`).join(" ");
        this.error = told(failed);
        await this.checkHelper();
        // The homework page says so itself, with a button to link again.
        this.error = told(failed.filter((s) => !this.needsLinking(accountOf(s.id)?.id)));
      }
      this.save();
      if (complete) this.account.homeworkRead();
      void this.model.then(() => this.loadDates());
    } catch (error) {
      this.error = error instanceof Error ? error.message : "Your homework didn't load. Try again.";
      this.unread = true;
      await this.checkHelper();
      if (this.account.lapsed) this.error = "";
    } finally {
      this.syncing = false;
    }
  }
  /** An account that was linked and stopped working, which the homework page has a line for. */
  private needsLinking = (id?: AccountId) =>
    id === "blackbaud"
      ? this.account.lapsed
      : !!this.helper?.accounts.some((a) => a.id === id && a.stopped);
  /** Reads again when the student comes back, since they may have marked work done at school. */
  refreshIfOld() {
    if (!this.live || this.runner || this.signingIn || !this.linkedAccounts.length) return;
    if (!["homework", "planning"].includes(this.screen)) return;
    if (this.clock.now().getTime() - Date.parse(this.syncedAt) < 60_000) return;
    void this.sync();
  }
  /** Work marked complete at school leaves a plan that hasn't been confirmed yet. */
  private dropFinished() {
    if (this.runner || !["homework", "planning"].includes(this.screen)) return;
    const gone = this.state.assignments.filter(
      (a) => a.source === "school" && a.schoolStatus !== "open" && this.tonight.includes(a.id),
    );
    if (!gone.length) return;
    const stays = (id?: string) => !gone.some((a) => a.id === id);
    this.tonight = this.tonight.filter(stays);
    this.draft = {
      ...this.draft,
      blocks: this.draft.blocks.filter((b) => stays(b.assignmentId)),
    };
    this.unplaced = this.unplaced.filter((u) => stays(u.block.assignmentId));
    if (!this.tonight.length) this.screen = "homework";
    this.flash(`Marked complete at school: ${gone.map((a) => a.title).join(", ")}.`);
  }
  /** Ticks homework due today. Each is ticked once, so unticking it sticks. */
  pickToday() {
    if (!this.live || this.screen !== "homework") return;
    const now = this.clock.now();
    const day = (d: Date) => localValue(d).slice(0, 10);
    const due = openWork(this.state, now)
      .filter((a) => day(new Date(a.dueAt)) === day(now) && !this.decided.includes(a.id))
      .map((a) => a.id);
    this.tonight = [...new Set([...this.tonight, ...due])];
    this.decided = [...this.decided, ...due];
  }
  choose(id: string, on: boolean) {
    this.tonight = this.tonight.filter((x) => x !== id);
    if (on) this.tonight = [...this.tonight, id];
    this.decided = [...new Set([...this.decided, id])];
    this.save();
  }
  chooseAll(on: boolean) {
    const open = openWork(this.state, this.clock.now()).map((a) => a.id);
    this.tonight = on ? [...new Set([...this.tonight, ...open])] : [];
    this.decided = [...new Set([...this.decided, ...open])];
    this.save();
  }
  addWork(e: SubmitEvent) {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    const field = (name: string) => String(new FormData(form).get(name) ?? "").trim();
    try {
      const dueAt = localInstant(field("due"));
      const course = this.newClass ? field("new-class") : field("course");
      if (!field("title") || !course) throw new RangeError("Enter a title and a class.");
      if (Date.parse(dueAt) <= this.clock.now().getTime())
        throw new RangeError("That due time has passed. Pick a later one.");
      const id = `own-${crypto.randomUUID()}`;
      this.state = {
        ...this.state,
        assignments: [
          ...this.state.assignments,
          {
            id,
            title: field("title"),
            course,
            type: "Homework",
            dueAt,
            instructions: field("instructions") || "No instructions added.",
            schoolStatus: "open",
            source: "own",
          },
        ],
      };
      this.tonight = [...this.tonight, id];
      this.decided = [...this.decided, id];
      this.newClass = false;
      this.error = "";
      form.reset();
      this.save();
    } catch (error) {
      this.error = error instanceof Error ? error.message : "That work wasn't added.";
    }
  }
  addEvent(e: SubmitEvent) {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    const data = new FormData(form);
    try {
      const start = localInstant(String(data.get("start")));
      const minutes = Number(data.get("minutes"));
      const name = String(data.get("title")).trim();
      if (!name || !Number.isInteger(minutes) || minutes < 5 || minutes > 600)
        throw new RangeError("Enter a name and a whole number of minutes from 5 to 600.");
      this.state = {
        ...this.state,
        fixedEvents: [
          ...this.state.fixedEvents,
          {
            id: `busy-${crypto.randomUUID()}`,
            title: name,
            start,
            end: iso(Date.parse(start) + minutes * 60_000),
          },
        ],
      };
      this.error = "";
      form.reset();
      this.save();
    } catch (error) {
      this.error = error instanceof Error ? error.message : "That busy time wasn't added.";
    }
  }
  /** Takes up the calendars as they're saved now. Busy times the student typed stay. */
  private showCalendars() {
    if (!this.live) return;
    this.calendars = savedCalendars();
    this.state = { ...this.state, fixedEvents: allBusy(this.state.fixedEvents, this.calendars) };
    this.save();
  }
  /** Reads every linked calendar at once. One that fails keeps the events it had. */
  async syncCalendars(links: LinkedCalendar[] = savedCalendars().links) {
    const now = this.clock.now();
    await Promise.all(
      links
        .filter((l) => !this.readingCalendars.includes(l.key))
        .map(async (link) => {
          const { [link.key]: _, ...others } = this.calendarFailures;
          this.calendarFailures = others;
          this.readingCalendars = [...this.readingCalendars, link.key];
          try {
            await refreshCalendar(link, now);
            this.showCalendars();
          } catch (error) {
            const reason =
              error instanceof Error ? error.message : "Your calendar didn't load. Try again.";
            this.calendarFailures = { ...this.calendarFailures, [link.key]: reason };
          } finally {
            this.readingCalendars = this.readingCalendars.filter((k) => k !== link.key);
          }
        }),
    );
  }
  /** True once the calendar is linked. */
  async addCalendar(text: string): Promise<boolean> {
    if (this.addingCalendar) return false;
    this.addingCalendar = true;
    this.calendarError = "";
    try {
      const { url, linked } = checkLink(text);
      if (linked) await this.syncCalendars([linked]);
      else {
        await addCalendar(url, this.clock.now());
        this.showCalendars();
      }
      return true;
    } catch (error) {
      this.calendarError =
        error instanceof Error ? error.message : "Your calendar didn't load. Try again.";
      return false;
    } finally {
      this.addingCalendar = false;
    }
  }
  async linkCalendar(e: SubmitEvent) {
    e.preventDefault();
    const form = e.target as HTMLFormElement;
    if (await this.addCalendar(String(new FormData(form).get("link")))) form.reset();
  }
  async pasteCalendar() {
    let link: string;
    try {
      link = await navigator.clipboard.readText();
    } catch {
      this.calendarError = "Talon couldn't paste. Hold the box below and paste your link there.";
      return;
    }
    await this.addCalendar(link);
  }
  unlinkCalendar(key: string) {
    forgetCalendar(key);
    this.calendarError = "";
    this.showCalendars();
  }
  /** Frees a calendar event's time for homework, or keeps it again. */
  switchEvent(id: string, on: boolean) {
    switchEvent(id, on);
    this.showCalendars();
  }
  savePlace(e: SubmitEvent, place: string) {
    e.preventDefault();
    const minutes = Number(new FormData(e.target as HTMLFormElement).get("minutes"));
    if (!isDistance(minutes)) return;
    keepPlace(place, minutes);
    this.showCalendars();
  }
  removeEvent(id: string) {
    this.state = {
      ...this.state,
      fixedEvents: this.state.fixedEvents.filter((x) => x.id !== id),
    };
    this.save();
  }
  finishElsewhere(id: string) {
    this.state = finishWork(this.state, id, this.clock.now());
    this.tonight = this.tonight.filter((x) => x !== id);
    this.save();
  }
  putBack(id: string) {
    this.state = reopenWork(this.state, id);
    this.save();
  }
  startPlanning() {
    const open = new Set(openWork(this.state, this.clock.now()).map((a) => a.id));
    this.tonight = this.tonight.filter((id) => open.has(id));
    if (!this.tonight.length) return;
    this.error = "";
    this.message = "";
    this.preparePlan();
    this.screen = "planning";
    this.save();
    scrollTo(0, 0);
    void this.rateWork();
  }
  /** Back to the homework list for another Flight, once a report has been read. */
  newEvening() {
    this.completedRunner = null;
    this.breakAssignments = {};
    this.attempt = null;
    this.report = null;
    this.tonight = [];
    this.decided = [];
    this.unplaced = [];
    this.draft = this.newFlight();
    this.message = "";
    this.error = "";
    this.screen = "homework";
    this.pickToday();
    this.save();
    if (this.linkedAccounts.length) void this.sync();
  }
  addNotes(e: SubmitEvent, assignmentId: string) {
    e.preventDefault();
    const text = String(new FormData(e.target as HTMLFormElement).get("notes")).trim();
    if (!text) return;
    const id = `notes:${assignmentId}`;
    this.state = {
      ...this.state,
      sources: [
        ...this.state.sources.filter((s) => s.id !== id),
        { id, assignmentId, kind: "pasted", text },
      ],
    };
    const short = wordsShort(text);
    this.flash(short ? `Notes saved. A quiz needs ${short} more words.` : "Notes saved.");
    this.save();
    if (!short) this.quizOpen = true;
  }
  /** Tonight's minutes on one assignment, across every block it had. */
  workedOn(runner: FlightState | null, assignmentId: string): number {
    return (runner?.flight.blocks ?? [])
      .filter((b) => b.assignmentId === assignmentId)
      .reduce((n, b) => n + minutesWorked(runner!, b.id), 0);
  }
  /** Another tab saved newer plans: take them, so the two don't overwrite each other. */
  onStorage = (e: StorageEvent) => {
    if (this.live && e.key === LIVE_KEY && e.newValue) {
      this.extensionUndo = null;
      this.restoreLive();
    }
    if (this.live && (e.key === LIVE_KEY || e.key === CALENDAR_KEY))
      this.calendars = savedCalendars();
    if (this.extensionVisit && e.key === this.visitKey(this.extensionVisit.id) && e.newValue)
      this.extensionVisit = null;
  };
  connectedCallback() {
    super.connectedCallback();
    this.timer = setInterval(() => this.tick(), 1000);
    window.addEventListener("storage", this.onStorage);
    window.addEventListener("pagehide", this.onLeave);
    window.addEventListener("resize", this.fit);
    wideScreen.addEventListener("change", this.onWidth);
    window.addEventListener("message", this.onExtensionMessage);
    this.addEventListener("click", this.keepTap, true);
    if (this.live) this.account.listen();
    if (this.live) this.stopInstall = watchInstall(this.offerInstall);
    this.publishExtensionBlock(true);
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    window.removeEventListener("storage", this.onStorage);
    window.removeEventListener("pagehide", this.onLeave);
    window.removeEventListener("resize", this.fit);
    wideScreen.removeEventListener("change", this.onWidth);
    window.removeEventListener("message", this.onExtensionMessage);
    this.removeEventListener("click", this.keepTap, true);
    this.account.unlisten();
    this.stopInstall?.();
    clearTimeout(this.watching);
    clearTimeout(this.laterEstimates);
    if (this.timer) clearInterval(this.timer);
  }
  private onWidth = () => this.requestUpdate();
  private onLeave = () =>
    keepGround(this.renderRoot.querySelector(".app"), this.renderRoot.querySelector(".band"));
  private stopInstall?: () => void;
  /** Asked before a school is linked: an installed app doesn't share Safari's sign-in. */
  private offerInstall = () => {
    if (this.live && !this.runner && !this.signingIn) this.installing = canInstall();
  };
  openInstall() {
    this.installing = canInstall(true);
  }
  closeInstall() {
    postponeInstall();
    this.installing = "";
  }
  async install() {
    await installNow();
    this.installing = "";
  }
  private hawkWas?: DOMRect;
  /** Set while the hawk is about to fly to the building on the other side. */
  private crossing?: Crossing;
  /** The hawk on this page: under the timer in a Flight, and in the header elsewhere. */
  private hawk() {
    return this.renderRoot.querySelector<TalonHawk>(".hawk-slot talon-hawk, .band talon-hawk");
  }
  protected willUpdate(changed: Map<PropertyKey, unknown>) {
    if (changed.has("screen") || changed.has("panel"))
      this.hawkWas = this.renderRoot?.querySelector?.(".band talon-hawk")?.getBoundingClientRect();
    this.crossing =
      this.unveiling || calm() ? undefined : leaveSide(this.renderRoot, !!this.linkingStep);
    if (this.screen === "flight" && changed.get("screen") !== undefined && !this.unveiling)
      hawkArrives(this.renderRoot.querySelector(".band talon-hawk")?.getBoundingClientRect());
  }
  protected firstUpdated() {
    requestAnimationFrame(() => requestAnimationFrame(clearGround));
    const due = openingDue();
    opened();
    if (!due) return this.hawk()?.flyIn();
    this.unveiling = true;
    const spot = () => this.hawk()?.getBoundingClientRect();
    const card = () =>
      (
        this.renderRoot.querySelector(".home-card") ?? this.renderRoot.querySelector("main")
      )?.getBoundingClientRect();
    void playOpening(
      this.look,
      minuteOfDay(this.clock.now()),
      this.renderRoot.querySelector<HTMLElement>(".app")!,
      spot,
      async () => {
        this.unveiling = false;
        await this.updateComplete;
        this.hawk()?.settle();
      },
      () => !!this.hawk()?.hasAttribute("rests"),
      wide() ? card : undefined,
    ).then((played) => {
      if (!played) this.hawk()?.flyIn();
    });
  }
  /** Colors the hawk here, and in Flock if the student has a name there. */
  async setLook(look: unknown) {
    if (!isLook(look)) return;
    this.look = look;
    saveLook(look);
    if (this.live) this.save();
    const you = this.flock?.you;
    if (you && this.account.usable)
      this.flockProblem = await this.account.setFlock(you.name, you.shown);
  }
  /** On a wide screen the sky stays while the hawk flies to its next spot and the card changes. */
  private turnPage() {
    const hawk = this.renderRoot.querySelector<TalonHawk>(".band talon-hawk");
    if (hawk && this.hawkWas) hawk.glideFrom(this.hawkWas);
    else hawk?.flyIn();
    const main = this.renderRoot.querySelector("main")!;
    main.scrollTop = 0;
    // Opacity alone: a transform would hold the timeline's pop-up inside the card.
    if (!calm())
      main.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, easing: "ease-out" });
  }
  /** The linking page the student last saw. */
  private shownStep?: string;
  private readonly fit = () => fitSchedule(this.renderRoot);
  protected updated(changed: Map<PropertyKey, unknown>) {
    this.fit();
    const turned = changed.get("screen") !== undefined || changed.get("panel") !== undefined;
    const step = this.panel === "connect" ? (this.linkingStep?.id ?? "") : undefined;
    // The button that was pressed is gone, so the keyboard carries on from the new page.
    if (step !== undefined && this.shownStep !== undefined && step !== this.shownStep)
      this.renderRoot.querySelector<HTMLElement>(".connect")?.focus({ preventScroll: true });
    this.shownStep = step;
    if (this.crossing?.arrive()) this.crossing = undefined;
    else if (turned && !this.unveiling && (cardFor(this) || (this.panel === "connect" && wide())))
      this.turnPage();
    // On a phone, coming back to the page with the hawk brings it in from the side.
    else if (turned && !this.unveiling && !this.hawkWas)
      this.renderRoot.querySelector<TalonHawk>(".band talon-hawk")?.flyIn();
    // A problem shows at the top of the page, which may have scrolled away.
    if (changed.has("error") && this.error)
      this.renderRoot.querySelector("main > .warning")?.scrollIntoView({ block: "center" });
    if (this.live && this.recording === "on")
      for (const shown of ["message", "error"] as const)
        if (changed.has(shown) && this[shown])
          keep([{ what: "Saw message", detail: this[shown] }], this.clock.now(), this.logName);
    if (!this.unveiling)
      this.renderRoot.querySelector<HTMLDialogElement>("dialog.install:not([open])")?.showModal();
    this.publishExtensionBlock();
    const visit = this.extensionVisit;
    if (!visit) return;
    const status = visitStatus(visit, this.runner, this.clock.now().getTime());
    if (status === "overlap") this.markVisitSeen(visit.id);
    else if (status === "ignore") this.extensionVisit = null;
  }
  /** The extension works in real time. Mock data has its own clock. */
  private clockOffset() {
    return this.clock.now().getTime() - realClock.now().getTime();
  }
  private publishExtensionBlock(force = false) {
    const now = this.clock.now().getTime();
    const runner = this.screen === "flight" ? this.runner : null;
    const pause = runner?.breaks.some((b) => Date.parse(b.start) <= now && now < Date.parse(b.end));
    const running = !pause
      ? runner?.flight.blocks.find(
          (b) => b.state === "running" && Date.parse(b.start) <= now && now < Date.parse(b.end),
        )
      : undefined;
    const block = running
      ? {
          id: running.id,
          title: title(running, this.state.assignments),
          end: Date.parse(running.end) - this.clockOffset(),
        }
      : null;
    // A paused mock clock drifts from real time, so this repeats once a minute at most.
    const signature = running
      ? `${running.id} ${running.end} ${block?.title} ${Math.round(this.clockOffset() / 60_000)}`
      : "none";
    if (force || signature !== this.lastBlock) {
      this.lastBlock = signature;
      postToExtension({ type: "block", block });
    }
  }
  private visitKey(id: string) {
    return `talon-extension-seen:${id}`;
  }
  private hasSeenVisit(id: string) {
    if (this.seenVisits.has(id)) return true;
    try {
      return storage()?.getItem(this.visitKey(id)) === "1";
    } catch {
      return false;
    }
  }
  private markVisitSeen(id: string) {
    this.seenVisits.add(id);
    try {
      storage()?.setItem(this.visitKey(id), "1");
    } catch {
      // The current tab still remembers the visit.
    }
    if (this.extensionVisit?.id === id) this.extensionVisit = null;
    postToExtension({ type: "visit-seen", id });
  }
  private onExtensionMessage = (event: MessageEvent<unknown>) => {
    const message = extensionMessage(event, window, location.origin);
    if (!message) return;
    if (message.type === "hello") {
      this.extensionLinked = true;
      return this.publishExtensionBlock(true);
    }
    if (message.type === "titles") return this.homeworkVisit.received(message.id, message.titles);
    const visit = { ...message.visit, start: message.visit.start + this.clockOffset() };
    if (this.hasSeenVisit(visit.id)) return this.markVisitSeen(visit.id);
    if (this.screen !== "flight") return;
    const status = visitStatus(visit, this.runner, this.clock.now().getTime());
    if (status === "overlap") this.markVisitSeen(visit.id);
    if (status === "offer" && !this.extensionVisit) this.extensionVisit = visit;
  };
  dismissExtensionVisit() {
    if (this.extensionVisit) this.markVisitSeen(this.extensionVisit.id);
  }
  readjustExtensionVisit() {
    const visit = this.extensionVisit;
    const runner = this.runner;
    if (!visit || !runner || this.screen !== "flight") return;
    if (this.hasSeenVisit(visit.id)) return this.dismissExtensionVisit();
    const status = visitStatus(visit, runner, this.clock.now().getTime());
    if (status === "overlap") return this.dismissExtensionVisit();
    if (status !== "offer") return;
    const assignment = runner.flight.blocks.find((b) => b.id === visit.blockId)?.assignmentId;
    const readjusted = this.readjust(
      {
        type: "break",
        id: `extension-${visit.id}`,
        start: iso(visit.start),
        minutes: visit.minutes,
        kind: "unplanned",
      },
      assignment,
    );
    if (readjusted) this.markVisitSeen(visit.id);
  }
  /** Changes the plan and offers Undo. False if the plan couldn't change. */
  readjust(action: Action, breakAssignment?: string): boolean {
    const { runner, breakAssignments } = this;
    if (!runner) return false;
    const previous = { runner, flights: this.state.flights, breakAssignments };
    this.doAction(action, breakAssignment);
    if (this.runner === runner) return false;
    this.extensionUndo = previous;
    if (this.message === "Plan updated.") this.message = "";
    return true;
  }
  undoExtensionVisit() {
    const previous = this.extensionUndo;
    if (!previous) return;
    this.runner = previous.runner;
    this.state = { ...this.state, flights: previous.flights };
    this.breakAssignments = previous.breakAssignments;
    this.message = "";
    this.save();
  }
  newFlight(): Flight {
    const p = parts(this.clock.now());
    const offset = Number(p.hour) < 8 ? -1 : 0;
    const day = new Date(Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day) + offset))
      .toISOString()
      .slice(0, 10);
    const next = new Date(
      Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day) + offset + 1),
    );
    const nextDay = next.toISOString().slice(0, 10);
    const end = localInstant(`${nextDay}T08:00`);
    const nights = this.state.flights.filter((f) => f.roundId.startsWith(`night-${day}`)).length;
    const roundId = this.live ? `night-${day}${nights ? `-${nights + 1}` : ""}` : `sample-${day}`;
    return { roundId, stopTime: end, blocks: [], breaks: [] };
  }
  opening(): string {
    const end = Date.parse(this.draft.stopTime);
    const p = parts(new Date(end - 12 * 60 * 60_000));
    const opens = localInstant(`${p.year}-${p.month}-${p.day}T14:00`);
    if (!this.live) return opens;
    // Hours that have passed can't be planned. Blocks already placed keep their place in view.
    const hour = 60 * 60_000;
    const current = Math.floor(this.clock.now().getTime() / hour) * hour;
    const from = Math.min(
      current,
      ...this.draft.blocks.map((b) => Date.parse(b.start)),
      end - hour,
    );
    return iso(Math.max(Date.parse(opens), Math.floor(from / hour) * hour));
  }
  async loadDates() {
    const existing = this.state.testDates.filter(
      (date): date is ZonedTestDate => typeof date.timeZone === "string",
    );
    if (!this.live) {
      this.dates = await findTestDates(sampleAnnouncements, this.clock, zone, undefined, existing);
      return;
    }
    this.dates = await findTestDates(
      this.announcements,
      this.clock,
      zone,
      this.helper?.ai ? askDates : undefined,
      existing,
    );
  }
  setRecording(on: boolean) {
    setRecording(on);
    this.recording = recording();
    this.lastMoment = this.moment();
  }
  private lastMoment?: Moment;
  /** What the choice log compares from one save to the next. */
  private moment(): Moment {
    const flight = this.runner?.flight ?? this.draft;
    const { state } = this;
    return {
      screen: this.screen,
      roundId: flight.roundId,
      tonight: [...this.tonight],
      times: Object.fromEntries(
        state.estimates.map((e) => {
          const view = estimateView(state, e.assignmentId);
          return [e.assignmentId, { talon: view.talon?.shownMinutes, student: view.finalMinutes }];
        }),
      ),
      blocks: flight.blocks.map((b) => ({
        id: b.id,
        work: b.assignmentId,
        kind: b.kind,
        start: b.start,
        end: b.end,
        state: b.state,
      })),
      finished: state.finishedWork.map((w) => w.assignmentId),
      difficultClasses: state.goal?.courses.length ?? 0,
      calendars: this.calendars.links.length,
      busyTimes: state.fixedEvents.filter((e) => !e.id.startsWith(FEED_ID)).length,
      quizzes: state.quizAttempts.map((q) => ({
        score: q.questions.filter((x, i) => q.answers[i] === x.rightChoice).length,
        total: q.questions.length,
        skipped: q.skipped,
        answers: q.questions
          .map((x, i) => `${x.question} Answered: ${x.choices[q.answers[i] ?? -1] ?? "nothing"}`)
          .join(" | "),
      })),
    };
  }
  private keepChoices() {
    if (!this.live || this.recording !== "on") return;
    const now = this.moment();
    if (this.lastMoment) keepChoices(this.lastMoment, now, this.clock.now(), this.logName);
    this.lastMoment = now;
  }
  private logName = (id: string) => {
    const a = this.state.assignments.find((x) => x.id === id);
    return a ? `${a.course}: ${a.title} (${kindOfAssignment(a)})` : "Removed work";
  };
  private keepTap = (e: Event) => {
    if (!this.live || this.recording !== "on") return;
    const button = e
      .composedPath()
      .find((x): x is HTMLElement => x instanceof Element && x.matches("button, a, summary"));
    if (!button) return;
    const name = button.getAttribute("aria-label") ?? button.textContent ?? "";
    const detail = name.replace(/\s+/g, " ").trim().slice(0, 120);
    keep([{ what: "Tapped", detail }], this.clock.now(), this.logName);
  };
  /** Everything needed to open this plan again, here or on another device. */
  planData() {
    return {
      version: 1,
      ...(this.live
        ? {
            tonight: this.tonight,
            decided: this.decided,
            announcements: this.announcements,
            schoolClasses: this.schoolClasses,
            syncedAt: this.syncedAt,
            undated: this.undated,
            look: this.look,
            alerts: alertsFor(this.runner, this.state.assignments, this.clock.now()),
          }
        : {}),
      state: this.state,
      screen: this.screen,
      draft: this.draft,
      unplaced: this.unplaced,
      runner: this.runner,
      completedRunner: this.completedRunner,
      breakAssignments: this.breakAssignments,
      attempt: this.attempt,
      quizIndex: this.quizIndex,
      clock: this.clock.now().toISOString(),
    };
  }
  /** The parts of a plan a student makes. School homework and the open page don't count as changes. */
  get planPrint(): string {
    const { state } = this;
    return JSON.stringify([
      state.goal,
      state.estimates,
      state.flights,
      state.finishedWork,
      state.topics,
      state.quizAttempts,
      state.fixedEvents.filter((e) => !e.id.startsWith(FEED_ID)),
      state.assignments.filter((a) => a.source === "own"),
      this.draft.blocks,
      this.draft.stopTime,
      this.runner?.flight,
      this.completedRunner?.flight.roundId,
      this.tonight,
      this.attempt,
      this.live && this.look,
    ]);
  }
  get workPrint(): string {
    return JSON.stringify(this.state.assignments);
  }
  /** Picks worth keeping that aren't worth asking about when two devices differ. */
  get hasSettings(): boolean {
    return !!this.state.goal?.courses.length;
  }
  /** True once there's something here a student would miss. */
  get hasWork(): boolean {
    const { state } = this;
    return !!(
      this.runner ||
      this.completedRunner ||
      this.draft.blocks.length ||
      state.flights.length ||
      state.quizAttempts.length ||
      state.finishedWork.length ||
      state.assignments.some((a) => a.source === "own")
    );
  }
  /** A form is open, so a plan from another device waits. */
  get midEdit(): boolean {
    return !!(
      this.requestedAction ||
      this.adjusting ||
      this.renderRoot.querySelector("input:focus, textarea:focus, dialog[open]:not(.quiz-offer)")
    );
  }
  /** Opens another device's plan here. False when it can't be read. */
  takePlan(data: unknown): boolean {
    const plan = data as { version?: unknown; state?: unknown; draft?: unknown } | null;
    try {
      if (plan?.version !== 1 || !plan.state || !plan.draft) return false;
      readState(plan.state);
      localStorage.setItem(LIVE_KEY, JSON.stringify(plan));
    } catch {
      return false;
    }
    this.extensionUndo = null;
    this.requestedAction = null;
    this.restoreLive();
    this.lastMoment = this.moment();
    return true;
  }
  /** Keeps one student's plan under their own key and opens the next student's, or an empty one. */
  setPlanAside(last: string, next: string) {
    try {
      const plan = localStorage.getItem(LIVE_KEY);
      if (plan) localStorage.setItem(`${LIVE_KEY}-${last}`, plan);
      localStorage.removeItem(LIVE_KEY);
      const theirs = localStorage.getItem(`${LIVE_KEY}-${next}`);
      if (theirs) localStorage.setItem(LIVE_KEY, theirs);
    } catch {
      /* A full browser: the new student still starts empty. */
    }
    this.state = emptyState();
    this.runner = null;
    this.completedRunner = null;
    this.breakAssignments = {};
    this.attempt = null;
    this.report = null;
    this.unplaced = [];
    this.tonight = [];
    this.decided = [];
    this.announcements = [];
    this.schoolClasses = [];
    this.draft = this.newFlight();
    this.screen = "homework";
    this.restoreLive();
    this.lastMoment = this.moment();
  }
  save() {
    this.keepChoices();
    this.extensionUndo = null;
    try {
      localStorage.setItem(
        this.live ? LIVE_KEY : "talon-sample-ui",
        JSON.stringify(this.planData()),
      );
    } catch {
      this.message = "Your changes couldn't be saved. They last until you close this tab.";
    }
    this.account.saved();
  }
  setScene(scene: Scene) {
    this.sceneVersion++;
    const s = openScene(scene);
    this.clock = s.clock;
    this.state = s.state;
    this.completedRunner = null;
    this.breakAssignments = {};
    this.report = null;
    this.requestedAction = null;
    this.unplaced = [];
    this.runner = null;
    this.attempt = null;
    this.error = "";
    this.message = "";
    this.clockText = localValue(this.clock.now());
    this.draft = this.newFlight();
    this.screen =
      scene === "planning"
        ? "goal"
        : scene === "block-ending"
          ? "flight"
          : scene === "quiz"
            ? "end"
            : "next-day";
    this.reviewQuestion = false;
    if (scene === "block-ending") this.runner = this.sampleRunner();
    if (scene === "quiz") this.draft = structuredClone(this.state.flights[0]!);
    if (scene === "next-day") void this.loadSampleEvening();
    void this.loadDates();
    this.save();
  }
  /** The sample evening partway through, with the minutes worked so far counted. */
  private sampleRunner(): FlightState {
    const flight = this.state.flights[0]!;
    const runner = createFlightState(
      flight,
      this.state.fixedEvents,
      this.state.assignments,
      this.state.estimates,
      this.clock,
    );
    runner.accountedAt = flight.confirmedAt ?? runner.accountedAt;
    return act(runner, { type: "tick" }, this.clock).state;
  }
  tick() {
    this.clockText = localValue(this.clock.now());
    if (this.live) this.dropOldPlan();
    if (!this.runner) return;
    try {
      const r = act(this.runner, { type: "tick" }, this.clock);
      this.runner = r.state;
      this.state = {
        ...this.state,
        flights: this.state.flights.map((f) =>
          f.roundId === r.state.flight.roundId ? r.state.flight : f,
        ),
      };
      for (const c of r.changes)
        if (c.kind === "started" || c.kind === "unconfirmed") {
          const b = r.state.flight.blocks.find((x) => x.id === c.blockId);
          if (b)
            this.notify((c.kind === "started" ? startText : endText)(b, this.state.assignments));
          // A block that just ended can't take a break, and one that just began can't be moved.
          const stale = c.kind === "started" ? "adjust" : "break";
          const asked = this.requestedAction;
          if (asked && asked.blockId === c.blockId && asked.type === stale)
            this.requestedAction = null;
        }
      if (r.changes.length) this.save();
    } catch {
      /* A manually reset clock needs a fresh scene. */
    }
  }
  notify(text: string) {
    this.flash(text);
    // Otherwise the server sends this one, so it isn't shown twice.
    if (!serverAlerts() || !this.live) void showNotification(text);
  }
  async allowNotifications() {
    // An iPhone only allows notifications in the installed app.
    if (typeof Notification === "undefined" && canInstall(true)) return this.openInstall();
    this.notificationAllowed = await askToNotify();
    if (this.notificationAllowed) void this.account.connectAlerts();
    this.flash(
      this.notificationAllowed
        ? "Notifications are on."
        : "Notifications will appear on this page.",
    );
  }
  goal(e: SubmitEvent) {
    e.preventDefault();
    const f = new FormData(e.target as HTMLFormElement);
    this.state = {
      ...this.state,
      goal: {
        courses: f.getAll("courses").map(String),
        difficulty: String(f.get("difficulty") ?? "").trim(),
      },
    };
    this.screen = "estimate";
    this.save();
    scrollTo(0, 0);
    if (this.liveAi) this.forgetEstimates((reason) => isSavedReason(reason));
    void this.rateWork();
  }
  /** Live only, from Settings: a class the student finds difficult. */
  setHard(course: string, on: boolean) {
    const { courses = [], difficulty = "" } = this.state.goal ?? {};
    const rest = courses.filter((c) => c !== course);
    this.state = {
      ...this.state,
      goal: { courses: on ? [...rest, course] : rest, difficulty },
    };
    this.save();
  }
  /** The homework list leaves out what the teacher wrote and attached, so it's read for tonight's work only. */
  private async withPage(a: Assignment): Promise<Assignment> {
    if (!this.lacksPage(a)) return a;
    this.detailed.add(a.id);
    const page = await readPage(a.id);
    if (!page) {
      this.detailed.delete(a.id);
      return a;
    }
    const { files } = this.state.assignments.find((x) => x.id === a.id) ?? a;
    const read = {
      ...a,
      instructions: page.instructions || NO_INSTRUCTIONS,
      files: withAdded(page.files, files),
    };
    this.state = {
      ...this.state,
      assignments: this.state.assignments.map((x) =>
        x.id === a.id ? { ...x, instructions: read.instructions, files: read.files } : x,
      ),
    };
    return read;
  }
  /** Reads an assignment's page when its details are opened before Talon got to it. */
  async readDetails(id: string) {
    const a = this.state.assignments.find((x) => x.id === id);
    if (!a || !this.lacksPage(a)) return;
    this.readingPage = id;
    await this.withPage(a);
    if (this.readingPage === id) this.readingPage = "";
    this.save();
  }
  /** Puts files the student added with the teacher's, and works out the time again. */
  keepFiles(id: string, added: AttachedFile[]) {
    this.state = {
      ...this.state,
      assignments: this.state.assignments.map((a) =>
        a.id === id ? { ...a, files: addFiles(a.files ?? [], added) } : a,
      ),
    };
    this.refiled.add(id);
    this.save();
    void this.rateWork();
  }
  /** Whether an assignment's page is on its way, or couldn't be read. */
  pageState(a: Assignment): "" | "reading" | "missing" {
    if (this.readingPage === a.id || (this.detailed.has(a.id) && !a.files)) return "reading";
    return this.lacksPage(a) ? "missing" : "";
  }
  openClass(name: string) {
    this.openedClass = name;
    this.practice = null;
    if (!wide()) scrollTo(0, 0);
  }
  startPractice(course: string, questions: Question[]) {
    this.openedClass = course;
    this.practice = { questions, index: 0, answer: null, right: 0 };
  }
  answerPractice(choice: number) {
    const { practice } = this;
    const q = practice?.questions[practice.index];
    if (!practice || !q || practice.answer !== null) return;
    const attempt = answerQuiz(
      startQuiz(`practice-${this.clock.now().getTime()}`, [q]),
      0,
      choice,
      this.clock,
    );
    const { state } = this;
    this.state = {
      ...state,
      topics: recordResults(state.topics, attempt, state.sources, knownWork(state)),
    };
    const right = practice.right + Number(choice === q.rightChoice);
    this.practice = { ...practice, answer: choice, right };
    this.save();
  }
  nextPractice() {
    if (this.practice)
      this.practice = { ...this.practice, index: this.practice.index + 1, answer: null };
  }
  private lacksPage = (a: Assignment) =>
    this.live && filesWaiting(a) && this.hasPages(accountOf(a.id)?.id) && !this.detailed.has(a.id);
  /** The helper on this computer only reads pages from Blackbaud. */
  private hasPages = (id?: AccountId) =>
    (id === "blackbaud" || !!this.helper?.hosted) && this.linkedAccounts.some((x) => x.id === id);
  /** Works out Talon's number for any of tonight's work that doesn't have one, a few at a time. */
  async rateWork() {
    if (this.live) await this.model;
    if (this.screen !== (this.live ? "planning" : "estimate")) return;
    const liveAi = this.liveAi;
    const ask = this.asksAi ? httpRater(modelFetch(!this.live), "/estimate") : undefined;
    const rater = this.live ? ask : ask ? this.ratedOrSaved(ask) : sampleRater;
    const waiting = this.work.filter(
      (a) =>
        (needsRating(this.state, a.id, Boolean(rater)) ||
          this.lacksPage(a) ||
          this.refiled.has(a.id)) &&
        !this.rating.has(a.id),
    );
    for (const a of waiting) this.rating.add(a.id);
    const rateNext = async () => {
      for (let a = waiting.shift(); a; a = waiting.shift()) {
        const { id } = a;
        const page = await this.withPage(this.state.assignments.find((x) => x.id === id) ?? a);
        const added = this.refiled.delete(id);
        const work = withFiles(page, NO_INSTRUCTIONS);
        const before = withFiles(a, NO_INSTRUCTIONS).instructions;
        // The page says more than it did when Talon made its number, so that number is made again.
        const again =
          rater &&
          (added || work.instructions !== before) &&
          estimateView(this.state, id).finalMinutes === undefined;
        const state = again
          ? { ...this.state, estimates: this.state.estimates.filter((x) => x.assignmentId !== id) }
          : this.state;
        const rated = await prepareTalon(state, work, rater, () => this.clock.now());
        // Turned on or off in the meantime, so this work was handed to another round.
        if (this.liveAi !== liveAi) return;
        this.rating.delete(id);
        const made = rated.estimates.find((x) => x.assignmentId === id);
        const old = this.state.estimates.find((x) => x.assignmentId === id);
        // A rough number never replaces a worked-out one.
        const estimate = old && !old.rough && made?.rough ? old : made;
        // Only this estimate: the rest may have changed in the meantime.
        if (estimate)
          this.state = {
            ...this.state,
            estimates: [...this.state.estimates.filter((x) => x.assignmentId !== id), estimate],
          };
        if (this.live) this.showEstimates();
        // Another file came while the model was still thinking.
        if (this.refiled.has(id)) {
          this.rating.add(id);
          waiting.push(a);
        }
      }
    };
    await Promise.all([rateNext(), rateNext(), rateNext(), rateNext()]);
    this.save();
  }
  /** Asks the model. A reply that can't be used gets the saved rating, and no reply ends the asking. */
  private ratedOrSaved(ask: Rater): Rater {
    let down = false;
    return async (work) => {
      const rating = down ? null : await ask(work);
      if (rating && readRating(rating, work)) return rating;
      down ||= !rating;
      if (this.liveAi && this.screen === "estimate") this.message = SAVED_ESTIMATES;
      return sampleRater(work);
    };
  }
  private laterEstimates?: ReturnType<typeof setTimeout>;
  /** Gives waiting blocks Talon's number, but never while the student is moving one. */
  private showEstimates() {
    clearTimeout(this.laterEstimates);
    if (this.renderRoot.querySelector<TalonCalendar>("talon-calendar")?.editing) {
      this.laterEstimates = setTimeout(() => this.showEstimates(), 300);
      return;
    }
    this.unplaced = this.unplaced.map((u) => {
      const id = u.block.assignmentId;
      const view = id ? estimateView(this.state, id) : {};
      if (!view.talon || (view.finalMinutes !== undefined && !u.pending)) return u;
      const minutes = view.finalMinutes ?? view.talon.shownMinutes;
      return { block: u.block, minutes };
    });
    this.save();
  }
  /** Tonight's minutes for one assignment: the student's number, or Talon's until they change it. */
  minutesFor(id: string): number | undefined {
    const view = estimateView(this.state, id);
    return view.finalMinutes ?? view.talon?.shownMinutes;
  }
  /** Changes the time, along with any block already made for it. The caller saves. */
  setMinutes(id: string, minutes: number) {
    this.state = recordFinal(this.state, id, minutes, this.clock.now());
    this.unplaced = this.unplaced.map((u) => (u.block.assignmentId === id ? { ...u, minutes } : u));
    const stop = Date.parse(this.draft.stopTime);
    this.draft = {
      ...this.draft,
      blocks: this.draft.blocks
        .map((b) =>
          b.assignmentId === id ? { ...b, end: iso(Date.parse(b.start) + minutes * 60_000) } : b,
        )
        // A block that no longer fits before the stop time goes back to the list.
        .filter((b) => b.assignmentId !== id || Date.parse(b.end) <= stop),
    };
  }
  finishEstimates() {
    for (const a of this.work) {
      const view = estimateView(this.state, a.id);
      if (!view.talon) return;
      if (view.finalMinutes === undefined)
        this.state = recordFinal(this.state, a.id, view.talon.shownMinutes, this.clock.now());
    }
    this.preparePlan();
    if (this.message === SAVED_ESTIMATES) this.message = "";
    this.adjusting = "";
    this.error = "";
    this.screen = "planning";
    this.save();
    scrollTo(0, 0);
  }
  /** One step back while planning. Everything entered so far stays. */
  back() {
    if (this.screen === "planning") this.screen = this.live ? "homework" : "estimate";
    else if (this.screen === "estimate") this.screen = "goal";
    this.adjusting = "";
    this.error = "";
    this.message = "";
    this.save();
    scrollTo(0, 0);
  }
  preparePlan() {
    if (!this.live) void this.planCheck.lookForAi();
    const { kept, missing } = planTonight(
      this.draft.blocks,
      this.work.map((a) => a.id),
    );
    this.draft = { ...this.draft, blocks: kept };
    const start = this.opening();
    const waiting = new Map(
      this.unplaced.filter((u) => !u.pending).map((u) => [u.block.assignmentId, u.minutes]),
    );
    const reviews = this.live
      ? dueReviews(this.state.topics, this.clock, this.state.goal?.courses)
          .filter((r) => !kept.some((b) => b.topic === r.topic.name))
          .map((r, i) => ({
            block: reviewBlock(r, `review-${this.draft.roundId}-${i + 1}`, start),
            minutes: r.minutes,
          }))
      : [];
    this.unplaced = [
      ...missing.map((id) => ({
        block: {
          id: `block-${id}`,
          kind: "homework" as const,
          assignmentId: id,
          start,
          end: iso(Date.parse(start) + 5 * 60000),
          locked: false,
          state: "planned" as const,
        },
        minutes: waiting.get(id) ?? this.minutesFor(id) ?? 40,
        ...(this.minutesFor(id) === undefined ? { pending: true } : {}),
      })),
      ...reviews,
    ];
  }
  calendarChange(e: CustomEvent<CalendarChange>) {
    this.draft = { ...this.draft, blocks: e.detail.blocks };
    this.unplaced = e.detail.unplaced;
    if (this.live) this.keepLengths();
    this.save();
  }
  /** In live mode a block's length is the time the student gives that work. */
  private keepLengths(confirming = false) {
    const total = new Map<string, number>();
    const add = (id: string | undefined, minutes: number) =>
      id && total.set(id, (total.get(id) ?? 0) + minutes);
    for (const b of this.draft.blocks)
      add(b.assignmentId, (Date.parse(b.end) - Date.parse(b.start)) / 60_000);
    for (const u of this.unplaced) if (!u.pending) add(u.block.assignmentId, u.minutes);
    for (const [id, minutes] of total)
      if (confirming || minutes !== this.minutesFor(id))
        this.state = recordFinal(this.state, id, minutes, this.clock.now());
  }
  /** Asks Talon AI about the plan, then brings what it said into view. */
  async checkPlan() {
    if (await this.planCheck.ask())
      this.renderRoot
        .querySelector(".plan-check")
        ?.scrollIntoView({ block: "center", behavior: calm() ? "auto" : "smooth" });
  }
  confirmFlight() {
    if (
      this.clock.now().getTime() < Date.parse(this.opening()) ||
      this.clock.now().getTime() >= Date.parse(this.draft.stopTime)
    ) {
      this.error = "A Flight can be confirmed from 2 pm to 8 am in the student's time zone.";
      return;
    }
    if (this.unplaced.length) {
      this.error = "Place every block before confirming.";
      return;
    }
    const past = this.live ? startedAlready(this.draft.blocks, this.clock.now()) : undefined;
    if (past) {
      this.error = `${title(past, this.state.assignments)} starts at a time that has passed. Move it later.`;
      return;
    }
    if (this.live) this.keepLengths(true);
    const initial = createFlightState(
      this.draft,
      this.state.fixedEvents,
      this.planned.assignments,
      this.planned.estimates,
      this.clock,
    );
    const result = confirm(initial, this.clock);
    const blocking = result.problems.find(
      (p) =>
        p.kind === "overlap" ||
        p.kind === "fixed-event" ||
        (p.kind === "deadline" && !this.lateAlready(p.assignmentId)) ||
        p.kind === "stop-time" ||
        p.kind === "underplanned",
    );
    if (blocking || !result.confirmed) {
      this.error = blocking ? problemText(this, blocking) : "This plan can't be confirmed yet.";
      return;
    }
    this.error = "";
    this.runner = result.state;
    this.state = { ...this.state, flights: [...this.state.flights, result.state.flight] };
    this.screen = "flight";
    this.offeringAlerts = this.live && offerAlerts();
    this.tick();
    this.save();
  }
  answerAlerts(yes: boolean) {
    alertsAnswered();
    this.offeringAlerts = false;
    if (yes) void this.allowNotifications();
  }
  /** Late work can still be planned: no time tonight would meet its due time. */
  lateAlready(assignmentId: string) {
    const due = this.state.assignments.find((a) => a.id === assignmentId)?.dueAt;
    return this.live && Date.parse(due ?? "") <= this.clock.now().getTime();
  }
  /** `arranged` fits the rest of the evening around the change, instead of only making room. */
  doAction(action: Action, breakAssignment?: string, arranged = false) {
    if (!this.runner) return;
    this.account.acted();
    try {
      const interrupted =
        action.type === "break"
          ? (breakAssignment ??
            this.runner.flight.blocks.find((b) => b.state === "running")?.assignmentId)
          : undefined;
      const r = act(this.runner, action, this.clock, arranged);
      if (action.type === "break" && interrupted)
        this.breakAssignments = { ...this.breakAssignments, [action.id]: interrupted };
      this.runner = r.state;
      this.movedNote = "";
      this.state = {
        ...this.state,
        flights: this.state.flights.map((f) =>
          f.roundId === r.state.flight.roundId ? r.state.flight : f,
        ),
      };
      if (action.type === "done") {
        const b = r.state.flight.blocks.find((x) => x.id === action.blockId);
        if (this.live && b?.assignmentId)
          this.state = finishWork(
            this.state,
            b.assignmentId,
            this.clock.now(),
            this.workedOn(r.state, b.assignmentId),
          );
        else if (
          b?.assignmentId &&
          !this.state.finishedWork.some((w) => w.assignmentId === b.assignmentId)
        )
          this.state = {
            ...this.state,
            finishedWork: [
              ...this.state.finishedWork,
              { assignmentId: b.assignmentId, doneAt: this.clock.now().toISOString() },
            ],
          };
      }
      if (action.type === "done") this.findArticles();
      if (r.state.deferred.length) this.message = "Some work no longer fits. Choose what to defer.";
      // A finished block gets its check mark, and the next page's title would sit under the note.
      else if (action.type !== "done") this.flash("Plan updated.");
      this.error = "";
      this.save();
    } catch (e) {
      this.error = e instanceof Error ? e.message : "Could not update the plan.";
    }
  }
  get canAsk(): boolean {
    return this.asksAi;
  }
  /** What's still ahead tonight, as the model sees it. */
  private get askBlocks(): AskBlock[] {
    return (this.runner?.flight.blocks ?? []).flatMap((b) => {
      if ((b.state !== "planned" && b.state !== "running" && b.state !== "unconfirmed") || b.locked)
        return [];
      const work = this.state.assignments.find((a) => a.id === b.assignmentId);
      return {
        id: b.id,
        title: title(b, this.state.assignments).slice(0, 300),
        course: (work?.course ?? "").slice(0, 100),
        state: b.state,
        start: localValue(new Date(b.start)).slice(11),
        minutes: Math.max(1, Math.round((Date.parse(b.end) - Date.parse(b.start)) / 60_000)),
      };
    });
  }
  async askTalon(form: HTMLFormElement) {
    const input = form.elements.namedItem("ask") as HTMLInputElement;
    const text = input.value.trim();
    if (!text || this.asking || !this.runner) return;
    this.asking = true;
    this.error = "";
    const flight = this.runner.flight.roundId;
    const now = localValue(this.clock.now()).slice(11);
    const ask = await httpAsker(
      modelFetch(!this.live),
      "/ask",
    )({
      text,
      now,
      blocks: this.askBlocks,
    });
    this.asking = false;
    // The Flight may have ended or moved on while the model was thinking.
    if (this.runner?.flight.roundId !== flight) return;
    const blocks = this.askBlocks;
    const checked = readAsk(ask, blocks);
    if (!checked) {
      this.error =
        ask === undefined
          ? "Talon AI didn't answer. Try again, or use the buttons below."
          : "Talon AI couldn't make that change. Ask for more time, a break or a new start time.";
      return;
    }
    const at = this.clock.now();
    const before = this.runner.flight.blocks;
    const action = askAction(checked, blocks, at, (time) => nextTime(time, at));
    this.doAction(action, undefined, true);
    if (this.error) return;
    input.value = "";
    input.blur();
    if (this.runner?.deferred.length) return;
    const asked = "blockId" in checked ? checked.blockId : undefined;
    this.flash(this.changed(checked));
    const moved = movedText(before, this.runner!, asked, this.state.assignments);
    this.movedNote = moved;
    setTimeout(() => {
      if (this.movedNote === moved) this.movedNote = "";
    }, 20_000);
  }
  /** Says what the plan holds now, read back from the plan itself. */
  private changed(ask: Ask): string {
    if (ask.change === "break") return `Break started: ${ask.minutes} minutes.`;
    const block = this.runner!.flight.blocks.find((b) => b.id === ask.blockId)!;
    const name = title(block, this.state.assignments);
    return ask.change === "more"
      ? `${name} has ${ask.minutes} more minutes.`
      : `${name} now starts at ${clock(block.start)}.`;
  }
  submitMinutes(e: SubmitEvent) {
    e.preventDefault();
    const request = this.requestedAction;
    if (!request) return;
    if (request.type === "move") {
      try {
        const value = String(new FormData(e.target as HTMLFormElement).get("start"));
        this.doAction({ type: "move", blockId: request.blockId, start: localInstant(value) });
        this.requestedAction = null;
      } catch (error) {
        this.error = error instanceof Error ? error.message : "Enter a valid time.";
      }
      return;
    }
    const data = new FormData(e.target as HTMLFormElement);
    const minutes = Number(data.get("minutes"));
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 600) {
      this.error = "Enter a whole number from 1 to 600.";
      return;
    }
    if (request.type === "adjust") {
      try {
        const start = nextTime(String(data.get("start")), this.clock.now());
        this.doAction({ type: "adjust", blockId: request.blockId, start, minutes });
        if (!this.error) this.requestedAction = null;
      } catch (error) {
        this.error = error instanceof Error ? error.message : "Enter a valid time.";
      }
      return;
    }
    if (request.type === "break")
      this.doAction({
        type: "break",
        id: `break-${this.clock.now().getTime()}`,
        start: this.clock.now().toISOString(),
        minutes,
        kind: "unplanned",
      });
    else this.doAction({ type: request.type, blockId: request.blockId, minutes });
    this.requestedAction = null;
  }
  endFlight() {
    this.message = "";
    this.quizProblem = "";
    if (this.runner) {
      this.completedRunner = settle(this.runner);
      this.draft = this.runner.flight;
      this.runner = null;
    }
    // With every block settled there's nothing to confirm, so the report opens right away.
    if (this.live && !this.openBlocks.length) return this.nextDay();
    this.screen = "end";
    this.save();
    scrollTo(0, 0);
  }
  /** Blocks the student hasn't said they finished. */
  get openBlocks(): Block[] {
    return this.draft.blocks.filter((b) => b.state !== "done" && b.state !== "moved");
  }
  /** Finished work from the Flight on the report, while its quiz hasn't been taken. */
  private get finishedTonight(): Assignment[] {
    const id = this.completedRunner?.flight.roundId;
    if (!this.live || !this.helper?.ai || !id || this.draft.roundId !== id) return [];
    if (this.state.quizAttempts.some((a) => a.flightId === id && !a.skipped)) return [];
    const done = new Set(
      this.draft.blocks
        .filter((b) => b.kind === "homework" && b.state === "done")
        .map((b) => b.assignmentId),
    );
    return this.state.assignments.filter((a) => done.has(a.id));
  }
  private lookedUp = new Set<string>();
  /**
   * Looks up an article for finished work with nothing to quiz on. It starts as soon as work is
   * done, so the quiz is usually ready to offer by the time the report opens.
   */
  private findArticles() {
    if (!this.live || !this.helper?.ai) return;
    const done = new Set(
      (this.runner?.flight ?? this.draft).blocks
        .filter((b) => b.kind === "homework" && b.state === "done")
        .map((b) => b.assignmentId),
    );
    for (const a of this.state.assignments) {
      if (!done.has(a.id) || a.course === EXTERNAL || this.lookedUp.has(a.id)) continue;
      if (!needsArticle(a, this.state.sources)) continue;
      this.lookedUp.add(a.id);
      void askArticle(a).then((source) => {
        // The student may have signed out, or added notes, while it was being found.
        const work = this.state.assignments.find((x) => x.id === a.id);
        if (!source || !this.live || !work || !needsArticle(work, this.state.sources)) return;
        this.state = { ...this.state, sources: [...this.state.sources, source] };
        this.save();
      });
    }
  }
  /** What a quiz could ask about, each with the text it would come from. */
  get quizWork(): { work: Assignment; source: Source }[] {
    return this.finishedTonight.flatMap((work) => {
      const source = chooseSource(work, this.state.sources);
      return source ? [{ work, source }] : [];
    });
  }
  /** Finished work with no study text of its own, which the student's notes would fix. */
  get needsNotes(): Assignment[] {
    return this.finishedTonight.filter((a) => {
      const source = chooseSource(a, this.state.sources);
      return !source || source.kind === "wikipedia";
    });
  }
  get quizAnswered(): boolean {
    return this.state.quizAttempts.some((a) => a.flightId === this.draft.roundId);
  }
  /** Closes the pop-up. The quiz stays on the report for later. */
  notNow() {
    this.quizOpen = false;
    this.quizProblem = "";
    if (this.quizAnswered) return;
    this.state = {
      ...this.state,
      quizAttempts: [...this.state.quizAttempts, skipQuiz(this.draft.roundId, this.clock)],
    };
    this.save();
  }
  resolveEnd(b: Block, done: boolean) {
    const flight = this.draft;
    const updated = {
      ...flight,
      blocks: flight.blocks.map((x) =>
        x.id === b.id ? { ...x, state: done ? ("done" as const) : ("unconfirmed" as const) } : x,
      ),
    };
    this.draft = updated;
    if (this.live && done && b.assignmentId)
      this.state = finishWork(
        this.state,
        b.assignmentId,
        this.clock.now(),
        this.workedOn(this.completedRunner, b.assignmentId),
      );
    else if (
      done &&
      b.assignmentId &&
      !this.state.finishedWork.some((w) => w.assignmentId === b.assignmentId)
    )
      this.state = {
        ...this.state,
        finishedWork: [
          ...this.state.finishedWork,
          { assignmentId: b.assignmentId, doneAt: this.clock.now().toISOString() },
        ],
      };
    this.state = {
      ...this.state,
      flights: this.state.flights.map((f) => (f.roundId === updated.roundId ? updated : f)),
    };
    if (this.completedRunner) this.completedRunner.flight = structuredClone(updated);
    if (this.live && !this.openBlocks.length) return this.nextDay();
    this.save();
  }
  /** `opened` is true when the student just asked for it here. */
  async loadReport(opened = false) {
    const flight =
      this.completedRunner ??
      (this.state.flights[0]
        ? createFlightState(
            this.state.flights[0],
            this.state.fixedEvents,
            this.state.assignments,
            this.state.estimates,
            this.clock,
          )
        : null);
    if (!flight?.flight.confirmedAt) {
      this.report = null;
      return;
    }
    try {
      const breakAssignments: Record<string, string> = { ...this.breakAssignments };
      for (const pause of flight.breaks) {
        const block = flight.flight.blocks.find(
          (b) =>
            b.assignmentId &&
            Date.parse(b.start) <= Date.parse(pause.start) &&
            Date.parse(b.end) > Date.parse(pause.start),
        );
        if (block?.assignmentId) breakAssignments[pause.id] = block.assignmentId;
      }
      this.report = await makeReport({ state: this.state, flight, breakAssignments });
      if (flight === this.completedRunner) {
        this.keepRating(flight.flight, this.report);
        this.written.show({ report: this.report, flight, breakAssignments }, opened);
      }
    } catch {
      this.report = null;
    }
  }
  private keepRating({ confirmedAt }: Flight, report: Report) {
    const rating = report.rating?.value;
    const kept = this.state.flights.find((f) => f.confirmedAt === confirmedAt);
    const { streak } = report;
    if (!kept || (kept.rating === rating && kept.streak === streak)) return;
    this.state = {
      ...this.state,
      flights: this.state.flights.map((f) => (f === kept ? { ...f, rating, streak } : f)),
    };
    this.save();
  }
  async loadSampleEvening() {
    const version = this.sceneVersion;
    try {
      const sample = await sampleEvening();
      if (version !== this.sceneVersion) return;
      this.state = sample.state;
      this.completedRunner = sample.flight;
      this.breakAssignments = sample.breakAssignments;
      await this.loadReport(this.liveAi);
      this.save();
    } catch {
      if (version === this.sceneVersion)
        this.error = "The sample evening couldn't be opened. Reload the page.";
    }
  }
  nextDay() {
    if (this.live) {
      this.screen = "next-day";
      this.findArticles();
      void this.loadReport(true);
      this.save();
      scrollTo(0, 0);
      return;
    }
    const p = parts(this.clock.now());
    const next = new Date(Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day) + 1))
      .toISOString()
      .slice(0, 10);
    this.clock.set(localInstant(`${next}T15:00`));
    const plan = this.newFlight();
    for (const topic of weakTopics(this.state.topics, this.state.goal?.courses)) {
      const review = reviewFor(topic);
      if (review && !plan.blocks.some((b) => b.topic === topic.name)) {
        const start = localInstant(`${next}T15:30`);
        plan.blocks.push(
          reviewBlock(
            review,
            `review-${plan.blocks.length + 1}`,
            iso(
              Date.parse(start) +
                plan.blocks.reduce((n, b) => n + Date.parse(b.end) - Date.parse(b.start), 0),
            ),
          ),
        );
      }
    }
    this.state = { ...this.state, flights: [...this.state.flights, plan] };
    this.screen = "next-day";
    this.clockText = localValue(this.clock.now());
    void this.loadReport(this.liveAi);
    void this.loadDates();
    this.save();
  }
  async quiz() {
    const f = { ...this.draft, stopTime: this.clock.now().toISOString() };
    const done = f.blocks
      .filter((b) => b.state === "done" && b.assignmentId)
      .map((b) => b.assignmentId!);
    if (this.busy) return;
    if (this.live) {
      if (!this.helper?.ai) {
        this.message = "Quizzes need a model key, and this copy of Talon doesn't have one yet.";
        return;
      }
      this.quizProblem = "";
    }
    if (this.asksAi) this.busy = "Writing your quiz. This can take a minute.";
    const { screen, sceneVersion } = this;
    const offer = await makeQuiz(
      {
        flight: f,
        assignments: this.state.assignments,
        sources: this.state.sources,
        sampleQuestions: this.state.questions,
        finishedAssignmentIds: done,
      },
      this.live ? askQuestions : this.liveAi ? askOrStop() : async () => [],
      this.clock,
    );
    this.busy = "";
    // The sample was reset or the quiz skipped while it was being written.
    if (!this.live && (this.screen !== screen || this.sceneVersion !== sceneVersion)) return;
    if (!this.live && this.liveAi) {
      const saved = new Set(this.state.questions.map((q) => q.id));
      if (offer.questions.some((q) => saved.has(q.id)))
        this.flash("Talon AI didn't write every question, so some are saved ones.");
    }
    if (this.live || this.liveAi) {
      const add = <T extends { id: string }>(old: T[], more: T[]) => [
        ...old.filter((x) => !more.some((y) => y.id === x.id)),
        ...more,
      ];
      this.state = {
        ...this.state,
        sources: add(this.state.sources, offer.sources),
        questions: add(this.state.questions, offer.questions),
      };
    }
    if (!offer.questions.length) {
      if (this.live) this.quizProblem = "Talon couldn't write a quiz this time. Try again.";
      else
        this.message =
          "There isn't enough finished work with text for a quiz. Add notes, then try again.";
      return;
    }
    this.attempt = startQuiz(f.roundId, offer.questions);
    this.quizOpen = false;
    this.quizIndex = 0;
    this.screen = "quiz";
    this.save();
  }
  answer(n: number) {
    if (!this.attempt) return;
    this.attempt = answerQuiz(this.attempt, this.quizIndex, n, this.clock);
    if (this.attempt.takenAt) {
      this.state = {
        ...this.state,
        quizAttempts: [...this.state.quizAttempts, this.attempt],
        topics: recordResults(
          this.state.topics,
          this.attempt,
          this.state.sources,
          this.state.assignments,
        ),
      };
      this.screen = "results";
      this.save();
    } else {
      this.quizIndex++;
      this.save();
    }
  }
  skip() {
    this.state = {
      ...this.state,
      quizAttempts: [...this.state.quizAttempts, skipQuiz(this.draft.roundId, this.clock)],
    };
    this.nextDay();
    this.save();
  }
  dispute(id: string) {
    if (!this.attempt) return;
    try {
      const r = reportWrongEverywhere({
        attempt: this.attempt,
        questionId: id,
        topics: this.state.topics,
        flights: this.state.flights,
        sources: this.state.sources,
        assignments: this.state.assignments,
      });
      this.attempt = r.attempt;
      this.state = {
        ...this.state,
        topics: r.topics,
        flights: r.flights,
        quizAttempts: this.state.quizAttempts.map((a) =>
          a.flightId === r.attempt.flightId ? r.attempt : a,
        ),
      };
      this.message = "Question removed from this attempt.";
      this.save();
    } catch {
      this.error = "That question couldn't be removed. Try again.";
    }
  }
  updateDate(i: number, date?: string) {
    try {
      this.dates = this.dates.map((x, n) =>
        n === i ? (date ? fixDate(x, date, this.clock) : { ...x, confirmed: true }) : x,
      );
      this.state = { ...this.state, testDates: this.dates };
      this.error = "";
      this.save();
    } catch (e) {
      this.error = e instanceof Error ? e.message : "Enter a valid date.";
    }
  }
  render() {
    return html`<div
      class="app"
      data-theme=${isNight(this.screen, this.panel) ? "night" : "day"}
      data-sky=${isDaylight(minuteOfDay(this.clock.now())) ? "day" : "night"}
      ?data-opening=${this.unveiling}
      ?data-front=${this.panel === "connect"}
      data-side=${this.linkingStep ? "left" : nothing}
      data-card=${cardFor(this) ?? nothing}
    >
      ${band(this)}
      <main>
        ${this.message ? html`<aside class="banner" role="status">${this.message}</aside>` : nothing}${this.error ? html`<p role="alert" class="warning">${this.error}</p>` : nothing}
        ${this.panel === "connect" ? connectView(this) : this.panel === "home" ? homeView(this) : this.panel === "settings" ? settingsView(this) : this.panel === "topics" ? topicsView(this) : this.panel === "flock" ? flockView(this) : this.panel === "report" ? reportView(this) : this.screenView()}
        ${this.live || this.panel ? nothing : controlsView(this)}
      </main>
      ${bottomNav(this)} ${this.installing ? installView(this) : nothing}
      ${this.gettingExtension ? getExtensionView(this) : nothing} ${askToRecord(this)}
      ${this.offeringAlerts ? alertsView(this) : nothing} ${otherPlanView(this)} ${whoseView(this)}
      ${quizOfferView(this)}
    </div>`;
  }
  screenView() {
    return html`${this.screen === "homework" ? homeworkView(this) : nothing}
    ${this.screen === "goal" ? goalView(this) : nothing}
    ${this.screen === "estimate" ? estimatesView(this) : nothing}
    ${this.screen === "planning" ? planningView(this) : nothing}
    ${this.screen === "flight" ? html`${extensionView(this)}${flightView(this)}` : nothing}
    ${this.screen === "end" ? endView(this) : nothing}
    ${this.screen === "quiz" ? quizView(this) : nothing}
    ${this.screen === "results" ? resultsView(this) : nothing}
    ${this.screen === "next-day" ? nextDayView(this) : nothing}
    ${this.screen === "review" ? reviewView(this) : nothing}`;
  }
}
// Without a touch listener, an iPhone drops the first tap after "Hold to finish".
addEventListener("touchstart", () => {}, { passive: true });
customElements.define("talon-app", TalonApp);
