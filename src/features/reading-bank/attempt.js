import {estimateBand} from "../../../web/model.mjs";
import {markSheet, totalMarks} from "./marking.js";

/** Seconds sent to the study log: real time, capped at twice the limit so a session left open does not count. */
export const studySeconds = (elapsed, limit) => Math.min(elapsed, limit * 2);

/** Builds the `attempt` record data for a submitted Atlas session. `now` is a millisecond timestamp. */
export function buildAttempt(draft, loaded, records, now) {
  const ended = draft.set ? Math.min(now, draft.start + draft.limit * 1000) : now;
  const elapsed = Math.max(0, Math.floor((ended - draft.start) / 1000));
  const marks = Object.fromEntries(loaded.map(passage => [passage.id, markSheet(passage.sheet, draft.answers[passage.id] || {})]));
  const correct = Object.values(marks).flatMap(Object.values).reduce((sum, value) => sum + value, 0);
  const total = loaded.reduce((sum, passage) => sum + totalMarks(passage.sheet), 0);
  const repeat = records.some(row => row.kind === "attempt" && row.id !== draft.id && row.data.bank === "atlas" &&
    (row.data.passages || []).some(id => draft.passages.includes(id)));
  const band = draft.set ? estimateBand("Reading", correct, total) : null;
  return {
    skill: "Reading", bank: "atlas", set: draft.set, passages: draft.passages,
    source: (draft.set ? "Atlas set · " : "Atlas · ") + loaded.map(passage => passage.title).join(" / "),
    correct, total, mode: repeat ? "repeat" : "first", conditions: "exam",
    answers: draft.answers, marks, elapsed, limit: draft.limit, words: draft.words || [],
    expired: Boolean(draft.set) && elapsed >= draft.limit, overtime: !draft.set && elapsed > draft.limit,
    ...(band !== null && {band}),
  };
}
