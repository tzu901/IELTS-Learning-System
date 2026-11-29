import {useCallback, useEffect, useLayoutEffect, useRef, useState} from "react";
import {buildAttempt, studySeconds} from "./attempt.js";
import {loadPassage, withMedia} from "./bank-data.js";

const clock = seconds => {
  const value = Math.abs(seconds);
  return (seconds < 0 ? "+" : "") + String(Math.floor(value / 60)).padStart(2, "0") + ":" + String(value % 60).padStart(2, "0");
};
const word = /^[\p{L}][\p{L}\p{N} ’'-]{0,79}$/u;
const shorten = text => text.length > 72 ? text.slice(0, 70) + "…" : text;
const filled = value => Array.isArray(value) ? value.some(item => String(item).trim()) : Boolean(String(value ?? "").trim());

/** One answer control per question; letter sets get one control for the whole set. */
function Answer({entry, entries, answers, onAnswer, t, id}) {
  if (entry.type === "set") {
    const members = entries.filter(item => item.set === entry.set);
    if (members[0] !== entry) return null;
    const picked = Array.isArray(answers[entry.set]) ? answers[entry.set] : [];
    const label = members.length > 1 ? `${members[0].label}–${members.at(-1).label}` : entry.label;
    const toggle = value => onAnswer(entry.set, picked.includes(value) ? picked.filter(item => item !== value) : [...picked, value]);
    return <div className="rb-answer" role="group" aria-label={`Questions ${label}`}>
      <span className="rb-num">{label}</span>
      <div className="rb-pills">{entry.options.map((option, i) => <button key={option.value} id={i ? undefined : id} type="button" className="rb-pill"
        aria-pressed={picked.includes(option.value)} disabled={!picked.includes(option.value) && picked.length >= entry.pick}
        onClick={() => toggle(option.value)}>{option.value}</button>)}</div>
      <small className="ui-muted">{t(`Choose ${entry.pick}`, `選 ${entry.pick} 個`)}</small>
    </div>;
  }
  if (entry.blanks) {
    const boxes = Array.from({length: entry.blanks}, (_, i) => (answers[entry.qid] || [])[i] || "");
    return <div className="rb-answer" role="group" aria-label={`Question ${entry.label}`}><span className="rb-num">{entry.label}</span>
      {boxes.map((box, i) => <input key={i} id={i ? undefined : id} className="ui-field" value={box} maxLength={80} autoComplete="off" spellCheck={false}
        aria-label={`Question ${entry.label}, blank ${i + 1}`} onChange={event => onAnswer(entry.qid, boxes.map((item, j) => j === i ? event.target.value : item))}/>)}
    </div>;
  }
  const value = answers[entry.qid] || "";
  if (entry.type === "text") return <label className="rb-answer"><span className="rb-num">{entry.label}</span>
    <input id={id} className="ui-field" value={value} maxLength={120} autoComplete="off" spellCheck={false} onChange={event => onAnswer(entry.qid, event.target.value)}/></label>;
  if (entry.options.length <= 5) return <div className="rb-answer" role="group" aria-label={`Question ${entry.label}`}>
    <span className="rb-num">{entry.label}</span>
    <div className="rb-pills">{entry.options.map((option, i) => <button key={option.value} id={i ? undefined : id} type="button" className="rb-pill"
      aria-pressed={value === option.value} onClick={() => onAnswer(entry.qid, value === option.value ? "" : option.value)}>{option.value}</button>)}</div>
  </div>;
  return <label className="rb-answer"><span className="rb-num">{entry.label}</span>
    <select id={id} className="ui-field" value={value} onChange={event => onAnswer(entry.qid, event.target.value)}>
      <option value="">—</option>
      {entry.options.map(option => <option key={option.value} value={option.value}>{option.label ? `${option.value} · ${shorten(option.label)}` : option.value}</option>)}
    </select></label>;
}

export function Runner({ui, draft, onChange, onClose}) {
  const {t} = ui;
  const [loaded, setLoaded] = useState(null);
  const [failed, setFailed] = useState("");
  const [active, setActive] = useState(() => Math.min(draft.active || 0, draft.passages.length - 1));
  const [now, setNow] = useState(Date.now);
  const [busy, setBusy] = useState(false);
  const [capture, setCapture] = useState(null);
  const latest = useRef(draft);
  const sending = useRef(false);
  const autoFailed = useRef(false);
  const page = useRef(null);
  latest.current = draft;
  const ids = draft.passages.join(",");

  useEffect(() => {
    let live = true;
    Promise.all(ids.split(",").map(loadPassage)).then(rows => live && setLoaded(rows), error => live && setFailed(error.message));
    return () => { live = false; };
  }, [ids]);
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, []);

  const submit = useCallback(async (automatic = false) => {
    if (sending.current || !loaded) return;
    sending.current = true;
    setBusy(true);
    const current = latest.current;
    const data = buildAttempt(current, loaded, ui.records, Date.now());
    try {
      await ui.save("attempt", data, current.id);
      await ui.logStudy("Reading", studySeconds(data.elapsed, data.limit), "drill-" + current.id, true);
      onClose(current.id);
    } catch (error) {
      // After a failed automatic submit, wait for the learner to press Submit again.
      autoFailed.current ||= automatic;
      sending.current = false;
      setBusy(false);
      ui.message(error.message, true);
    }
  }, [loaded, ui, onClose]);

  const remaining = draft.limit - Math.floor((now - draft.start) / 1000);
  useEffect(() => { if (draft.set && remaining <= 0 && loaded && !autoFailed.current) submit(true); }, [draft.set, remaining, loaded, submit]);

  const passage = loaded?.[active];
  const answers = (passage && draft.answers[passage.id]) || {};
  const answer = useCallback((key, value) => {
    const current = latest.current, id = loaded[active].id;
    onChange({...current, answers: {...current.answers, [id]: {...current.answers[id], [key]: value}}});
  }, [loaded, active, onChange]);

  // Mark answered gaps in the passage and questions.
  useLayoutEffect(() => {
    if (!passage || !page.current) return;
    const shown = new Map(passage.sheet.map(entry => [entry.label, filled(answers[entry.type === "set" ? entry.set : entry.qid])]));
    for (const gap of page.current.querySelectorAll("[data-gap]")) gap.toggleAttribute("data-answered", Boolean(shown.get(gap.dataset.gap)));
  });

  useEffect(() => {
    if (!passage) return;
    const select = () => {
      const selection = window.getSelection(), body = page.current?.querySelector(".rb-passage");
      if (!selection || selection.isCollapsed || !selection.rangeCount || !body?.contains(selection.anchorNode)) return;
      const cue = selection.toString().trim();
      if (!word.test(cue)) return;
      const node = selection.anchorNode.nodeType === Node.ELEMENT_NODE ? selection.anchorNode : selection.anchorNode.parentElement;
      const text = (node.closest("p, li, td, div") || body).textContent.replace(/\s+/g, " ").trim();
      const example = [...new Intl.Segmenter("en", {granularity: "sentence"}).segment(text)].map(part => part.segment.trim()).find(sentence => sentence.includes(cue)) || cue;
      setCapture({cue, example, source: "Atlas · " + passage.title});
    };
    document.addEventListener("selectionchange", select);
    return () => document.removeEventListener("selectionchange", select);
  }, [passage]);

  function focusGap(event) {
    const gap = event.target.closest?.("[data-gap]");
    const entry = gap && passage.sheet.find(item => item.label === gap.dataset.gap);
    if (!entry) return;
    const target = document.getElementById(`rb-${passage.id}-${entry.type === "set" ? entry.set : entry.qid}`);
    target?.scrollIntoView({block: "center", behavior: "smooth"});
    target?.focus({preventScroll: true});
  }
  function finish() {
    const open = loaded.reduce((sum, row) => sum + row.sheet.filter(entry => {
      const given = draft.answers[row.id] || {};
      return !filled(given[entry.type === "set" ? entry.set : entry.qid]);
    }).length, 0);
    if (open && !window.confirm(t(`${open} questions are unanswered. Submit anyway?`, `還有 ${open} 題沒作答，確定交卷？`))) return;
    submit();
  }
  function keepWord() {
    const words = draft.words || [];
    if (!words.some(item => item.cue.toLowerCase() === capture.cue.toLowerCase())) onChange({...draft, words: [...words, capture]});
    setCapture(null);
  }
  function show(i) {
    setActive(i);
    onChange({...latest.current, active: i});
  }
  function discard() {
    if (window.confirm(t("Discard this attempt?", "放棄這次作答？"))) onClose(null);
  }

  if (failed) return <section className="ui-panel" role="alert"><p>{failed}</p><button type="button" className="ui-button" onClick={() => onClose(null)}>{t("Back", "返回")}</button></section>;
  if (!loaded) return <p className="ui-muted">{t("Opening the passage…", "正在開啟文章…")}</p>;
  return <div className="rb-session" ref={page}>
    <div className="rb-bar">
      <div className="rb-bar-title">
        <small className="ui-muted">{draft.set ? t("Full reading test · 40 questions", "整份閱讀套題 · 40 題") : `${passage.category} · ${t("20 minutes", "20 分鐘")}`}</small>
        <strong lang="en">{passage.title}</strong>
      </div>
      {draft.set && <div className="ui-tabs" role="group" aria-label={t("Passage", "篇章")}>
        {loaded.map((row, i) => <button key={row.id} type="button" aria-pressed={active === i} onClick={() => show(i)}>{row.category}</button>)}
      </div>}
      <span className="rb-clock" role="timer" data-over={remaining < 0} aria-label={t("Time left", "剩餘時間")}>{clock(remaining)}</span>
      {capture && <button type="button" className="ui-button" onClick={keepWord}>{t(`Keep “${capture.cue}” for later`, `收下「${capture.cue}」，交卷後加入單字庫`)}</button>}
      {!capture && draft.words?.length > 0 && <span className="ui-muted rb-kept">{t(`${draft.words.length} words kept`, `已收 ${draft.words.length} 個字`)}</span>}
      <button type="button" className="ui-button" onClick={discard} disabled={busy}>{t("Discard", "放棄")}</button>
      <button type="button" className="ui-button ui-primary" onClick={finish} disabled={busy}>{t("Submit", "交卷")}</button>
    </div>
    <div className="rb-split" onClick={focusGap}>
      <article className="rb-passage rb-content" lang="en" dangerouslySetInnerHTML={{__html: withMedia(passage.passage)}}/>
      <section className="rb-questions rb-content" lang="en" aria-label={t("Questions", "題目")}>
        {passage.groups.map((group, i) => <div key={i} className="rb-group">
          <div dangerouslySetInnerHTML={{__html: withMedia(group.html)}}/>
          <div className="rb-answers">
            {passage.sheet.filter(entry => group.questions.includes(entry.qid)).map(entry =>
              <Answer key={entry.qid} entry={entry} entries={passage.sheet} answers={answers} onAnswer={answer} t={t}
                id={`rb-${passage.id}-${entry.type === "set" ? entry.set : entry.qid}`}/>)}
          </div>
        </div>)}
      </section>
    </div>
  </div>;
}
