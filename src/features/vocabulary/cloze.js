const literal = text => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// The example with every occurrence of the word blanked, whatever its case, so it never shows: the target form and,
// when it differs, the cue too (the longer first, so "mitigated" is not left as "____d").
// The blanks go between `parts`; `answer` is the first occurrence of the target exactly as written in the example.
export function clozeParts(data) {
  const target = data.target || data.cue;
  const forms = [...new Set([target, data.cue])].filter(Boolean).sort((a, b) => b.length - a.length);
  const answer = data.example?.match(new RegExp(literal(target), "i"))?.[0];
  return answer ? { answer, parts: data.example.split(new RegExp(forms.map(literal).join("|"), "gi")) } : null;
}
