import {forwardRef, useId, useRef, useState} from "react";
import {fillSlots, letterSlots, slotLetters, spelledRight, spellingMarks} from "./spelling.js";

export function LevelChip({ level, t }) {
  if (!level) return null;
  return <span className="vocab-level" data-level={level}>{t(`level${level}`).split(/\s*[·・]\s*/)[0]}</span>;
}

// The answer's slots split into words at the spaces; letter slots are numbered in typing order.
function slotWords(answer) {
  let at = 0;
  return letterSlots(answer).reduce((list, slot) => {
    if (slot.letter) list.at(-1).push({ ...slot, at: at++ });
    else if (slot.char === " ") list.push([]);
    else list.at(-1).push(slot);
    return list;
  }, [[]]);
}

// The typed answer and its check button; Enter submits. Given the answer, the letters go into slots: a transparent
// input lies over the slots and holds only the letters, and the value passed out has the answer's spaces and hyphens.
export const SpellingForm = forwardRef(function SpellingForm({ t, value, onChange, onCheck, label = t("spellField"), answer, hint }, input) {
  const hintId = useId();
  const slots = useRef(null);
  const [caret, setCaret] = useState(0);
  const words = answer == null ? null : slotWords(answer);
  const letters = slotLetters(value);

  // Only letters go in. A typed space or symbol is taken out here with the caret kept in place; left to React, the
  // rewritten value would send the real caret to the end while the drawn one stayed.
  function type(event) {
    const box = event.target, next = fillSlots(answer, box.value), kept = slotLetters(next);
    if (box.value !== kept) {
      const at = Math.min(slotLetters(box.value.slice(0, box.selectionStart)).length, kept.length);
      box.value = kept;
      box.setSelectionRange(at, at);
    }
    setCaret(box.selectionStart);
    onChange(next);
  }

  // A click or tap puts the caret on the slot nearest to it (one inside a slot is 0 away). A typed letter there is
  // selected, so the next key replaces it; an empty slot, or a click from outside the slots (the label's text), puts
  // the caret after the typed letters.
  function pick(event) {
    const away = rect => Math.hypot(Math.max(rect.left - event.clientX, 0, event.clientX - rect.right),
      Math.max(rect.top - event.clientY, 0, event.clientY - rect.bottom));
    const distances = [...slots.current.querySelectorAll(".vocab-slot")].map(cell => away(cell.getBoundingClientRect()));
    const nearest = distances.indexOf(Math.min(...distances));
    const outside = away(slots.current.getBoundingClientRect()) > 0;
    const at = outside || nearest < 0 ? letters.length : Math.min(nearest, letters.length);
    event.currentTarget.setSelectionRange(at, at < letters.length ? at + 1 : at);
    setCaret(at);
  }

  const field = <input ref={input} className={words ? undefined : "ui-field"} lang="en" value={words ? letters : value} required
    autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} data-spelling aria-describedby={hint ? hintId : undefined}
    maxLength={words ? words.flat().filter(slot => slot.letter).length : undefined}
    onSelect={words ? event => setCaret(event.target.selectionStart) : undefined} onClick={words ? pick : undefined}
    onChange={words ? type : event => onChange(event.target.value)}/>;
  const active = Math.min(caret, letters.length);
  return <form className={words ? "vocab-spell-form vocab-spell-slots" : "vocab-spell-form"}
    onSubmit={event => { event.preventDefault(); if (value.trim()) onCheck(); }}>
    <label>{label}
      {words ? <span className="vocab-slots" ref={slots}>
        {words.map((word, index) => <span key={index} className="vocab-slot-word" aria-hidden="true" style={{ "--cells": word.length }}>
          {word.map((slot, at) => slot.letter
            ? <span key={at} className="vocab-slot" data-active={slot.at === active || undefined}
              data-hint={!letters[slot.at] && slot.hint ? true : undefined}>{letters[slot.at] ?? slot.hint}</span>
            : <span key={at} className="vocab-slot-fixed">{slot.char}</span>)}
        </span>)}
        {field}
      </span> : field}
    </label>
    {hint && <span id={hintId} className="sr-only">{hint}</span>}
    <button className="ui-button ui-primary" data-check-spelling>{t("spellCheck")}</button>
  </form>;
});

// Right: one line. Wrong: the attempt with the stray letters struck, then the answer with the missed letters marked.
export function SpellingResult({ t, typed, expected }) {
  if (spelledRight(typed, expected)) return <p className="vocab-spell-result" data-correct="true" role="status">
    <span aria-hidden="true">✓</span><span>{t("spellCorrect")}</span></p>;
  const marks = spellingMarks(typed, expected);
  const word = list => list.map(({ char, ok }, index) => ok ? char : <mark key={index}>{char}</mark>);
  return <div className="vocab-spell-result" data-correct="false" role="status">
    <p><span>{t("typed")}</span><s lang="en">{word(marks.typed)}</s></p>
    <p><span>{t("answerIs")}</span><strong lang="en">{word(marks.expected)}</strong></p>
  </div>;
}
