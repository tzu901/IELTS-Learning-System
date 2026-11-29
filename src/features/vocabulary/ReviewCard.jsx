import {useLayoutEffect, useRef, useState} from "react";
import {useGSAP} from "@gsap/react";
import {gsap} from "gsap";
import {Icon} from "../../shared/components/Icon.jsx";
import {clozeParts} from "./cloze.js";
import {decks, ratings} from "./vocabulary-copy.js";
import {levelOf} from "./vocabulary-data.js";
import {slotsDescription, spelledRight} from "./spelling.js";
import {LevelChip, SpellingForm, SpellingResult} from "./Spelling.jsx";
import {WordDetails} from "./WordDetails.jsx";

gsap.registerPlugin(useGSAP);

// What the learner sees and what they must type, per practice mode.
function prompt(data, mode, t) {
  const cloze = mode === "cloze" && clozeParts(data);
  if (cloze) return { face: cloze.parts.join("____"), expected: cloze.answer, ask: t("clozePrompt"), long: true };
  if (mode === "spell") return { face: t("spellPrompt"), expected: data.cue };
  if (mode === "meaning" || mode === "cloze") return { face: data.answer, expected: data.cue, ask: t("meaningPrompt"), slots: true };
  return { face: data.cue, ask: t("recallPrompt") };
}

export function ReviewCard({ session, t, audio, busy, error, onBack, onReveal, onGrade, usage, translate }) {
  const { cards, index, mode, revealed } = session;
  const card = useRef(null);
  const heading = useRef(null);
  const answer = useRef(null);
  const field = useRef(null);
  const row = cards[index];
  const data = row.data;
  const typing = mode !== "recall";
  const [typed,setTyped]=useState("");
  const {face, expected, ask, slots, long} = prompt(data, mode, t);
  const right = typing && spelledRight(typed, expected);

  useLayoutEffect(() => {
    (revealed ? answer : typing ? field : heading).current?.focus();
  }, [index, revealed]);
  useGSAP(()=>{
    if(revealed && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      gsap.from(answer.current,{rotateX:-12,opacity:.65,duration:.18,ease:"power2.out",clearProps:"transform,opacity"});
    }
  },{scope:card,dependencies:[revealed],revertOnUpdate:true});

  return <section className="vocab-session mx-auto grid gap-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <a className="ui-link vocab-back" href="#vocabulary" data-back onClick={event => { event.preventDefault(); onBack(); }}>
        <Icon name="arrow" className="rotate-180" />{t("back")}
      </a>
      <span className="ui-muted tabular-nums">{index + 1} / {cards.length}</span>
    </div>
    <progress className="vocab-progress" aria-label={t("title")} value={index} max={cards.length} />
    <article ref={card} className="vocab-card">
      <div className="vocab-card-tools flex flex-wrap items-start justify-between gap-2">
        <p className="vocab-topic">{t(decks.includes(data.deck) ? data.deck : "personal")} <LevelChip level={levelOf(data)} t={t}/></p>
        {(mode === "recall" || mode === "spell" || revealed) && audio(row, mode === "spell" && !revealed)}
      </div>
      <div className="vocab-front">
        {ask && <p>{ask}</p>}
        <h1 ref={heading} tabIndex={-1} data-face className={long ? "vocab-cloze" : ""}
          lang={/[㐀-鿿]/u.test(face) ? "zh-TW" : "en"}>{face}</h1>
      </div>
      {revealed && <div ref={answer} data-answer className="vocab-answer" tabIndex={-1}>
        {typing && <SpellingResult t={t} typed={typed} expected={expected}/>}
        {typing && <h2 lang="en">{data.cue}</h2>}
        <p className="vocab-translation">{data.answer}</p>
        <WordDetails data={data} t={t} usage={usage} translate={translate}/>
      </div>}
    </article>
    <div className="vocab-response">
      {revealed ? <><p className="mb-2">{t("choose")}</p><div className="vocab-ratings grid grid-cols-2 gap-2 sm:grid-cols-4">
        {ratings.map((rating, i) => <button type="button" data-rating={rating} key={rating}
          className={`ui-button ${rating === (typing && !right ? "again" : "good") ? "ui-primary" : ""}`} disabled={busy} onClick={() => onGrade(rating)}>
          <kbd aria-hidden="true">{i + 1}</kbd>{t(rating)}
        </button>)}
      </div></> : typing ? <SpellingForm ref={field} t={t} value={typed} onChange={setTyped} onCheck={onReveal}
        answer={slots ? expected : undefined} hint={slots ? slotsDescription(expected, translate) : undefined}/>
        : <button type="button" className="ui-button ui-primary" data-reveal onClick={onReveal}>
          {t("show")}<kbd aria-hidden="true">Space</kbd>
        </button>}
      {error && <p role="alert" data-review-status className="vocab-error mt-3">{error}</p>}
    </div>
  </section>;
}
