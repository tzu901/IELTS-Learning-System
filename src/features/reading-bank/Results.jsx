import {useEffect, useState} from "react";
import {addDays} from "../../shared/model.mjs";
import {en} from "../../legacy/practice-en.js";
import {zh} from "../../legacy/practice-zh.js";
import {kindLabels, loadPassage} from "./bank-data.js";
import {markSheet, setAssignments} from "./marking.js";

const readingCauses = [0, 1, 2, 3, 4, 5, 6, 7];
const minutes = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
const keyText = entry => entry.type === "text" && !entry.blanks ? entry.accept.join(" / ") : entry.accept.join(", ");
const yours = (entry, given, shown) => entry.type === "set" ? shown[entry.qid] : [given[entry.qid] ?? ""].flat().filter(Boolean).join(", ");

function MistakeForm({ui, record, passage, entry, given}) {
  const {t} = ui;
  const id = `${record.id}-${passage.id}-${entry.qid}`;
  const [cause, setCause] = useState("");
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  if (ui.records.some(row => row.id === id)) return <small className="ui-muted">{t("In your mistakes notebook", "已存進錯題本")}</small>;
  if (!open) return <button type="button" className="rb-link" onClick={() => setOpen(true)}>{t("Save to mistakes", "存進錯題本")}</button>;
  async function save(event) {
    event.preventDefault();
    setSaving(true);
    try {
      await ui.save("error", {
        skill: "Reading", cue: `${passage.title} · Q${entry.label}`, answer: keyText(entry), cause: en.causeLabels[Number(cause)],
        questionType: (kindLabels[entry.kind] || [entry.kind])[0], due: addDays(ui.today(), 1), interval: 1,
        source: "Atlas · " + passage.title, learnerAnswer: given, evidence: (passage.explain[entry.qid] || "").slice(0, 1200), attemptId: record.id,
      }, id);
    } catch (error) {
      ui.message(error.message, true);
      setSaving(false);
    }
  }
  return <form className="rb-mistake" onSubmit={save}>
    <select className="ui-field" required value={cause} onChange={event => setCause(event.target.value)} aria-label={t("Cause", "錯因")}>
      <option value="">{t("Choose a cause", "選擇錯因")}</option>
      {readingCauses.map(i => <option key={i} value={i}>{t(en.causeLabels[i], zh.causeLabels[i])}</option>)}
    </select>
    <button className="ui-button" disabled={saving}>{t("Save", "儲存")}</button>
  </form>;
}

export function Results({ui, record, onBack, onStart}) {
  const {t} = ui;
  const {data} = record;
  const [loaded, setLoaded] = useState(null);
  const [failed, setFailed] = useState("");
  const ids = data.passages.join(",");
  useEffect(() => {
    let live = true;
    Promise.all(ids.split(",").map(loadPassage)).then(rows => live && setLoaded(rows), error => live && setFailed(error.message));
    return () => { live = false; };
  }, [ids]);

  return <div className="rb-results">
    <header className="view-heading">
      <p className="ui-muted">{data.set ? t("Full reading test", "整份閱讀套題") : t("Atlas passage", "Atlas 單篇")} · {t(data.mode === "repeat" ? "Repeat" : "First attempt", data.mode === "repeat" ? "重做" : "第一次")}</p>
      <h1 className="ui-heading">{data.correct} / {data.total}</h1>
      <p className="ui-muted">{minutes(data.elapsed)}{data.overtime ? " · " + t("over 20 minutes", "超過 20 分鐘") : ""}{data.expired ? " · " + t("time ran out", "時間到") : ""}
        {data.band !== undefined && <> · {t("Estimated band", "估計 Band")} <strong>{data.band}</strong> {t("(Atlas passages, not official)", "（Atlas 題庫，非官方）")}</>}</p>
      <div className="rb-actions">
        <button type="button" className="ui-button ui-primary" onClick={onBack}>{t("Back to the bank", "回題庫")}</button>
        <button type="button" className="ui-button" onClick={() => onStart(data.passages, data.set)}>{t("Try again", "再做一次")}</button>
      </div>
    </header>
    {failed && <p role="alert">{failed}</p>}
    {data.words?.length > 0 && <section className="ui-panel rb-words">
      <h2>{t("Words you kept", "作答時收下的字")}</h2>
      {data.words.map(word => <div key={word.cue} className="rb-row">
        <div className="rb-row-main"><strong lang="en">{word.cue}</strong><small lang="en">{word.example}</small></div>
        <button type="button" className="ui-button" onClick={() => ui.stageWord(word)}>{t("Add to vocabulary", "加入單字庫")}</button>
      </div>)}
    </section>}
    {!loaded ? !failed && <p className="ui-muted">{t("Loading explanations…", "正在載入解析…")}</p> : loaded.map(passage => {
      const given = data.answers[passage.id] || {};
      const marks = markSheet(passage.sheet, given);
      const shown = setAssignments(passage.sheet, given);
      return <section key={passage.id} className="ui-panel rb-result">
        <h2><span lang="en">{passage.title}</span> {passage.zh && <small className="ui-muted">{passage.zh}</small>}</h2>
        {passage.sheet.map(entry => {
          const answer = yours(entry, given, shown);
          const right = marks[entry.qid] === entry.marks;
          return <article key={entry.qid} className="rb-result-q">
            <div className="rb-result-line">
              <span className="rb-num">{entry.label}</span>
              <span className="rb-tag" data-ok={right}>{right ? t("Correct", "正確") : marks[entry.qid] ? `${marks[entry.qid]}/${entry.marks}` : t("Wrong", "錯")}</span>
              <span>{t("Yours", "你的答案")}: <strong lang="en">{answer || "—"}</strong></span>
              <span>{t("Key", "答案")}: <strong lang="en">{keyText(entry)}</strong></span>
            </div>
            {passage.explain[entry.qid] && <details><summary>{t("Explanation", "解析")}</summary><p className="rb-explain">{passage.explain[entry.qid]}</p></details>}
            {!right && <MistakeForm ui={ui} record={record} passage={passage} entry={entry} given={answer}/>}
          </article>;
        })}
        {passage.notes.length > 0 && <details className="rb-notes"><summary>{t("Paragraph translations", "段落翻譯")}</summary>
          {passage.notes.map((note, i) => <p key={i} className="rb-explain"><strong lang="en">{note.label}</strong> {note.text}</p>)}</details>}
      </section>;
    })}
  </div>;
}
