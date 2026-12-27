# Talon

**Plan your own homework evening, see how it really went, and plan the next one better.**

[Open Talon](https://talon-lms.vercel.app) and choose **Turn on mock data**, under the three school buttons, to look around as a made-up student. You don't need an account. Tick **Run Talon AI live** on the first page to have the AI answer live. To skip ahead, open **Sample controls** and press **Jump to next-day** for the report.

![Dragging homework blocks into an evening around music practice and dinner](docs/images/plan.webp)

## Why we made it

Ask an AI to plan your homework and you get a schedule in seconds. It doesn't know how long you take, and you haven't learned to make one yourself.

People are bad at this guess. In [one study](https://bear.warrington.ufl.edu/brenner/mar7588/Papers/buehler-et-al-1994.pdf), university students expected to finish their honors thesis in about 34 days. It took them about 56.

Talon is for high school students with several assignments a night. The student makes the plan. Talon gives them the numbers, warns them about problems and shows them what really happened, so the next plan starts from something true.

## How an evening works

After a student's first visit, Talon opens on Home unless they're in the middle of something. It shows what's due next and one button for the next step.

1. **Bring in homework.** Pick Blackbaud, Google Classroom or Canvas on the first screen, and follow the four steps on its page. Or add homework by hand. Some schools [block Google Classroom apps](#google-classroom-on-a-website) or have to approve them for students under 18. Google and Apple calendars add the events that can't move.
2. **See an estimate.** Talon says how long each assignment should take and why. The student can change it.
3. **Make the plan.** The student drags each block into the evening. Talon never places one for them. It warns about overlaps, late work and burnout, and **Check plan** names one thing that works and up to two risks.
4. **Fly it.** A confirmed plan is called a Flight. Alerts mark each start and end. If something runs over, the student asks for more time and the rest moves around dinner and practice.
5. **Look back.** An optional quiz covers what they worked on. The next day, a report puts planned and real time side by side and gives two or three things to do next. After a few evenings, a chart shows whether their estimates are getting closer to the real times.

| Home                                                                                                              | During a Flight                                                                                                        |
| ----------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| ![Home, with a hawk on a rooftop, four assignments due tomorrow and a Plan tonight button](docs/images/home.webp) | ![A timer counting down while a hawk flies over a city at dusk](docs/images/flight.webp)                               |
| **The report**                                                                                                    | **Estimates against real times**                                                                                       |
| ![A written report with three things to do today](docs/images/report.webp)                                        | ![A chart with a dot for each assignment, above the line when it ran longer than the estimate](docs/images/chart.webp) |

These pictures use the made-up student, and the chart's history is made up too.

There's also a [browser extension](extension/README.md) that notices time on distracting sites, and the Flock, which shows who else is working tonight under names they choose.

## Where the AI is, and what keeps it honest

The model never makes the plan, and there's no chat to do homework in. It has seven small jobs. Code checks each reply before a student sees it, and Talon still works when the model doesn't.

| Job            | What the model does                                           | What code does                                                                      | Without the model                              |
| -------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------- |
| Estimates      | Rates difficulty and amount of work from 1 to 10              | Turns ratings into minutes, using the student's own past times                      | A fixed estimate for that kind of work         |
| Check plan     | Names one strength and up to two risks                        | Drops replies that say where to move a block or use a number that isn't in the plan | Warnings about overlaps and burnout still show |
| Typed changes  | Picks more time, a break or a new start time                  | Checks it against tonight's plan, then makes the change                             | The buttons do the same things                 |
| Homework check | Says if a visit to a listed site could have been for homework | Accepts only yes, not sure, or no with a reason                                     | The student's word counts                      |
| Quiz           | Writes questions from the student's own material              | Checks each question against its source and skips directions                        | No quiz, and no lost points                    |
| Report         | Writes a summary and next steps                               | Drops text with a number that isn't in the student's data                           | The page's own sentences                       |
| Test dates     | Finds tests in what teachers post                             | Checks that the date is in the sentence it came from                                | No dates are suggested                         |

The scoring is in [docs/scoring.md](docs/scoring.md), with every formula and edge case. A quiz can only raise a score.

## How it fits together

```mermaid
flowchart LR
  subgraph Student["Student's browser"]
    App["Talon web app<br/>Lit, TypeScript"]
    Ext["Browser extension"]
  end
  Ext <--> App
  App --> AI["Model service<br/>Bun on Fly"]
  AI --> Model["Language model"]
  App --> Sync["Student service<br/>Bun and SQLite on Fly"]
  Sync -->|"Block alerts"| Phone["Phone or laptop"]
  App --> School["School service"]
  School --> BB["Blackbaud homework"]
  App -->|"Read-only login"| Google["Google Classroom"]
  App -->|"Encrypted in the browser"| Relay["Relay on Fly"]
  Relay --> Out["Blackbaud sign-in, Canvas,<br/>Google and Apple calendars"]
```

Estimates, planning, burnout warnings, scoring and reports are plain TypeScript in [`web/src/core`](web/src/core) and don't depend on any screen. The screens are in [`web/src/ui`](web/src/ui) and the services are in [`server`](server).

**Privacy.** Blackbaud's sign-in and Canvas traffic are encrypted in the browser, so the relay passes them on without being able to read a password or token. The report and Check plan never get the student's name, notes or calendar event names. Other students in the Flock never see anyone's homework.

## Run it

You need [Bun](https://bun.sh) 1.4.5.

```sh
bun install
bun run dev
```

| Command                | What it does                                                     |
| ---------------------- | ---------------------------------------------------------------- |
| `bun run test:unit`    | Unit tests for the app, services, libraries and extension        |
| `bun run test:browser` | Builds the app and runs it in Chromium on phone and laptop sizes |
| `bun run typecheck`    | Type check                                                       |
| `bun run build`        | Production build                                                 |

Browser tests use Playwright's Chromium; install it with `bunx playwright install chromium`, or set `CHROMIUM_PATH` to an installed Chrome executable.

To jump into the made-up evening, add `?scene=planning`, `?scene=block-ending`, `?scene=quiz` or `?scene=next-day` to the address.

## Libraries

Talon builds from checked-in snapshots so it can run without sibling repositories. Each package has its own entry point, tests and license. Use the standalone repositories for library changes and update the corresponding snapshot and revision together.

| Library                                    | Responsibility                                     | Source revision                            |
| ------------------------------------------ | -------------------------------------------------- | ------------------------------------------ |
| [@hawk2/weaver](packages/weaver/README.md) | Schedule tasks around fixed events and replan      | `4309dd1482dd7c5c7ca01be457ab17632d599e55` |
| [@hawk2/myna](packages/myna/README.md)     | Call AI models and validate replies                | `165c43f8f7ac98b243f595f67388756705860988` |
| [@hawk2/osprey](packages/osprey/README.md) | Link school accounts and load homework             | `527a6fd39fb31616eaa7a7340da85f94acef339f` |
| [@hawk2/rook](packages/rook/README.md)     | Handle gateway requests, access checks and storage | `7de8356e179dca3cf1e79b74770003c5d0d79bdd` |

The [Alula theme](https://github.com/hawk-2/alula/blob/ea7f236a881e6dda6b174249fb8a07632ef3d4f3/packages/alula/src/talon.ts) supplies day and night colors, typography, responsive spacing and controls. Keep the source in Alula. The web build imports its copy from `web/vendor/alula/talon.ts`. Keep screen-specific layouts in `web/src/ui`.

## Use it on your own homework

```bash
bun run build && bun server/live/main.ts
```

This serves the app at `http://127.0.0.1:4190/`, on this computer only. It opens with a button for each school service, and each button leads to a page with the steps for linking it. This copy can link Blackbaud and Google Classroom. You can also add homework by hand, or turn on mock data to look around as a made-up student. Mock data only lasts for the tab you turned it on in. Once a school is linked, mock data is only available after you sign out in Settings. Mock data and your own plans are saved separately.

Mock data's estimates and written report are the model's own replies, saved with the made-up homework in `web/src/sample/written.ts`. **Run Talon AI live**, on mock data's first page and in **Sample controls**, asks the model for the estimates, the quiz and the report instead, and turns on typed changes during a Flight. It's off until it's ticked and lasts for the tab. If the model doesn't answer, the saved replies show and the page says so. Test dates are always found without the model. **Check plan** is always live: once every block is placed, it sends the plan's titles, classes, times and due dates to the model and shows one thing that works and up to two risks. Calendar event names and notes aren't sent. The button only appears when the model service answers.

A copy of the app hosted as plain files offers mock data and adding homework by hand. It can link Blackbaud too, with the setup under [Put it on a website](#put-it-on-a-website).

Settings come from the environment, and all of them are optional:

- `TALON_GATEWAY` connects Blackbaud. `TALON_TEAM_CODE` is only for a school service that asks for one.
- `MERLIN_BIN` is the folder with the built `merlin` and `merlin-login`, which read Google Classroom.
- `GOOGLE_CLIENT_FILE` is the desktop app file from Google Cloud that `merlin-login` signs in with. It's `~/.merlin/client.json` if you don't set it.
- `MODEL_KEY` turns on quizzes, rated estimates, written reports, homework checks and test dates read by a model. If the local helper has no key, set `TALON_AI` to a trusted model service URL. With neither setting, estimates use fixed numbers and there's no quiz.

For Blackbaud, Talon opens the school's own sign-in page in a separate Chrome window and waits for the address it ends on. For Google, it opens Google's page in your browser. It doesn't read either page or your password. Both logins are saved in `~/.talon`, readable by your user only, and never reach the web page. **Sign out** in Settings deletes that account's login; delete `~/.talon/chrome` to clear the Blackbaud window's own cookies too. Plans stay in the browser you made them in.

## Install it

On a computer, open Talon in Chrome and press the install icon in the address bar. On an iPhone, open it in Safari and choose Share, then Add to Home Screen. Link your school inside the installed app, because an iPhone keeps its data separate from Safari's. Talon needs a connection to open.

The browser extension in [`extension`](extension/README.md) notices when you spend two minutes or more on a site like YouTube during a homework block, and offers to move the rest of the evening. It never blocks a site, and it can only see the sites on your list.

## Put it on a website

Deploy this repository from its root. [vercel.json](vercel.json) builds `web/dist` and forwards `/api/` to the school service, which lives in [TalonLMS](https://github.com/hawk-2/TalonLMS/tree/main/server). Set `TALON_RELAY=wss://talon-wisp.fly.dev/` in the production project for hosted login. The site origin must appear in `RELAY_ORIGINS` on the relay.

A website can't open a separate Chrome window, so Blackbaud's sign-in page opens in a new tab on Talon's own address. [Scramjet](https://github.com/MercuryWorkshop/scramjet) loads the page there, and [Epoxy](https://github.com/MercuryWorkshop/epoxy-tls) encrypts its traffic inside the browser and checks Blackbaud's certificate. A relay in `server/relay` passes the encrypted bytes along using the Wisp protocol, so it can see which servers the browser talks to but can't read the password. A relay that swaps in its own certificate is refused before anything is sent. The page runs on Talon's address, so you still have to trust the site that hosts it.

A student can also paste private links from Google Calendar or iCloud, up to five, and Talon brings in the events for the next day and a half as busy times. The links stay in their browser. Google and Apple don't let web pages read those links, so the request takes the same encrypted route through the relay.

It needs three things:

1. The relay. `server/relay/fly.toml` runs it on Fly. `RELAY_ORIGINS` lists the sites that may use it, and it can reach any public server but no private network.
2. A build that knows the relay's address: `TALON_RELAY=wss://your-relay.example/ bun run build`.
3. A host that forwards `/api/` to the school service, so the browser only talks to one site.

The student only needs their school account. The school login is kept in that browser until they sign out in Settings.

### Canvas on a website

Canvas can be linked alone or beside Blackbaud. Signing in the usual way needs a developer key from each school, so the student makes an access token in Canvas (Account, Settings, New Access Token) and pastes it into Talon with the school's `.instructure.com` address. Both stay in that browser. Canvas doesn't let web pages read it directly, so its requests take the encrypted route through the relay, and Talon only sends the token to `https` addresses on `instructure.com`. Schools can turn access tokens off. Saving the plan on the server, alerts on a locked phone and joining the Flock still need Blackbaud or Google Classroom.

### Files, scans and photos

Talon reads PDF, Word, PowerPoint and text files in the browser. Pages that are only pictures, and photos, are read there too, with [Tesseract](https://github.com/naptha/tesseract.js). It loads only when there's a picture to read, is about 4 MB, and costs nothing per file. It reads printed English, not handwriting. It reads up to 10 scanned pages of a file and stops sooner on a slow device, then says how far it got. A student can add their own files or photos of a textbook to any assignment.

### Google Classroom on a website

Google's sign-in opens in its own window, on Google's address. It sends the browser a read-only login that lasts about an hour, and the browser reads Classroom directly. The login stays in that browser and no Talon server sees it. Google also signs a note that says which account linked, and Talon's student service gets only that. When it runs out, the student links again; homework that's already loaded stays. Attached files are listed by name, because reading all of a student's Drive would need Google's review. **Open files from Google** asks for a narrower permission (`drive.file`) in Google's own window, then shows that assignment's files in Google's picker. Talon can open only the ones the student picks. That login isn't saved.

To turn it on, use the [Google Cloud console](https://console.cloud.google.com/):

1. Create or pick a project and enable the Google Classroom API.
2. Set up the OAuth consent screen with an External audience. While it's in testing, only the Google addresses you add as test users can sign in, up to 100. Publish the app to let in any Google account.
3. Add these scopes: `openid`, `classroom.courses.readonly`, `classroom.coursework.me.readonly` and `classroom.announcements.readonly`.
4. Create an OAuth client of type Web application, with `https://<site>/google/` as an authorized redirect URI. Include the last slash. Each address the site is served from needs its own entry.
5. Build with the client's ID: `TALON_GOOGLE_CLIENT=<id>.apps.googleusercontent.com bun run build`. The ID is public. Talon doesn't use the client secret, so don't put it in the build.
6. Set `GOOGLE_CLIENT` to the same ID in `server/students/fly.toml`, so plans, alerts and the Flock work for students without Blackbaud. The service refuses a note made for any other ID.
7. To let students open attached files, also enable the Google Drive and Google Picker APIs and add the `drive.file` scope, which Google counts as non-sensitive. Create an API key limited to the Google Picker API and to the sites `https://<site>/*` and `https://docs.google.com/*`, then add `TALON_GOOGLE_PICKER=<key>` to the build. The key can be seen in the page, so keep those limits on. Without it, the button doesn't show.

A school can block apps for its accounts, and accounts for students under 18 need the school's approval. A student there sees Google's own message, and only the school's Google administrator can allow Talon.

Scramjet, its controller and Epoxy are licensed under AGPL-3.0. Their source is at the links above.

## Releases

Each published version of the site has a number, a section in [CHANGELOG.md](CHANGELOG.md) and a matching GitHub release. The first number goes up for a change that breaks students' saved plans, the second for something new, and the third for fixes only.

1. Before publishing, set `version` in `package.json` and add the version to the top of the changelog, in the same pull request. A unit test fails if they don't match.
2. Publish from `main`. If anything in `server` changed, deploy those services first.
3. Check that the live page has the new number: `curl -s https://talon-lms.vercel.app/ | grep talon-version`.
4. Make the release from the published commit, with that changelog section as its notes: `gh release create v1.2.3 --target <commit> --title "Talon 1.2.3" --notes "<notes>"`.

The browser extension has its own number in `extension/manifest.json`, because students download it separately. Raise it whenever the extension changes.

## Hosted model service

The web app checks `/ai/healthz` before enabling model features. Vercel forwards that check to `/healthz` on the Fly service and forwards `/estimate`, `/quiz`, `/test-dates`, `/ask`, `/report` and `/plan-check` unchanged. These endpoints share a daily request limit. A rough estimate can be retried when the service becomes available. A student's own adjustment takes precedence.

Keep `MODEL_KEY` in the service secrets and list trusted web origins in `AI_ORIGINS`. Build from the repository root with `bun build server/ai/main.ts --target=bun --outfile server/ai/dist/main.js`. The Docker build context is `server/ai/`.

## Student service

`server/students` keeps each student's plan, settings and Flock entry so they follow the student between devices. A Blackbaud session or a note signed by Google proves who the student is once. The service checks the signature with Google's public keys, and saves only a scrambled form of the account's number. The device then gets its own login, which lasts 60 days from its last use and stops when the student signs out. The service stores only a hash of that login, and never stores a school session. A student who links both accounts is asked if both are theirs, and then either one opens the same plan. Each night it puts students in Flock into groups of up to 8 by the kinds of work in their Flight and how hard they are. The app sends only those shares and an average difficulty, and no student's are shown to another.

It also sends an alert when each block starts and ends, so a locked phone hears about it. Set `ALERT_PUBLIC_KEY`, `ALERT_PRIVATE_KEY` (a VAPID key pair) and `ALERT_SITE` to turn alerts on. The machine has to stay on, because alerts go out while nobody has Talon open. On an iPhone, alerts work only after Talon is added to the Home Screen.

## Embed the hosted app

Serve the built site over HTTPS. Allow only trusted parents in the host's Content-Security-Policy, for example `frame-ancestors 'self' https://portal.example`. Remove any conflicting X-Frame-Options header on the app. The local helper allows same-origin framing only.

```html
<iframe src="https://talon.example/" title="Talon" width="100%" height="800"></iframe>
```

With hosted linking configured, choose **Blackbaud**, enter your username and choose **Copy sign-in link instead** to skip the proxy. Open or copy the link and sign in. Blackbaud ends on an error page, which is expected. Copy that page's whole address and paste it into Talon. Keep both addresses private. The attempt expires after ten minutes. Browsers may isolate embedded storage from the standalone site. When browser storage is blocked, the login lasts only until the frame reloads.
