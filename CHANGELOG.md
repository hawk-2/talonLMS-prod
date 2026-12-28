# Changelog

What changed in each published version of [Talon](https://talon-lms.vercel.app). Numbering started with the first version published on December 25, 2026. [Releases](README.md#releases) says how a version is made.

## 1.11.0 (December 27, 2026)

- Canvas works by itself for everything Talon saves: the same plan on every device, alerts on a locked phone and the Flock. When a student links Canvas, Talon's server uses their access token to ask Canvas who they are. It doesn't save the token. Anyone who linked before this version links once more to turn it on, and until then their token stays in their browser.
- A student who links Canvas beside another account can keep one plan for them all. Talon asks first, in case someone else is using the same computer.

## 1.10.0 (December 27, 2026)

- The hawk has eyes, with a dark brow over each. It turns its head to its right more often, so they show.
- Its folded wings, tail and toes no longer go through each other as it lands, sits and takes off.

## 1.9.0 (December 27, 2026)

- The Flock shows a rating from the first finished assignment.
- Mock data asks Talon AI live by default. Untick "Run Talon AI live" on its first page or in Sample controls to use only the saved replies in that tab. If Talon AI doesn't answer, the saved replies show and the page says so.
- Mock data can use at most 40% of the daily AI limit, so students keep the rest.
- In mock data with live AI on, the bar at the bottom of a Flight no longer covers the end of Sample controls.
- Tap an event from a linked Apple or Google calendar on the plan page to free its time for homework, and tap it again to block it. Events removed in an earlier version show as switched off.
- When a calendar event has a place, Talon asks once how many minutes it is from home and keeps the trip there and back free. It doesn't ask for an address, and places stay in the browser.
- Quiz answers sit next to their letter again. On wide screens they had moved to the right edge.
- When finished homework has nothing to make a quiz from, Talon AI picks a Wikipedia article on its topic, and the quiz links to it. The student's own material and notes still come first. Essays and projects are never looked up.
- Talon reads scanned pages and photos of printed English, on the student's own device. The first one downloads a reader of about 4 MB. Handwriting still can't be read.
- "Add a file or photo" lets a student give Talon a file it can't open, or photos of a textbook's pages. It's in the pop-up for an assignment on the plan, and in Assignment details.
- If only the first pages of a long file were read, Talon says so.
- When a student types a change to Talon AI during a Flight, the rest of the evening rearranges around it. It keeps due times where it can, adds a 10-minute break before a stretch passes 90 minutes, and says what moved.

## 1.8.0 (December 27, 2026)

- Google Classroom works without Blackbaud for everything Talon saves: the same plan on every device, alerts on a locked phone and the Flock. Google tells Talon's server which account linked, and the server still can't open a student's classes. Anyone who linked before this version links once more to turn it on.
- A student who links both Blackbaud and Google Classroom can keep one plan for the two. Talon asks first, in case someone else is using the same computer.
- Signing out of one account keeps the plan saving as long as another account on the same plan is still linked.

## 1.7.0 (December 27, 2026)

- Mock data can run Talon AI live on the sample homework. Tick "Run Talon AI live" on its first page or in Sample controls to get live estimates, typed changes, a quiz and a report. It's off until you tick it.
- If Talon AI doesn't answer, mock data shows its saved replies and says so.

## 1.6.0 (December 26, 2026)

- The hawk is redrawn in flat color with an outline and separate feathers on its wings and tail. It has a new flight and a new landing, and the same eight colors to pick from.
- The hawk's file is about half the size it was.

## 1.5.2 (December 26, 2026)

- The school buttons show without waiting for Talon AI to wake up, which could take up to 6 seconds.
- Talon opens faster on later visits, because the browser keeps its files.
- Error messages use the same wording across screens, and the ones for homework and calendars that don't load say to try again.
- Tapping a button before your saved plan arrives no longer makes Talon ask which plan to keep.
- Flock opens faster when many students are in it.
- Talon AI gets 20 seconds to write each part of a quiz, up from 8.
- The services close fewer connections early, and finish requests they've started before they stop.

## 1.5.1 (December 26, 2026)

- Between blocks on a phone, the Flight schedule sits on the sky and the city. The panel behind it is gone.
- A block marked done after its Flight is over, such as the next day, counts only up to its planned end. It used to count the whole night.

## 1.5.0 (December 26, 2026)

- Ratings follow the team's newer scoring spec. Every student is rated against the same starter times, harder work adds up to 27%, and a streak of up to five assignments adds up to 18%.
- Planned work that's due and left unfinished counts as zero.
- The Flock shows a rating only after three finished assignments of ten minutes or more.

## 1.4.0 (December 26, 2026)

- The first screen has three buttons: Blackbaud, Google Classroom and Canvas. Each opens its own page that shows how to link it.
- The hawk flies to another building when a school's page opens, and back again after.

## 1.3.0 (December 26, 2026)

- A privacy page says what Talon reads, saves and sends. The linking screen links to it.
- Any Google account can link Google Classroom. A school can still block it for its own accounts.

## 1.2.0 (December 25, 2026)

- Google Classroom can be linked on the live site. At first, only Google accounts we'd added could use it.
- A Google sign-in is no longer refused when Google uses its other name for the coursework permission.

## 1.1.0 (December 25, 2026)

- Home shows what's due next and one button for the next step.
- The report has a chart of estimates against real times.

## 1.0.0 (December 25, 2026)

- **Check plan** names one thing that works in a plan and up to two risks.
- A break can be ended early, and later blocks move back.
- **This was for homework** counts time on a listed site as work when it matches tonight's assignments. It comes with browser extension 1.2.0, which has to be downloaded again.
- The plan page offers to link a calendar.
- Mock data shows estimates and a report written by the model.
- The hawk has a flat cartoon look.
- Blackbaud's logo shows on its email screen.
