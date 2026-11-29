import {useCallback, useEffect, useRef, useState} from "react";
import en from "../../../web/desk-en.js";
import zh from "../../../web/desk-zh.js";
import {estimateBand, freshScore, overall, profile, skills, sortedScores} from "../../../web/model.mjs";
import {renderMock} from "../../../web/mock.js";
import {BandRuler} from "../../shared/components/BandRuler.jsx";
import {CambridgeMock} from "./CambridgeMock.jsx";
import {DateText, ExternalLink} from "../../shared/components/StudyManagementPage.jsx";

const assessmentTypes = ["unseen", "repeat", "official"];
const samplesUrl = "https://ielts.org/take-a-test/preparation-resources/sample-test-questions/academic-test";
const scoringUrl = "https://ielts.org/take-a-test/your-results/ielts-scoring-in-detail";

function MockRunner({ ui:{lang,esc,logStudy,completePlanned}, onComplete }) {
  const root = useRef(null);
  useEffect(() => {
    const element = root.current;
    const tr = key => lang === "zh-TW" ? zh[key] : lang === "both" && en[key] !== zh[key] ? `${en[key]} · ${zh[key]}` : en[key];
    const dispose = renderMock(element, { tr, sk: skill => tr(skill.toLowerCase()), esc,onComplete,logStudy,completePlanned });
    return () => {
      dispose();
      element.replaceChildren();
    };
  }, [lang, esc,onComplete,logStudy,completePlanned]);
  return <section className="ui-panel management-panel management-mock" id="mock-runner" ref={root} />;
}

function BandProfile({ ui, tr, skillName, official }) {
  const measured = freshScore(ui.records)?.data.bands;
  const targets = profile(ui.prefs.target);
  return <section className="ui-panel management-panel management-profile">
    <h2>{tr("profile")}</h2>
    <p className="ui-muted">{tr("diagnosticBody")}</p>
    <div className="management-bands">
      {skills.map(skill => <div key={skill}>
        <div className="management-band-label">
          <strong>{skillName(skill)}</strong>
          <span>{measured ? measured[skill].toFixed(1) : "—"} / {targets[skill].toFixed(1)}</span>
        </div>
        <BandRuler value={measured?.[skill]} target={targets[skill]} compact/>
      </div>)}
    </div>
    {official && <p>{tr("lastOfficial")} · <strong>{overall(official.data.bands).toFixed(1)}</strong> · <DateText day={official.data.taken} lang={ui.lang} /></p>}
    <div className="management-actions">
      <ExternalLink href={samplesUrl}>{tr("sample")}</ExternalLink>
      <ExternalLink href={scoringUrl}>{tr("scoring")}</ExternalLink>
    </div>
  </section>;
}

function ScoreTrends({scores,ui,tr,skillName}) {
  if(!scores.length) return null;
  const points=[...scores].reverse();
  const y=band=>92-band*8.5;
  const x=index=>points.length===1?130:15+index*230/(points.length-1);
  const marker=(type,cx,cy)=>type==="repeat"?<rect x={cx-3} y={cy-3} width="6" height="6"/>:
    type==="official"?<path d={`M${cx} ${cy-4}l4 8h-8z`}/>:<circle cx={cx} cy={cy} r="3.2"/>;
  return <section className="ui-panel management-panel">
    <h2>{ui.t("Band trends","成績趨勢")}</h2>
    <p className="ui-muted text-sm">● {tr("unseen")} · ■ {tr("repeat")} · ▲ {tr("official")}</p>
    <div className="grid gap-4 min-[700px]:grid-cols-2">
      {skills.map(skill=>{
        const target=profile(ui.prefs.target)[skill];
        const latest=points.at(-1).data.bands[skill];
        return <figure key={skill} className="min-w-0">
          <figcaption className="flex justify-between gap-2 font-semibold"><span>{skillName(skill)}</span>
            <span className="ui-muted">{latest.toFixed(1)} / {target.toFixed(1)}</span></figcaption>
          <svg className="block w-full" viewBox="0 0 260 108" role="img" aria-label={ui.t(
            `${skill}: ${points.map(row=>row.data.bands[skill]).join(", ")}. Target ${target}.`,
            `${skillName(skill)}：${points.map(row=>row.data.bands[skill]).join("、")}，目標 ${target}。`)}>
            {[0,3,6,9].map(band=><line key={band} x1="15" y1={y(band)} x2="245" y2={y(band)} stroke="var(--line)"/>)}
            <line x1="15" x2="245" y1={y(target)} y2={y(target)} stroke="var(--target)" strokeDasharray="4 3"/>
            <polyline points={points.map((row,i)=>`${x(i)},${y(row.data.bands[skill])}`).join(" ")} stroke="var(--data)" strokeWidth="2" fill="none"/>
            {points.map((row,index)=><g key={row.id} fill="var(--data)"><title>{row.data.taken} · {tr(row.data.evidence)} · {row.data.bands[skill]}</title>
              {marker(row.data.evidence,x(index),y(row.data.bands[skill]))}</g>)}
            <text x="15" y="105" fontSize="9" fill="var(--ink-muted)">{points[0].data.taken}</text>
            {points.length>1 && <text x="245" y="105" textAnchor="end" fontSize="9" fill="var(--ink-muted)">{points.at(-1).data.taken}</text>}
          </svg>
        </figure>;
      })}
    </div>
  </section>;
}

export function Scores({ ui, tr, skillName }) {
  const formRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const [raw,setRaw]=useState({});
  const scores = sortedScores(ui.records);
  const keyed = ui.records.filter(row => row.kind === "attempt" && Number.isInteger(row.data.correct) && Number.isInteger(row.data.total));
  const today = ui.today();
  const copySource = useCallback(source => {
    const { elements } = formRef.current;
    elements.namedItem("source").value = source;
    elements.namedItem("evidence").value = "unseen";
    elements.namedItem("Listening").focus();
  }, []);
  const fillRaw = useCallback(({source, skill, count, mode}) => {
    const form = formRef.current, {elements} = form;
    elements.namedItem("source").value = source;
    elements.namedItem("evidence").value = mode === "repeat" ? "repeat" : "unseen";
    setRaw(current => ({...current, [skill]: String(count)}));
    const band = estimateBand(skill, count, 40);
    if (typeof band === "number") elements.namedItem(skill).value = band;
    form.querySelector("details").open = true;
    form.scrollIntoView({behavior: "smooth", block: "start"});
  }, []);

  async function submit(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const record = Object.fromEntries(["evidence", "taken", "source", "rater"].map(key => [key, String(data.get(key)).trim()]));
    if (!record.source || !record.rater) {
      ui.message(`${tr("source")} / ${tr("assessed")}`, true);
      return;
    }
    record.bands = Object.fromEntries(skills.map(skill => [skill, Number(data.get(skill))]));
    if(record.evidence!=="official"){
      record.raw=Object.fromEntries(Object.entries(raw).filter(([skill,count])=>count!=="" && estimateBand(skill,Number(count),40)!==null).map(([skill,count])=>[skill,Number(count)]));
    }
    setSaving(true);
    try {
      await ui.save("score", record);
      form.reset();
      setRaw({});
      ui.message(tr("saved"));
    } catch (error) {
      ui.message(error.message, true);
    } finally {
      setSaving(false);
    }
  }
  const raters={teacher:ui.t("Teacher","老師"),self:ui.t("Self","自評"),ai:"AI"};

  return <>
    <CambridgeMock ui={ui} onFill={fillRaw} />
    <MockRunner ui={ui} onComplete={copySource} />
    <div className="management-grid">
      <BandProfile ui={ui} tr={tr} skillName={skillName} official={scores.find(row => row.data.evidence === "official")} />
      <section className="ui-panel management-panel">
        <h2>{tr("entry")}</h2>
        <form id="score-form" className="management-form" ref={formRef} onSubmit={submit}>
          <div className="management-fields">
            <label>{tr("type")}<select className="ui-field" name="evidence">
              {assessmentTypes.map(type => <option key={type} value={type}>{tr(type)}</option>)}
            </select></label>
            <label>{tr("date")}<input className="ui-field" type="date" name="taken" defaultValue={today} max={today} required /></label>
          </div>
          <label>{tr("source")}<input className="ui-field" name="source" maxLength={220} placeholder={tr("sampleSource")} required /></label>
          <div className="management-fields management-band-inputs">
            {skills.map(skill => <label key={skill}>{skillName(skill)}<input className="ui-field" type="number" name={skill} min="0" max="9" step="0.5" placeholder="0–9" required /></label>)}
          </div>
          <label>{tr("assessed")}<select className="ui-field" name="rater" defaultValue="teacher">
            {Object.entries(raters).map(([key,label])=><option key={key} value={key}>{label}</option>)}
          </select></label>
          <details>
            <summary>{ui.t("Raw scores for a full 40-question section","整份 40 題的原始分數")}</summary>
            <div className="management-fields mt-2">
              {["Listening","Reading"].map(skill=>{
                const estimate=raw[skill]!==undefined && raw[skill]!=="" ? estimateBand(skill,Number(raw[skill]),40) : null;
                return <label key={skill}>{skillName(skill)} / 40
                  <input className="ui-field" type="number" min="0" max="40" value={raw[skill]??""} onChange={event=>{
                    const count=event.target.value;
                    setRaw(current=>({...current,[skill]:count}));
                    const value=count===""?null:estimateBand(skill,Number(count),40);
                    if(typeof value==="number" && formRef.current.elements.evidence.value!=="official") formRef.current.elements[skill].value=value;
                  }}/>
                  {estimate!==null && <small>{estimate} {ui.t("est.","估")}</small>}
                </label>;
              })}
            </div>
          </details>
          <button className="ui-button ui-primary" disabled={saving}>{tr("save")}</button>
        </form>
      </section>
    </div>
    <ScoreTrends scores={scores} ui={ui} tr={tr} skillName={skillName}/>
    <section className="ui-panel management-panel">
      <h2>{tr("history")}</h2>
      {scores.length > 0 ? <div className="management-table-wrap" role="region" aria-label={tr("history")} tabIndex={0}>
        <table className="management-table">
          <thead><tr><th scope="col">{tr("test")}</th><th scope="col">{tr("source")}</th>{skills.map(skill => <th scope="col" key={skill}>{skillName(skill)}</th>)}<th scope="col">{tr("avg")}</th></tr></thead>
          <tbody>{scores.map(({ id, data }) => <tr key={id}>
            <td><DateText day={data.taken} lang={ui.lang} /><small>{tr(data.evidence)}</small></td>
            <td>{data.source}<small>{raters[data.rater] || data.rater}</small></td>
            {skills.map(skill => <td key={skill}>{data.bands[skill].toFixed(1)}
              {estimateBand(skill,data.raw?.[skill],40)===data.bands[skill] && <small>{ui.t("est.","估")}</small>}
            </td>)}
            <td><strong>{overall(data.bands).toFixed(1)}</strong></td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="ui-muted">{tr("noScores")}</p>}
    </section>
    <section className="ui-panel management-panel">
      <h2>{tr("attempt")}</h2>
      <p className="ui-muted">{keyed.length} {tr("keyed")}</p>
      {keyed.slice(-8).reverse().map(({ id, data, date }) => <div key={id} className="management-row">
        <div><strong>{data.source}</strong><small>{skillName(data.skill)} · {data.mode} · <DateText day={date} lang={ui.lang} /></small></div>
        <strong>{data.correct}/{data.total}</strong>
      </div>)}
    </section>
  </>;
}
