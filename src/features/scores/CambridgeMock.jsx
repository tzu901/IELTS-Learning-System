import {useCallback, useEffect, useRef, useState} from "react";
import {addDays, estimateBand} from "../../shared/model.mjs";
import {en} from "../../legacy/practice-en.js";
import {zh} from "../../legacy/practice-zh.js";
import {studySeconds} from "../reading-bank/attempt.js";
import {cambridgeSource, isRepeat, keyId, markForty, remarkAttempts, splitPaste} from "./cambridge.js";
import "./cambridge.css";

const runKey = "cambridge-mock-v1";
const blank = () => Array.from({length: 40}, () => "");
const limits = {Listening: 1800, Reading: 3600};
const causes = {Listening: [7, 8, 9, 10, 11, 1, 0, 6], Reading: [0, 1, 2, 3, 4, 5, 6, 7]};
const clock = seconds => (seconds < 0 ? "+" : "") + [Math.floor(Math.abs(seconds) / 60), Math.abs(seconds) % 60].map(n => String(n).padStart(2, "0")).join(":");
const byName = (a, b) => a.name.localeCompare(b.name, undefined, {numeric: true});

function readRun() {
  try {
    const value = JSON.parse(sessionStorage.getItem(runKey));
    if (value && limits[value.skill] && Array.isArray(value.answers) && value.answers.length === 40) return value;
  } catch { /* Without storage the run cannot resume after a reload. */ }
  return null;
}
function writeRun(run) {
  try {
    if (run) sessionStorage.setItem(runKey, JSON.stringify(run));
    else sessionStorage.removeItem(runKey);
  } catch { /* The run keeps working in memory. */ }
}

function Sheet({values, onChange, disabled, label}) {
  function paste(event, start) {
    const lines = splitPaste(event.clipboardData.getData("text"));
    if (lines.length < 2) return;
    event.preventDefault();
    onChange(values.map((value, i) => i >= start && i - start < lines.length ? lines[i - start] : value));
  }
  return <div className="cam-sheet" role="group" aria-label={label}>
    {values.map((value, i) => <label key={i} className="cam-cell"><span>{i + 1}</span>
      <input className="ui-field" lang="en" value={value} disabled={disabled} maxLength={80} autoComplete="off" spellCheck={false}
        onPaste={event => paste(event, i)} onChange={event => onChange(values.map((item, j) => j === i ? event.target.value : item))}/></label>)}
  </div>;
}

function Materials({ui, run, onPlayed}) {
  const {t} = ui;
  const [files, setFiles] = useState([]);
  const [pdf, setPdf] = useState("");
  const [index, setIndex] = useState(-1);
  const player = useRef(null);
  const url = useRef("");
  useEffect(() => () => { URL.revokeObjectURL(url.current); if (pdf) URL.revokeObjectURL(pdf); }, [pdf]);
  function play(i) {
    URL.revokeObjectURL(url.current);
    if (i >= files.length) { setIndex(-1); return; }
    url.current = URL.createObjectURL(files[i]);
    setIndex(i);
    player.current.src = url.current;
    player.current.play().catch(error => ui.message(error.message, true));
  }
  if (run.skill === "Reading") return <div className="cam-materials">
    <label className="ui-button">{t("Choose your PDF", "選擇你的 PDF")}
      <input className="cam-file" type="file" accept="application/pdf,.pdf" onChange={event => {
        const file = event.target.files[0];
        if (file) setPdf(current => { if (current) URL.revokeObjectURL(current); return URL.createObjectURL(file); });
      }}/></label>
    {pdf && <a className="ui-link" href={pdf} target="_blank" rel="noopener noreferrer">{t("Open the test", "開啟試題")} ↗</a>}
  </div>;
  return <div className="cam-materials">
    {!run.played && <label className="ui-button">{t("Choose audio files", "選擇音檔")}
      <input className="cam-file" type="file" accept="audio/*" multiple onChange={event => setFiles([...event.target.files].sort(byName))}/></label>}
    {files.length > 0 && !run.played && <button type="button" className="ui-button ui-primary" onClick={() => { onPlayed(); play(0); }}>
      {t(`Play ${files.length} file${files.length > 1 ? "s" : ""} once`, `播放 ${files.length} 個音檔（只能一次）`)}</button>}
    {run.played && <span className="ui-muted">{index >= 0 ? t(`Playing ${index + 1} of ${files.length}`, `播放中 ${index + 1}/${files.length}`) : t("Recording played", "錄音已播放")}</span>}
    <audio ref={player} onEnded={() => play(index + 1)} hidden/>
  </div>;
}

function Mistake({ui, attempt, n, keyValue}) {
  const {t} = ui;
  const {data} = attempt;
  const id = `${attempt.id}-q${n}`;
  const [cause, setCause] = useState("");
  const [open, setOpen] = useState(false);
  if (ui.records.some(row => row.id === id)) return <small className="ui-muted">{t("Saved", "已存")}</small>;
  if (!open) return <button type="button" className="cam-link" onClick={() => setOpen(true)}>{t("Save to mistakes", "存進錯題本")}</button>;
  async function save(event) {
    event.preventDefault();
    try {
      await ui.save("error", {skill: data.skill, cue: `${data.source} · Q${n}`, answer: keyValue, cause: en.causeLabels[Number(cause)],
        due: addDays(ui.today(), 1), interval: 1, source: data.source, learnerAnswer: data.answers[n - 1], attemptId: attempt.id}, id);
    } catch (error) { ui.message(error.message, true); }
  }
  return <form className="cam-mistake" onSubmit={save}>
    <select className="ui-field" required value={cause} onChange={event => setCause(event.target.value)} aria-label={t("Cause", "錯因")}>
      <option value="">{t("Cause", "錯因")}</option>
      {causes[data.skill].map(i => <option key={i} value={i}>{t(en.causeLabels[i], zh.causeLabels[i])}</option>)}
    </select>
    <button className="ui-button">{t("Save", "儲存")}</button>
  </form>;
}

export function CambridgeMock({ui, onFill}) {
  const {t} = ui;
  const [run, setRun] = useState(readRun);
  const [book, setBook] = useState(() => run?.book || 16);
  const [test, setTest] = useState(() => run?.test || 1);
  const [view, setView] = useState(null);
  const [draftKey, setDraftKey] = useState(blank);
  const [now, setNow] = useState(Date.now);
  const busy = useRef(false);
  const skillName = skill => skill === "Listening" ? t("Listening", "聽力") : t("Reading", "閱讀");
  const keyFor = (b, n, skill) => ui.records.find(row => row.id === keyId(b, n, skill))?.data.answers;
  const attempts = ui.records.filter(row => row.kind === "attempt" && row.data.bank === "cambridge");

  const update = useCallback(next => { writeRun(next); setRun(next); }, []);
  useEffect(() => {
    if (!run || run.ended) return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [run]);

  const record = useCallback(async (current, key) => {
    if (busy.current) return;
    busy.current = true;
    const marks = markForty(key, current.answers);
    const correct = marks.reduce((sum, mark) => sum + mark, 0);
    const elapsed = Math.max(0, Math.floor((current.ended - current.start) / 1000));
    const repeat = isRepeat(attempts, current);
    try {
      await ui.save("attempt", {skill: current.skill, bank: "cambridge", book: current.book, test: current.test,
        source: cambridgeSource(current.book, current.test, current.skill), correct, total: 40, marks, answers: current.answers,
        elapsed, limit: current.limit, expired: elapsed >= current.limit, mode: repeat ? "repeat" : "first", conditions: "exam"}, current.id);
      await ui.logStudy(current.skill, studySeconds(elapsed, current.limit), "drill-" + current.id, true);
      update(null);
      setView({result: current.id});
    } catch (error) {
      ui.message(error.message, true);
      setDraftKey([...key]);
      setView({key: true});
    } finally {
      busy.current = false;
    }
  }, [attempts, ui, update]);

  const submit = useCallback(current => {
    const ended = current.skill === "Reading" ? Math.min(Date.now(), current.start + current.limit * 1000) : Date.now();
    const done = {...current, ended};
    update(done);
    const key = keyFor(done.book, done.test, done.skill);
    if (key) { setView({pending: true}); record(done, key); }
    else { setDraftKey(blank()); setView({key: true}); }
  // keyFor reads the latest records through ui.
  }, [update, record, ui.records]); // eslint-disable-line react-hooks/exhaustive-deps

  const remaining = run && !run.ended ? run.limit - Math.floor(Math.max(0, now - run.start) / 1000) : 0;
  useEffect(() => { if (run && !run.ended && run.skill === "Reading" && remaining <= 0) submit(run); }, [run, remaining, submit]);
  useEffect(() => { if (run?.ended && !view) { setDraftKey(keyFor(run.book, run.test, run.skill) || blank()); setView({key: true}); } },
    [run, view]); // eslint-disable-line react-hooks/exhaustive-deps

  function start(skill) {
    const valid = Number.isInteger(book) && book >= 1 && book <= 99;
    if (!valid) { ui.message(t("Enter a book number from 1 to 99.", "請輸入 1 到 99 的冊數。"), true); return; }
    setView(null);
    update({id: crypto.randomUUID(), book, test, skill, start: Date.now(), limit: limits[skill], answers: blank(), played: false});
  }
  async function saveKey(event) {
    event.preventDefault();
    const target = run?.ended ? run : view.attempt?.data;
    if (draftKey.some(item => !item.trim())) { ui.message(t("Fill in all 40 answers from your book.", "請把書上 40 題的答案都填上。"), true); return; }
    const answers = draftKey.map(item => item.trim());
    try {
      await ui.save("answer_key", {book: target.book, test: target.test, skill: target.skill, answers}, keyId(target.book, target.test, target.skill));
      for (const row of remarkAttempts(attempts, target, answers)) await ui.save("attempt", row.data, row.id);
      if (run?.ended) await record(run, answers);
      else setView({result: view.attempt.id});
    } catch (error) { ui.message(error.message, true); }
  }

  if (run && !run.ended) return <section className="ui-panel management-panel cam-panel">
    <div className="cam-bar">
      <div className="cam-title"><small className="ui-muted">{cambridgeSource(run.book, run.test)}</small><strong>{skillName(run.skill)} · 40</strong></div>
      <span className="cam-clock" role="timer" data-over={remaining < 0}>{clock(remaining)}</span>
      <button type="button" className="ui-button" onClick={() => window.confirm(t("Discard this attempt?", "放棄這次作答？")) && update(null)}>{t("Discard", "放棄")}</button>
      <button type="button" className="ui-button ui-primary" onClick={() => submit(run)}>{t("Submit", "交卷")}</button>
    </div>
    <Materials ui={ui} run={run} onPlayed={() => update({...run, played: true})}/>
    <Sheet values={run.answers} label={t("Answer sheet", "答案卡")} onChange={answers => update({...run, answers})}/>
  </section>;

  if (view?.pending) return <section className="ui-panel management-panel cam-panel"><p className="ui-muted">{t("Marking…", "判分中…")}</p></section>;

  if (view?.key) {
    const target = run?.ended ? run : view.attempt?.data;
    return <section className="ui-panel management-panel cam-panel">
      <h2>{t("Answer key", "輸入答案")} · {cambridgeSource(target.book, target.test, skillName(target.skill))}</h2>
      <p className="ui-muted">{t("Copy the 40 answers from your own book once. Use / between accepted answers, brackets for optional words, and the same B&D in both cells of an either-order pair. You can paste one answer per line.",
        "從你自己的書上抄一次 40 題答案。可接受的答案用 / 分開，可省略的字用括號；順序不拘的兩題，兩格都填 B&D。可以一次貼上每行一個答案。")}</p>
      <form onSubmit={saveKey} className="cam-key">
        <Sheet values={draftKey} label={t("Answer key", "答案")} onChange={setDraftKey}/>
        <div className="cam-actions">
          <button className="ui-button ui-primary">{t("Save and mark", "儲存並判分")}</button>
          {!run?.ended && <button type="button" className="ui-button" onClick={() => setView({result: view.attempt.id})}>{t("Cancel", "取消")}</button>}
        </div>
      </form>
    </section>;
  }

  const shown = view?.result && attempts.find(row => row.id === view.result);
  if (shown) {
    const {data} = shown, key = keyFor(data.book, data.test, data.skill) || [];
    const marks = key.length ? markForty(key, data.answers) : data.marks;
    const correct = marks.reduce((sum, mark) => sum + mark, 0), band = estimateBand(data.skill, correct, 40);
    return <section className="ui-panel management-panel cam-panel">
      <p className="ui-muted">{data.source} · {t(data.mode === "repeat" ? "Repeat" : "First attempt", data.mode === "repeat" ? "重做" : "第一次")}</p>
      <h2 className="cam-score">{correct} / 40 <small>{t("Estimated band", "估計 Band")} {band}</small></h2>
      <div className="cam-actions">
        <button type="button" className="ui-button ui-primary" onClick={() => onFill({source: cambridgeSource(data.book, data.test), skill: data.skill, count: correct, mode: data.mode})}>
          {t("Use in the score form", "填入成績表")}</button>
        <button type="button" className="ui-button" onClick={() => { setDraftKey([...key]); setView({key: true, attempt: shown}); }}>{t("Edit the key", "修改答案")}</button>
        <button type="button" className="ui-button" onClick={() => setView(null)}>{t("Back", "返回")}</button>
      </div>
      <ol className="cam-results">
        {key.map((item, i) => <li key={i} data-ok={marks[i] === 1}>
          <span className="cam-n">{i + 1}</span><span lang="en">{data.answers[i] || "—"}</span>
          {marks[i] !== 1 && <><span className="ui-muted" lang="en">→ {item}</span><Mistake ui={ui} attempt={shown} n={i + 1} keyValue={item}/></>}
        </li>)}
      </ol>
    </section>;
  }

  return <section className="ui-panel management-panel cam-panel">
    <h2>{t("Cambridge mock template", "劍橋模考範本")}</h2>
    <p className="ui-muted">{t("Use your own Cambridge IELTS book and audio. Enter the book's answers once after your first attempt; later attempts are marked automatically.",
      "用你自己的《劍橋雅思》書和音檔。第一次交卷後輸入書上的答案，之後自動判分。")}</p>
    <div className="cam-pick">
      <label>{t("Book", "冊數")}<input className="ui-field" type="number" min="1" max="99" value={book} onChange={event => setBook(Number(event.target.value))}/></label>
      <label>{t("Test", "Test")}<select className="ui-field" value={test} onChange={event => setTest(Number(event.target.value))}>
        {[1, 2, 3, 4].map(n => <option key={n} value={n}>{n}</option>)}</select></label>
    </div>
    {["Listening", "Reading"].map(skill => {
      const last = attempts.filter(row => row.data.book === book && row.data.test === test && row.data.skill === skill).at(-1);
      return <div key={skill} className="management-row cam-row">
        <div><strong>{skillName(skill)}</strong><small>{skill === "Listening" ? t("30 minutes · your audio files", "30 分鐘 · 你的音檔") : t("60 minutes · your PDF", "60 分鐘 · 你的 PDF")}
          {keyFor(book, test, skill) ? " · " + t("key saved", "已存答案") : ""}</small></div>
        {last && <button type="button" className="ui-button" onClick={() => setView({result: last.id})}>{last.data.correct}/40</button>}
        <button type="button" className="ui-button ui-primary" onClick={() => start(skill)}>{t("Start", "開始")}</button>
      </div>;
    })}
  </section>;
}
