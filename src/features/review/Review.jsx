import {useState} from "react";
import {dueErrors, isVocabulary, recentErrors, skills} from "../../../web/model.mjs";
import {DateText} from "../../shared/components/StudyManagementPage.jsx";

function RecallCard({ row, ui, tr, skillName }) {
  const [saving, setSaving] = useState(false);
  const { data, id } = row;

  async function rate(rating) {
    setSaving(true);
    try {
      await ui.review(row,rating,"notebook");
    } catch (error) {
      ui.message(error.message, true);
    } finally {
      setSaving(false);
    }
  }

  return <article className="management-card">
    <p className="management-small ui-muted">{skillName(data.skill)} · {data.cause}</p>
    <h3>{data.cue}</h3>
    <details>
      <summary>{tr("reveal")}</summary>
      <p className="management-record-copy">{data.answer}</p>
      {data.evidence && <blockquote className="management-record-copy">{data.evidence}</blockquote>}
      <small>{data.source}</small>
      <div className="management-actions">
        <button className="ui-button" type="button" data-id={id} data-review="again" onClick={() => rate("again")} disabled={saving}>{tr("again")}</button>
        <button className="ui-button ui-primary" type="button" data-id={id} data-review="known" onClick={() => rate("good")} disabled={saving}>{tr("known")}</button>
      </div>
    </details>
  </article>;
}

export function Review({ ui, tr, skillName }) {
  const day = ui.today();
  const cards = ui.records.filter(row => row.kind === "error" && !isVocabulary(row));
  const due = dueErrors(cards, day);
  const [saving, setSaving] = useState(false);
  const causes=new Map();
  for(const {data} of recentErrors(ui.records,day)) {
    const key=[data.questionType,data.cause].filter(Boolean).join(" · ");
    if(key) causes.set(key,(causes.get(key)||0)+1);
  }

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setSaving(true);
    try {
      await ui.save("error", { ...data, due: day, interval: 1 });
      form.reset();
      ui.message(tr("saved"));
    } catch (error) {
      ui.message(error.message, true);
    } finally {
      setSaving(false);
    }
  }

  return <>
    <div className="management-grid">
      <section className="ui-panel management-panel">
        <div className="management-section-head"><h2>{tr("due")}</h2><span className="management-count">{due.length}</span></div>
        {due.length > 0 ? <>
          <p className="ui-muted">{tr("reviewIntro")}</p>
          {due.map(row => <RecallCard key={row.id} row={row} ui={ui} tr={tr} skillName={skillName} />)}
        </> : <p className="ui-muted">{tr("noDue")}</p>}
        <a className="ui-link management-vocabulary" href="#vocabulary">{tr("vocabulary")} <span aria-hidden="true">→</span></a>
      </section>
      <section className="ui-panel management-panel">
        <h2>{tr("card")}</h2>
        <form id="new-card" className="management-form" onSubmit={submit}>
          <div className="management-fields">
            <label>{tr("skill")}<select className="ui-field" name="skill">
              {skills.map(skill => <option key={skill} value={skill}>{skillName(skill)}</option>)}
            </select></label>
            <label>{tr("cause")}<input className="ui-field" maxLength={100} name="cause" required /></label>
          </div>
          <label>{tr("cue")}<textarea className="ui-field" name="cue" maxLength={5000} rows={2} required /></label>
          <label>{tr("answer")}<textarea className="ui-field" name="answer" maxLength={5000} rows={2} required /></label>
          <label>{tr("context")}<input className="ui-field" name="source" maxLength={500} required /></label>
          <button className="ui-button ui-primary" disabled={saving}>{tr("add")}</button>
        </form>
      </section>
    </div>
    {causes.size>0 && <section className="ui-panel management-panel">
      <h2>{ui.t("Mistakes in the last 30 days","近 30 天錯因")}</h2>
      {[...causes].sort((a,b)=>b[1]-a[1]).slice(0,8).map(([cause,count])=><div className="management-row" key={cause}><span>{cause}</span><strong>{count}</strong></div>)}
    </section>}
    {cards.length > 0 && <section className="ui-panel management-panel">
      <h2>{tr("upcoming")}</h2>
      {cards.sort((a, b) => String(a.data.due).localeCompare(String(b.data.due))).map(({ id, data }) => <div key={id} className="management-row">
        <div><strong>{data.cue}</strong><small>{skillName(data.skill)} · {data.cause}</small></div>
        <small>{data.due && <DateText day={data.due} lang={ui.lang} />}</small>
      </div>)}
    </section>}
  </>;
}
