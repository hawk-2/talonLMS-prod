import { kindOfAssignment } from "../estimates/kinds.ts";
import type { Assignment } from "../records/index.ts";

// What a quiz may ask about. Directions say what to hand in; study text says how something works.
// Only study text can be quizzed, and a quiz never asks about the assignment itself.

const DOCUMENT =
  "essay|paper|assignment|homework|project|response|paragraph|draft|report|presentation|worksheet|packet|prompt|thesis|submission|outline|poster|reflection";
const ABOUT_THE_TASK = [
  new RegExp(`\\b(?:this|the|your|each|final|rough|first) (?:${DOCUMENT})s?\\b`, "i"),
  /\byou(?:['’]ll| will| should| must| need| have to| are to| are expected| are required| may (?:use|choose|not))\b/i,
  /\bstudents (?:will|should|must|need to|are expected|are required)\b/i,
  /\byour (?:own|teacher|group|partner|answers?|work|notebook|topic|choice|argument|evidence|sources?|body|introduction|conclusion|claim)\b/i,
  /\b(?:rubric|word count|works cited|bibliography|double[- ]spaced|12[- ]point|MLA|APA|peer review|extra credit|late work|google (?:docs?|classroom|drive)|turnitin|blackbaud|canvas)\b/i,
  /\b(?:due (?:on|by|at|date|in class|before|today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|turn(?:ed)? (?:it |this |them )?in|hand(?:ed)? (?:it |this |them )?in|in[- ]class|points? possible)\b/i,
  /\b(?:\d+|one|two|three|four|five|six|eight|ten)(?:\s*(?:-|–|to)\s*\d+)?[- ](?:words?|pages?|paragraphs?|sentences|pts)\b/i,
];
const COMMAND =
  /^\W*(?:\d+[.)]\s*|[a-z][.)]\s+)?(?:(?:please|then|next|first|second|third|finally|also|remember to|be sure to|make sure (?:to|that|you)|do not|don['’]t)[\s,]+)*(?:add|analyze|annotate|answer|argue|attach|bring|check|choose|cite|compare|complete|consider|create|define|describe|develop|discuss|draw|edit|evaluate|explain|fill|find|finish|follow|identify|include|label|list|make|memorize|organize|pick|practice|prepare|proofread|provide|quote|read|research|review|revise|select|show|solve|state|study|submit|summarize|support|think|type|underline|upload|use|watch|work|write)\b/i;

/** Whether a sentence is about the assignment itself: its length, format, grading or due date. */
export const aboutTheTask = (text: string) => ABOUT_THE_TASK.some((words) => words.test(text));

/** Whether a sentence tells the student what to do. */
export const isDirection = (sentence: string) => COMMAND.test(sentence) || aboutTheTask(sentence);

/** The full sentences that teach something. Headings, lists and directions are left out. */
export function studyText(text: string): string {
  return (text.match(/[^\n.!?]+[.!?]+/g) ?? [])
    .map((s) => s.trim())
    .filter((s) => s.split(/\s+/).length >= 6 && !s.endsWith("?") && !isDirection(s))
    .join(" ");
}

/** An essay or a project is something to make, so its page is directions however long it runs. */
export const pageCanTeach = (assignment: Pick<Assignment, "type" | "title">) =>
  !["writing", "project"].includes(kindOfAssignment(assignment));
