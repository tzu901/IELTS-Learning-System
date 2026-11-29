import {useEffect, useLayoutEffect, useRef, useState} from "react";
import {Icon} from "../../shared/components/Icon.jsx";
import {meaningChoices, shownMeaning} from "./meaning-choices.js";
import {usePronunciation} from "./pronunciation.js";
import {clozeParts} from "./cloze.js";
import {slotsDescription, spelledRight} from "./spelling.js";
import {LevelChip, SpellingForm, SpellingResult} from "./Spelling.jsx";
import {levelOf} from "./vocabulary-data.js";
import {words} from "./vocabulary-copy.js";
import "./vocabulary.css";

const isNew = data => data.vocabNew || !data.due;

// Today's queue as a short modal. Each word takes three steps: choose its meaning from the English, spell the English
// from the meaning, then check. One review is saved per check: both right → Good; either wrong → Again, and the word
// comes back once more at the end.
export function DailyWords({ ui, cards, meanings, deckMeanings = {}, open, onClose }) {
  const dialog = useRef(null);
  const focus = useRef(null);
  const field = useRef(null);
  const voice = usePronunciation(ui.lang);
  const t = key => ui.t(...words[key]);
  const [run, setRun] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // The options are drawn once, when the word comes up, and kept until it is checked.
  const enter = (list, index) => list[index]
    ? { index, step: "choose", options: meaningChoices(list[index].data.answer, meanings, Math.random, deckMeanings[list[index].data.deck]), picked: null, typed: "" }
    : { index, step: "done" };

  useEffect(() => {
    const node = dialog.current;
    if (open && !node.open) {
      setRun({ cards, repeated: [], firstTry: 0, ...enter(cards, 0) });
      setError("");
      node.showModal();
    }
    if (!open && node.open) node.close();
  }, [open]);

  useLayoutEffect(() => {
    if (run) (run.step === "spell" ? field : focus).current?.focus();
  }, [run?.index, run?.step, run?.picked]);

  const row = run?.cards[run.index];
  const data = row?.data;
  // The meaning as every step shows it (no bracketed IPA); the options are in the same form.
  const meaning = data && shownMeaning(data.answer);
  const chosen = run?.picked != null;
  const listen = () => { if (data) void voice.speak(data.cue, voice.providers[0]?.id || "local"); };

  async function check() {
    if (busy) return;
    const right = run.picked === meaning && spelledRight(run.typed, data.cue);
    setBusy(true);
    setError("");
    try {
      const saved = await ui.review(row, right ? "good" : "again", "daily");
      const again = !right && !run.repeated.includes(row.id);
      setRun({ ...run, step: "checked", right, firstTry: run.firstTry + (right && !run.repeated.includes(row.id) ? 1 : 0),
        cards: again ? [...run.cards, saved] : run.cards, repeated: again ? [...run.repeated, row.id] : run.repeated });
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }

  function next() {
    voice.stop();
    setRun({ ...run, ...enter(run.cards, run.index + 1) });
  }

  const unique = run ? new Set(run.cards.map(({ id }) => id)).size : 0;
  const cloze = data && clozeParts(data);
  const mark = option => !chosen ? undefined : option === meaning ? "true" : option === run.picked ? "false" : undefined;
  const listenButton = voice.providers.length > 0 &&
    <button type="button" className="ui-button" data-daily-listen onClick={listen}><Icon name="listening"/>{t("listen")}</button>;

  return <dialog ref={dialog} className="daily-words" data-daily-words aria-labelledby="daily-words-title" onClose={() => { voice.stop(); onClose(); }}>
    <header className="daily-head">
      <h2 id="daily-words-title">{t("dailyTitle")}</h2>
      {run && run.step !== "done" && <span className="daily-count">{run.index + 1} / {run.cards.length}</span>}
      <button type="button" className="ui-icon-button" aria-label={t("close")} data-daily-close onClick={() => dialog.current.close()}>
        <Icon name="close"/>
      </button>
    </header>
    {run && <progress className="vocab-progress" aria-label={t("dailyTitle")} value={run.index} max={run.cards.length}/>}

    {run?.step === "done" ? <div className="daily-step" key="done">
      <p className="daily-big" ref={focus} tabIndex={-1}>{t("dailyDone")}</p>
      <p className="ui-muted">{ui.t(`${unique} ${unique === 1 ? "word" : "words"}, ${run.firstTry} right first time.`,
        `${unique} 個單字，第一次就全對 ${run.firstTry} 個。`)}</p>
      <div className="daily-actions">
        <a className="ui-button" href="#vocabulary" onClick={() => dialog.current.close()}>{t("openBank")}</a>
        <button type="button" className="ui-button ui-primary" onClick={() => dialog.current.close()}>{t("close")}</button>
      </div>
    </div> : data && <div className="daily-step" key={run.index + run.step}>
      <p className="daily-kind">{t(isNew(data) ? "dailyNew" : "dailyReview")}<LevelChip level={levelOf(data)} t={t}/></p>

      {run.step === "choose" && <>
        <p className="daily-word" lang="en" ref={chosen ? null : focus} tabIndex={-1}>{data.cue}</p>
        {data.ipa && <p className="daily-ipa" lang="en">/{data.ipa}/</p>}
        {data.example && <blockquote lang="en">{data.example}</blockquote>}
        <fieldset className="daily-choices">
          <legend>{t("chooseMeaning")}</legend>
          <div className="daily-choice-list">
            {run.options.map(option => <button type="button" key={option} className="ui-button daily-choice" data-daily-choice
              data-correct={mark(option)} disabled={chosen} onClick={() => setRun({ ...run, picked: option })}>
              {option}{mark(option) && <Icon name={mark(option) === "true" ? "check" : "close"}/>}
            </button>)}
          </div>
        </fieldset>
        <p className="daily-choice-result" role="status" data-correct={chosen ? String(run.picked === meaning) : undefined}>
          {chosen && (run.picked === meaning ? <><span aria-hidden="true">✓</span>{t("choiceRight")}</>
            : <>{t("choiceWrong")} <strong>{meaning}</strong></>)}</p>
        <div className="daily-actions">
          {listenButton}
          {chosen && <button type="button" className="ui-button ui-primary" ref={focus} data-daily-spell
            onClick={() => { voice.stop(); setRun({ ...run, step: "spell" }); }}>{t("dailySpell")}<Icon name="arrow"/></button>}
        </div>
      </>}

      {run.step === "spell" && <>
        <p className="ui-muted daily-ask">{t("meaningPrompt")}</p>
        <p className="daily-meaning daily-meaning-large">{meaning}</p>
        {cloze && <blockquote lang="en">{cloze.parts.flatMap((part, index) =>
          index ? [<span key={index} className="daily-blank">____</span>, part] : [part])}</blockquote>}
        <div className="daily-actions daily-spelling">
          <SpellingForm ref={field} t={t} value={run.typed} onChange={typed => setRun({ ...run, typed })} onCheck={check}
            answer={data.cue} hint={slotsDescription(data.cue, ui.t)}/>
        </div>
      </>}

      {run.step === "checked" && <>
        <SpellingResult t={t} typed={run.typed} expected={data.cue}/>
        {run.picked !== meaning && run.cards.slice(run.index + 1).some(({ id }) => id === row.id) &&
          <p className="daily-missed">{t("choiceMissed")}</p>}
        <p className="daily-word" lang="en">{data.cue}</p>
        <p className="daily-meaning">{meaning}</p>
        <div className="daily-actions">
          {listenButton}
          <button type="button" className="ui-button ui-primary" ref={focus} data-daily-next onClick={next}>
            {t("dailyNext")}<Icon name="arrow"/></button>
        </div>
      </>}
      <p className="vocab-audio-status" role="status">{voice.status}</p>
      {error && <p role="alert" className="vocab-error">{error}</p>}
    </div>}
  </dialog>;
}
