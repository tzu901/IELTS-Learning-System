import {useEffect, useLayoutEffect, useMemo, useRef, useState} from "react";
import {dateText, vocabularyKey, vocabularyQueue} from "../../shared/model.mjs";
import {Icon} from "../../shared/components/Icon.jsx";
import {googleTranslateUrl, usePronunciation} from "./pronunciation.js";
import {activeVocabularyUsage, atLevel, atlasNoticesUrl, buildStudyBank, ecdictNoticesUrl, levelOf, maxNewVocabulary, newVocabularyLimit,
  useAtlasVocabulary, useEcdictVocabulary, vocabularyInTopic, vocabularyLevel, wordLevels} from "./vocabulary-data.js";
import {LevelChip} from "./Spelling.jsx";
import {decks, ratings, words} from "./vocabulary-copy.js";
import {ReviewCard} from "./ReviewCard.jsx";
import {WordDetails} from "./WordDetails.jsx";
import {WordDialog} from "./WordDialog.jsx";
import "./vocabulary.css";

const bankViews = ["allWords", "recognized", "used"];
const pageSize = 8;

export function Vocabulary({ ui }) {
  const [deck, setDeck] = useState("");
  const [mode, setMode] = useState("recall");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(pageSize);
  const [session, setSession] = useState(null);
  const [editor, setEditor] = useState(()=>ui.wordDraft?{row:null,prefill:ui.wordDraft}:null);
  const [bankView,setBankView]=useState("allWords");
  const [reviewError, setReviewError] = useState("");
  const [busy, setBusy] = useState(false);
  const [spokenId, setSpokenId] = useState(null);
  const grading = useRef(null);
  const homeFocus = useRef(false);
  const firstNewWord = useRef(null);
  const addButton = useRef(null);
  const startButton = useRef(null);
  const bankRows = useRef(null);
  const completion = useRef(null);
  const voice = usePronunciation(ui.lang);
  const t = key => ui.t(...words[key]);
  const day = ui.today();
  const atlasEnabled=Boolean(ui.prefs.vocabAtlas);
  const atlas=useAtlasVocabulary(atlasEnabled);
  const ecdictEnabled=Boolean(ui.prefs.vocabEcdict);
  const ecdict=useEcdictVocabulary(ecdictEnabled);
  const newLimit=newVocabularyLimit(ui.prefs.vocabNewLimit);
  const bank=useMemo(()=>buildStudyBank(ui.records,atlas.rows,ecdict.rows),[ui.records,ui.generation,atlas.rows,ecdict.rows]);
  const usage=useMemo(()=>activeVocabularyUsage(ui.records,bank),[ui.records,ui.generation,bank]);
  const level=vocabularyLevel(ui.prefs.vocabLevel);
  const summary=vocabularyQueue(atLevel(bank,level),day,deck,newLimit);
  const complete = session?.index === session?.cards.length && Boolean(session);
  const needle = vocabularyKey(query);
  const searchResults = bank.filter(({ data }) => vocabularyInTopic(data,deck) && (!level || levelOf(data)===level) &&
    (bankView==="allWords" || (bankView==="recognized"?["good","easy","known"].includes(data.rating):usage.has(vocabularyKey(data.cue)))) &&
    (!needle || [data.cue, data.answer, data.meaning, data.example, data.phrase].some(value => vocabularyKey(value).includes(needle))));
  const google=voice.providers.find(({id})=>id==="google-browser") || voice.providers.find(({id})=>id==="google-cloud");
  const hasVoice=voice.providers.length>0;
  useEffect(()=>{if(ui.wordDraft)ui.clearWordDraft();},[]);

  function dueLabel(data) {
    if (data.vocabNew || !data.due) return t("newLabel");
    if (data.due <= day) return t("today");
    return dateText(data.due,ui.lang,{month:"short",day:"numeric"});
  }

  async function chooseLevel(value) {
    try { await ui.save("settings",{...ui.prefs,vocabLevel:vocabularyLevel(Number(value))},"preferences"); }
    catch(error){ui.message(error.message,true);}
    setLimit(pageSize);
  }

  function stopAudio() {
    voice.stop();
    setSpokenId(null);
  }

  function play(row, source) {
    setSpokenId(row.id);
    void voice.speak(row.data.cue, source === "google" ? google?.id || "google-cloud" : "local");
  }

  function audio(row,hiddenTerm=false) {
    return <div className="vocab-audio" role="group" aria-label={t("pronunciation")}>
      <div className="flex flex-wrap gap-1.5">
        <button className="ui-button" type="button" data-say="local" onClick={() => play(row, "local")}>{t("local")}</button>
        {google && <button className="ui-button" type="button" data-say="google" onClick={() => play(row, "google")}>{t("google")}</button>}
        {!hiddenTerm && (!google || (spokenId===row.id && voice.googleFailed)) &&
          <a className="ui-button" href={googleTranslateUrl(row.data.cue)} data-google-link target="_blank" rel="noreferrer">{t("googleTranslate")} ↗</a>}
      </div>
      <p className="vocab-audio-status" role="status">{spokenId === row.id ? voice.status : ""}</p>
    </div>;
  }

  function start() {
    if (!summary.cards.length || (mode==="spell" && !hasVoice)) return;
    stopAudio();
    setSession({ cards: summary.cards, index: 0, mode, revealed: false, repeated:[] });
  }

  function back() {
    stopAudio();
    grading.current = null;
    setBusy(false);
    setReviewError("");
    homeFocus.current = true;
    setSession(null);
  }

  function reveal() {
    setSession(current => current && { ...current, revealed: true });
  }

  async function grade(rating) {
    if (!session?.revealed || grading.current) return;
    grading.current = session;
    setBusy(true);
    setReviewError("");
    const row = session.cards[session.index];
    try {
      const saved=await ui.review(row,rating,session.mode);
      if (grading.current !== session) return;
      stopAudio();
      const retry=rating==="again" && !session.repeated.includes(row.id);
      setSession({ ...session, index:session.index+1,revealed:false,
        cards:retry?[...session.cards,saved]:session.cards,
        repeated:retry?[...session.repeated,row.id]:session.repeated });
    } catch (error) {
      if (grading.current === session) setReviewError(error.message);
    } finally {
      if (grading.current === session) {
        grading.current = null;
        setBusy(false);
      }
    }
  }

  useEffect(() => {
    if (!session || complete) return;
    function shortcut(event) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.repeat ||
          !(event.target instanceof Element) || event.target.closest("input, textarea, select, [contenteditable]")) return;
      const rating = ratings[Number(event.key) - 1];
      if (session.revealed && rating) {
        event.preventDefault();
        void grade(rating);
      } else if (!session.revealed && session.mode==="recall" && event.code === "Space" && !event.target.closest("button, a")) {
        event.preventDefault();
        reveal();
      }
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  });

  useLayoutEffect(() => {
    if (complete) completion.current?.focus({ preventScroll: true });
    if (!session && homeFocus.current) {
      (startButton.current?.disabled ? addButton : startButton).current?.focus();
      homeFocus.current = false;
    }
  }, [complete, session]);

  useLayoutEffect(() => {
    if (firstNewWord.current !== null) {
      bankRows.current?.querySelectorAll("summary")[firstNewWord.current]?.focus();
      firstNewWord.current = null;
    }
  }, [limit]);

  if (complete) return <section className="ui-panel vocab-finished">
    <h1 className="ui-heading" tabIndex={-1} ref={completion}>{t("result")}</h1>
    <p className="ui-muted">{ui.t(`${session.cards.length} ${session.cards.length === 1 ? "card" : "cards"} reviewed`, `已複習 ${session.cards.length} 張卡片`)}</p>
    <div className="mt-5 flex flex-wrap gap-2">
      {summary.cards.length > 0 && <button className="ui-button ui-primary" type="button" data-next-session onClick={start}>{t("next")}</button>}
      <button className={`ui-button ${summary.cards.length ? "" : "ui-primary"}`} type="button" data-close-session onClick={back}>{t("back")}</button>
    </div>
  </section>;

  if (session) return <ReviewCard key={session.index} session={session} t={t} audio={audio} busy={busy} error={reviewError}
    translate={ui.t} usage={usage.get(vocabularyKey(session.cards[session.index].data.cue))}
    onBack={back} onReveal={reveal} onGrade={grade} />;

  return <div className="vocab-page grid gap-5 sm:gap-6">
    <header className="vocab-head flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="ui-heading">{t("title")}</h1>
      </div>
      <button ref={addButton} className="ui-button" type="button" data-add onClick={() => setEditor({ row: null })}>
        <span aria-hidden="true" className="text-lg leading-none">+</span>{t("add")}
      </button>
    </header>

    <section className="vocab-feature" aria-labelledby="vocab-practice-heading">
      <div className="vocab-setup grid content-start justify-items-start gap-4">
        <div>
          <h2 id="vocab-practice-heading">{t("todayPractice")}</h2>
          <p className="ui-muted">{summary.cards.length
            ? ui.t(`${summary.cards.length} ${summary.cards.length === 1 ? "card" : "cards"} in this session`, `本輪可練習 ${summary.cards.length} 張卡片`)
            : t("noQueue")}</p>
          <dl className="vocab-stats">
            {[["due", summary.due], ["fresh", summary.newCount], ["bankCount", summary.total]].map(([label, count]) =>
              <div key={label}><dt>{t(label)}</dt><dd data-count={label}>{count}</dd></div>)}
          </dl>
        </div>
        <div className="vocab-options grid w-full grid-cols-1 gap-3 min-[620px]:grid-cols-3">
          <label className="grid min-w-0 gap-1.5">{t("topic")}
            <select className="ui-field" data-topic value={deck} onChange={event => { setDeck(event.target.value); setLimit(pageSize); stopAudio(); }}>
              <option value="">{t("all")}</option>
              {decks.filter(key=>(key!=="atlas"||atlasEnabled)&&(key!=="ecdict"||ecdictEnabled)).map(key => <option value={key} key={key}>{t(key)}</option>)}
            </select>
          </label>
          <label className="grid min-w-0 gap-1.5">{t("level")}
            <select className="ui-field" data-level-filter value={level} title={t("levelNote")} onChange={event => chooseLevel(event.target.value)}>
              <option value={0}>{t("allLevels")}</option>
              {wordLevels.map(value => <option value={value} key={value}>{t("level"+value)}</option>)}
            </select>
          </label>
          <label className="grid min-w-0 gap-1.5">{t("mode")}
            <select className="ui-field" data-mode value={mode} onChange={event => setMode(event.target.value)}>
              <option value="recall">{t("recall")}</option>
              <option value="meaning">{t("meaning")}</option>
              <option value="cloze">{t("cloze")}</option>
              <option value="spell" disabled={!hasVoice}>{t("spell")}</option>
            </select>
          </label>
        </div>
        <p className="vocab-level-note">{t("levelNote")}</p>
        <button ref={startButton} type="button" className="ui-button ui-primary" data-study disabled={!summary.cards.length || (mode==="spell" && !hasVoice)} onClick={start}>
          {t("study")}<Icon name="arrow" />
        </button>
      </div>
    </section>
    <details className="vocab-settings">
      <summary>{ui.t("Vocabulary settings","單字設定")}</summary>
      <form className="mt-3 flex flex-wrap items-end gap-3" onSubmit={async event=>{
        event.preventDefault();
        const data=new FormData(event.currentTarget);
        try {
          const enabled=data.has("atlas"),ecdictOn=data.has("ecdict");
          await ui.save("settings",{...ui.prefs,vocabAtlas:enabled,vocabEcdict:ecdictOn,vocabNewLimit:newVocabularyLimit(Number(data.get("limit")))},"preferences");
          if(!enabled && deck==="atlas" || !ecdictOn && deck==="ecdict")setDeck("");
          ui.message(t("saved"));
        } catch(error){ui.message(error.message,true);}
      }}>
        <label className="grid gap-1">{t("dailyLimit")}<input className="ui-field w-28" name="limit" data-new-limit type="number" min="0" max={maxNewVocabulary} defaultValue={newLimit} required/></label>
        <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="atlas" data-atlas-toggle defaultChecked={atlasEnabled}/>{t("enableAtlas")}</label>
        <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="ecdict" data-ecdict-toggle defaultChecked={ecdictEnabled}/>{t("enableEcdict")}</label>
        <button className="ui-button">{ui.t("Save settings","儲存設定")}</button>
        <a className="ui-link text-sm" href={atlasNoticesUrl} target="_blank" rel="noreferrer">{t("atlasSource")}</a>
        <a className="ui-link text-sm" href={ecdictNoticesUrl} target="_blank" rel="noreferrer">{t("ecdictSource")}</a>
      </form>
      {(atlas.loading || atlas.error) && <p className="ui-muted mt-2" role="status">{t(atlas.error?"atlasError":"atlasLoading")}</p>}
      {(ecdict.loading || ecdict.error) && <p className="ui-muted mt-2" role="status">{t(ecdict.error?"ecdictError":"ecdictLoading")}</p>}
    </details>

    <section className="ui-panel vocab-library" aria-labelledby="vocab-bank-heading">
      <div className="vocab-library-head flex flex-wrap items-center justify-between gap-3">
        <h2 id="vocab-bank-heading">{t("bank")}</h2>
        <div className="ui-tabs" role="group" aria-label={t("bankView")}>
          {bankViews.map(view=><button key={view} type="button"
            aria-pressed={bankView===view} data-bank-view={view} onClick={()=>{setBankView(view);setLimit(pageSize);}}>{t(view)}</button>)}
        </div>
        <label className="vocab-search"><span className="sr-only">{t("search")}</span>
          <input className="ui-field" type="search" data-search placeholder={t("placeholder")} value={query}
            onChange={event => { setQuery(event.target.value); setLimit(pageSize); stopAudio(); }} />
        </label>
      </div>
      <div ref={bankRows} data-words>
        {searchResults.slice(0, limit).map(row => <details className="word-entry" key={row.id}>
          <summary>
            <span className="vocab-word"><strong lang="en">{row.data.cue}</strong> {row.data.type && <small lang="en">{row.data.type}</small>} <LevelChip level={levelOf(row.data)} t={t}/></span>
            <span className="word-meaning">{row.data.answer}</span>
            <span className="vocab-due" title={t("nextDue")}>{dueLabel(row.data)}<span aria-hidden="true" /></span>
          </summary>
          <div className="word-detail grid gap-3">
            <WordDetails data={row.data} t={t} translate={ui.t} usage={usage.get(vocabularyKey(row.data.cue))}/>
            <div className="flex flex-wrap items-start gap-2">
              {audio(row)}
              {!row.data.starter && <button className="ui-button" type="button" data-edit={row.id}
                onClick={() => setEditor({ row })}>{t("edit")}</button>}
            </div>
          </div>
        </details>)}
        {!searchResults.length && <p className="ui-muted py-5">{t("empty")}</p>}
      </div>
      {searchResults.length > limit && <button className="ui-button mt-4" type="button" onClick={() => {
        firstNewWord.current = limit;
        setLimit(limit + pageSize);
      }}>{t("more")}</button>}
    </section>

    {editor && <WordDialog row={editor.row} prefill={editor.prefill} bank={bank} t={t} save={ui.save} onClose={() => setEditor(null)} onSaved={row => {
      if (!row && deck) { setDeck("personal"); setQuery(""); setLimit(pageSize); }
      ui.message(t("saved"));
      addButton.current?.focus();
    }} />}
  </div>;
}
