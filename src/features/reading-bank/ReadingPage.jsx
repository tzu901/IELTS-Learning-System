import {useCallback, useEffect, useState} from "react";
import {LegacyPractice} from "../../legacy/LegacyPractice.jsx";
import {skillLabels} from "../../shared/study-labels.js";
import {BankList} from "./BankList.jsx";
import {Results} from "./Results.jsx";
import {Runner} from "./Runner.jsx";
import {SetBuilder} from "./SetBuilder.jsx";
import "./reading-bank.css";

const draftKey = "atlas-reading-v1";
function readDraft() {
  try {
    const value = JSON.parse(sessionStorage.getItem(draftKey));
    if (value && typeof value.id === "string" && Array.isArray(value.passages) && Number.isFinite(value.start) && value.answers) return value;
  } catch { /* Without storage the session only loses its resume point. */ }
  return null;
}
function writeDraft(draft) {
  try {
    if (draft) sessionStorage.setItem(draftKey, JSON.stringify(draft));
    else sessionStorage.removeItem(draftKey);
  } catch { /* The in-memory session keeps working. */ }
}

export function ReadingPage({ui}) {
  const {t} = ui;
  const [draft, setDraft] = useState(readDraft);
  const [resultId, setResultId] = useState(null);
  const [tab, setTab] = useState("bank");
  useEffect(() => {
    if (draft && ui.records.some(row => row.id === draft.id)) {
      writeDraft(null);
      setDraft(null);
      setResultId(draft.id);
    }
  }, [draft, ui.records]);
  const start = useCallback((passages, set) => {
    const next = {id: crypto.randomUUID(), passages, set, start: Date.now(), limit: set ? 3600 : 1200, answers: {}};
    writeDraft(next);
    setResultId(null);
    setDraft(next);
    window.scrollTo(0, 0);
  }, []);
  const update = useCallback(next => { writeDraft(next); setDraft(next); }, []);
  const close = useCallback(id => {
    writeDraft(null);
    setDraft(null);
    setResultId(id || null);
    window.scrollTo(0, 0);
  }, []);

  const record = resultId && ui.records.find(row => row.id === resultId);
  if (draft) return <Runner key={draft.id} ui={ui} draft={draft} onChange={update} onClose={close}/>;
  if (record) return <Results key={record.id} ui={ui} record={record} onBack={() => setResultId(null)} onStart={start}/>;
  const tabs = [["bank", t("Question bank", "題庫")], ["set", t("Full test", "套題")], ["drill", t("Original drill", "原創短練習")]];
  return <div>
    <header className="view-heading"><h1 className="ui-heading">{t(...skillLabels.Reading)}</h1></header>
    <div className="ui-tabs rb-tabs" role="group" aria-label={t("Reading practice", "閱讀練習")}>
      {tabs.map(([id, label]) => <button key={id} type="button" aria-pressed={tab === id} onClick={() => setTab(id)}>{label}</button>)}
    </div>
    {tab === "bank" && <BankList ui={ui} onStart={start} onOpen={setResultId}/>}
    {tab === "set" && <SetBuilder ui={ui} onStart={start}/>}
    {tab === "drill" && <div className="rb-legacy"><LegacyPractice route="reading" ui={ui}/></div>}
  </div>;
}
