# How Talon scores an evening

This is the math behind Talon's predicted minutes, scores, ratings and suggested work windows, with the edge cases we found and what the code does about each. The equations come from the team's "Talon: Math and Scoring Specification" (December 2026), and equation numbers below match it. [Section 7](#7-where-talon-differs-from-the-spec) lists every place the app differs. Code: `web/src/core/score/`, `web/src/core/report/` and `web/src/core/schedule/`.

## 1. Difficulty and starter time (1, 2)

D = 0.6 C + 0.4 V, where C (complexity) and V (volume) are rated 1 to 10, so D is also 1 to 10.

T_default = 5 · D^1.4. D = 2 gives 13.2 min, D = 5 gives 47.6, D = 8 gives 91.9 and D = 10 gives 125.6.

- Ratings outside 1 to 10, or not numbers, are rejected rather than clamped, so a bad rating shows up as an error instead of a quietly wrong score.
- **Work Talon couldn't rate.** Its difficulty is read backwards from Talon's estimated minutes, or the planned minutes without an estimate: D = (minutes / 5)^(1/1.4), held to 1 to 10. The student's own changed time isn't used when Talon has an estimate.

## 2. Predicted minutes, T̂ (3 to 7)

Personal curve: T_personal = base · D^scaling, fitted by least squares on ln(minutes) against ln(D). Each finished assignment with complexity and volume ratings counts once, using pure work time.

The personal curve is held between 0.5 and 2 times T_default. Then T̂ = n/(n+5) · T_personal + 5/(n+5) · T_default, where n is the number of assignments in the fit. After 5 assignments the two count equally, and after 20 the personal curve carries 80%.

- **Fewer than three assignments.** T̂ is T_default.
- **Past work at nearly the same difficulty.** A slope can't be fitted, so T̂ is T_default. The spec asks for "meaningful variation" without a number. Ours is a sum of squares of at least 0.01 in ln D, which difficulties of 5, 5 and 6 pass and 5, 5 and 5.2 don't.
- **Sessions that can't be logged.** Assignments with no work time or no difficulty are left out.

T̂ is used for scoring. The minutes shown on the estimates screen start from T_default too, but they're then moved by the student's times on the same kind of work.

## 3. Time logs (8 to 10)

T_active = T_focused + T_distracted, T_task = T_focused, and T_leaderboard = T_task + T_distracted + 2 · #unlocks.

Talon is a web app, so it can't see phone unlocks or Screen Time. We map the inputs like this:

- T_task is the time the block's timer ran, added up over all of the assignment's blocks that evening. Every break pauses the timer.
- T_distracted is the time in unplanned breaks. Planned breaks are left out.
- #unlocks is the number of unplanned breaks.
- Honor system: a phone that's locked or off counts as focused. Talon never scores time it can't see as wasted.

## 4. Assignment scores (11 to 17)

- **M_bonus** = 1 + 0.27 · (D − 1) / 9 + 0.18 · min(5, streak) / 5. It runs from 1 to 1.45.
- **M_focus** = max(0.4, 1 − 0.1 · #unlocks).
- **M_pace** = 2 − T_leaderboard / target, held between 0.5 and 1.5. The target is T_default for the rating and T̂ for the student's own feedback.
- **M_quiz** = max(1, 0.775 + 0.375 · Q) when a quiz was taken, and 1 when it was skipped or unavailable. It runs from 1 to 1.15.

Score_LB = T_default · M_bonus · M_focus · M_pace,LB · M_quiz. The rating adds these up, so a student can't raise a rating by making their own predicted times longer.

Score_personal = T̂ · M_bonus · M_focus · M_pace,personal · M_quiz. No screen shows this number. Its focus, pace and quiz parts go to the written report.

Edge cases:

- **Which assignments the quiz multiplies.** Talon gives one quiz per evening, not one per assignment. Each question belongs to the course of the assignment it was written from. Q is worked out per course, and M_quiz multiplies the scores of tonight's assignments in that course.
- **Quiz length.** The spec assumes 5 questions. Talon's quizzes can have more or fewer, so Q = correct / counted questions. Questions the student disputes are removed from both counts. A course with fewer than 3 counted questions is treated as unavailable, since one lucky guess would move the multiplier too far.
- **Breaks between blocks.** A break that interrupted no assignment isn't counted against one.
- **No time recorded.** Work marked done without any timer time isn't validated, so it earns nothing.

### Streak

A finished assignment adds one to the streak, up to five, when it had no unplanned break and either of these is true:

- The quiz got at least 3 in 5 right in its course.
- T_leaderboard was at most 1.25 · T̂.

Otherwise the streak goes back to 0. The new streak is used in that assignment's own bonus. Assignments count in the order they were finished, and the streak carries over to the next Flight.

- A planned assignment that isn't finished by its deadline ends the streak.
- Work with no time recorded neither adds to the streak nor ends it.
- Flights from before streaks were kept start at 0.

## 5. Rating (18, 19)

Rating = 1000 · ΣScore_LB / ΣT_default. The top sum covers finished work. The bottom one covers all the work that counts, finished or not.

- **Which work counts.** The period is one Flight. Its pool is the homework in the confirmed plan, so taking something out later doesn't help. Unfinished work counts as zero if it's due within 24 hours of confirming the plan. If it's due later, it's left out.
- **Nothing to score.** An evening with no finished, timed work has no rating (shown as "No rating yet") rather than 0.
- **Comparing.** A rating goes to the Flock as soon as a Flight has one, from the first finished assignment. A student who hasn't earned one shows as "Flight done", with no number. Early ratings rest on little work, so they can swing a lot from one evening to the next.

Three assignments at difficulty 5, on time, with no breaks and no quiz, would be 1120 with no streak, as in the spec's benchmark. A streak that starts at 0 makes them 1156, 1192 and 1228, so the rating is 1192. With the quiz floor at 1, a finished assignment is worth between 0.2 and 2.50125 times its T_default.

## 6. Work windows (20)

This part is built and tested, but the app doesn't use it yet. Students place their own blocks.

Each finished block belongs to one of three windows by the time it started: 3 to 6 PM, 6 to 9 PM or 9 PM to 1 AM. A block that starts outside them (study hall, weekend mornings) isn't counted toward any window.

μ_b = (3 · 1.0 + Σ T̂ / T_leaderboard) / (3 + n_b): three imaginary on-pace sessions keep a window with little data near 1.0.

- **One very fast block** (T_leaderboard of a few minutes) would make T̂ / T_leaderboard 10 or more and swamp the window. Each session's ratio is held between 0.5 and 2.
- **A block that starts at 5:50 PM and runs to 6:40** counts toward the window it started in.
- **Sessions that can't be timed.** A session with no predicted or leaderboard time, or a block outside every window, is left out of μ_b.

The placement code goes further than the spec's cognitive match, D · μ (23). It's from an earlier version of the spec, and nothing in the app calls it.

FitScore(j, b) = D_j · μ_b + Urgency(t_due), with Urgency = 24 / max(1, hours until due). Overdue work and work due within the hour both get the maximum, 24.

The earlier spec's worked example checks out: with μ of 1.15 for the afternoon and 0.85 for night, and both due in 24 hours (urgency 1 each), Calc (D 8) in the afternoon and vocab (D 2) at night total 12.9, against 11.1 the other way round.

**Finding: as written, urgency never changes which window a task goes in.** A task's urgency is the same whichever window it's placed in, so it adds the same amount to every arrangement and cancels out when arrangements are compared. If the vocab set were due in 2 hours (urgency 12) and Calc stayed due in 24 hours (urgency 1), the totals become 23.9 and 22.1: the same 1.8 gap, and Calc still takes the afternoon. So "urgency overrides this if an easier task is due sooner" doesn't happen through FitScore.

What the code does instead:

- **Deadlines are hard limits.** A task is only placed where it finishes by its due time. Vocab due at 5 PM can't go in the 9 PM window at all, which is the case the spec's sentence was really about. Overdue work has no deadline left to meet, so it keeps only the free-time limit.
- **Urgency decides who gets scarce time.** When the free time can't hold every task, more urgent tasks are placed first. Equal urgency goes to the harder task.
- Among the arrangements that fit, Talon picks the one with the highest total D · μ_b. With up to 8 tasks it checks every arrangement; beyond that it places the hardest tasks first, each in the window with the highest μ_b where it still fits. Ties go to the earlier time.
- **Gaps are split where the window changes** (3 PM, 6 PM, 9 PM, 1 AM in the student's time zone), and a task goes whole into one piece. A task longer than every piece is reported as too long instead of being split. Time outside the three windows counts as μ = 1.

A proposal for the team: make urgency depend on the slot, for example FitScore = D · μ_b − (hours from now to the slot) · Urgency / 24, so urgent work loses more by waiting. That would make urgency matter inside FitScore, at the cost of one more constant to tune.

## 7. Where Talon differs from the spec

Three on purpose:

- **A quiz can't lower a score.** The spec's floor for M_quiz is 0.85, and a quiz under 3 in 5 ends a streak there. In Talon a weak quiz counts the same as skipping it, in both places.
- **No automatic scheduler (21 to 23).** Students place their own blocks. The one exception is a typed change during a Flight, which rearranges the work that's left (`web/src/core/flight/arrange.ts`). It doesn't use D · μ or the work windows. It keeps work on time first, then weighs finishing early against 10-minute breaks, the student's order and how far blocks are pushed.
- **No wait before comparing.** The spec ranks a student only after three finished assignments of at least 10 minutes. Talon shows a rating in the Flock from the first one.

The rest because of what Talon knows:

- **Grades.** Talon doesn't read grades, so the streak's check for graded work (80% or more) isn't used. All work is checked by quiz or pace.
- **Verified completion.** Talon takes the student's word that work is done, and only checks that time was recorded.
- **Required, excused and canceled work.** Talon can't tell these apart. Homework that's due but was never put in the plan isn't counted.
- **Work over several evenings.** Only the time from the evening it was finished is counted, because earlier evenings' timer records aren't kept.

One open question for the team: μ_w divides the T̂ of a whole assignment by the T_leaderboard of one session. Work split over two sessions would look about twice as fast as it was.
