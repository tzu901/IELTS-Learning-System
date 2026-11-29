import assert from "node:assert/strict";
import test from "node:test";
import { clozeParts } from "./cloze.js";

const shown = cloze => cloze.parts.join("____");

test("a word used twice is blanked both times, and the answer is its first spelling as written", () => {
  const cloze = clozeParts({ cue: "massive", example: "Massive floods followed a massive storm." });
  assert.equal(shown(cloze), "____ floods followed a ____ storm.");
  assert.doesNotMatch(shown(cloze), /massive/i);
  assert.equal(cloze.answer, "Massive");
});

test("the target form is blanked when the example inflects the word", () => {
  const cloze = clozeParts({ cue: "mitigate", target: "mitigated", example: "Floods were mitigated by new dams." });
  assert.deepEqual(cloze, { answer: "mitigated", parts: ["Floods were ", " by new dams."] });
});

test("the target is matched literally, not as a pattern", () => {
  assert.equal(shown(clozeParts({ cue: "etc.", example: "Pens, paper, etc. are provided; etcetera is rarer." })),
    "Pens, paper, ____ are provided; etcetera is rarer.");
});

test("no cloze without an example that contains the target", () => {
  assert.equal(clozeParts({ cue: "mitigate" }), null);
  assert.equal(clozeParts({ cue: "mitigate", example: "Nothing here." }), null);
});

test("when the target differs from the cue, both forms are blanked and the answer is the target as written", () => {
  const cloze = clozeParts({ cue: "mitigate", target: "mitigated", example: "We mitigate risk; it was Mitigated." });
  assert.equal(shown(cloze), "We ____ risk; it was ____.");
  assert.equal(cloze.answer, "Mitigated");
  assert.equal(shown(clozeParts({ cue: "mitigate", target: "mitigated", example: "It was mitigated, so we mitigate." })),
    "It was ____, so we ____.");
});
