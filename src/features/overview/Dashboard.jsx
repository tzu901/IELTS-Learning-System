import {useEffect,useRef,useState} from "react";
import {gsap} from "gsap";
import {useGSAP} from "@gsap/react";
import {addDays, dateText, dayPlan, daysBetween, dueErrors, freshScore, isVocabulary, overall, priorities,
  profile, skills, vocabularyQueue, weekStart, weeklyStudy} from "../../shared/model.mjs";
import {Icon} from "../../shared/components/Icon.jsx";
import {BandRuler} from "../../shared/components/BandRuler.jsx";
import {atLevel,buildStudyBank,newVocabularyLimit,useAtlasVocabulary,useEcdictVocabulary,vocabularyLevel} from "../vocabulary/vocabulary-data.js";
import {DailyWords} from "../vocabulary/DailyWords.jsx";

import {skillLabels} from "../../shared/study-labels.js";
import "./overview.css";

const skillsText = {...skillLabels,review:["Review","複習"],mock:["Full mock","完整模考"]};
const quick = {
  Reading:["One timed passage, then check your answers.","限時做一篇，交卷後看解析。"],
  Listening:["Replay the part you missed.","做完題，再重聽答錯的那一段。"],
  Writing:["Write a draft and revise one paragraph.","先寫一版，再挑一段改。"],
  Speaking:["Record an answer, then listen back.","錄一段回答，再聽一次。"],
  review:["Go over missed questions.","把做錯的題目再做一次。"],
  mock:["Time all four sections.","四科分開計時。"]
};

export function Dashboard({ui}) {
  const {t,records,prefs,today,lang,save,message}=ui;
  const day=today();
  const [pending,setPending]=useState("");
  const scope=useRef(null);
  const current=freshScore(records);
  const priority=priorities(records,prefs.target)[0];
  const plan=dayPlan(records,prefs,day);
  const goals=profile(prefs.target);
  const done=new Set(records.filter(r=>r.kind==="plan" && r.data.day===day && r.data.done).map(r=>r.data.skill));
  const marked=plan.filter(([skill])=>done.has(skill)).length;
  const atlas=useAtlasVocabulary(Boolean(prefs.vocabAtlas));
  const ecdict=useEcdictVocabulary(Boolean(prefs.vocabEcdict));
  const bank=buildStudyBank(records,atlas.rows,ecdict.rows);
  const cards=vocabularyQueue(atLevel(bank,vocabularyLevel(prefs.vocabLevel)),day,"",newVocabularyLimit(prefs.vocabNewLimit));
  // Wrong options for today's words come from the whole bank, before the level filter.
  const meanings=bank.map(({data})=>data.answer).filter(answer=>typeof answer==="string" && answer);
  // ...unless the answer's own word list has enough of them, so one list's writing style does not give the answer away.
  const deckMeanings={};
  for(const {data} of bank) if(data.deck && typeof data.answer==="string" && data.answer) (deckMeanings[data.deck]??=[]).push(data.answer);
  const [dailyOpen,setDailyOpen]=useState(false);
  // Today's words open by themselves once a day, after the word lists have loaded.
  useEffect(()=>{
    if(atlas.loading || ecdict.loading || !cards.cards.length) return;
    try {
      if(localStorage.getItem("ielts-daily-words")===day) return;
      localStorage.setItem("ielts-daily-words",day);
    } catch { return; }
    setDailyOpen(true);
  },[atlas.loading,ecdict.loading,cards.cards.length>0,day]);
  const mistakes=dueErrors(records.filter(row=>!isVocabulary(row)),day).length;
  const hours=weeklyStudy(records,day).reduce((sum,entry)=>sum+entry.seconds,0)/3600;
  const completion=marked===plan.length;
  const daysLeft=Math.max(0,daysBetween(day,prefs.exam));
  const label=skill=>t(...skillsText[skill]);
  const next=current?priority.toLowerCase():"scores";
  useGSAP(()=>{
    if(window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const fills=scope.current.querySelectorAll("[data-band-fill]");
    if(fills.length)gsap.from(fills,{scaleX:0,duration:.9,stagger:.06,ease:"power3.out",clearProps:"transform"});
  },{scope});
  useGSAP(()=>{
    if(!completion || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const key="ielts-plan-animation-"+day;
    try {if(localStorage.getItem(key))return;localStorage.setItem(key,"1");} catch { /* The animation can replay after reload. */ }
    gsap.from("[data-plan-check]",{drawSVG:"0%",duration:.5,ease:"power1.out"});
  },{scope,dependencies:[completion,day],revertOnUpdate:true});
  async function toggle(skill) {
    setPending(skill);
    try {await save("plan",{day,skill,done:!done.has(skill)},"plan-"+day+"-"+skill);}
    catch(error){message(error.message,true);}
    finally {setPending("");}
  }
  return <div className="overview-view" ref={scope}>
    <section className="overview-next">
      <div className="overview-meta">
        <h1>{t("Study overview","學習總覽")}</h1>
        <time dateTime={day}>{dateText(day,lang,{weekday:"short", day:"numeric",month:"short",year:"numeric"})}</time>
        <span>{t(`${daysLeft} ${daysLeft===1?"day":"days"} to the test`,`距考試 ${daysLeft} 天`)}</span>
      </div>
      <h2>{current?t(`Practise ${skillsText[priority][0]} next`,`接下來練${skillsText[priority][1]}`):t("Take a full mock","做一次完整模考")}</h2>
      <p className="overview-note">{current?t(`Last mock: ${current.data.bands[priority].toFixed(1)}. Target: ${goals[priority].toFixed(1)}.`,
        `上次模考 ${current.data.bands[priority].toFixed(1)} 分，目標 ${goals[priority].toFixed(1)} 分。`):
        t("Pick a test you haven’t done and time each section.","找一份沒做過的題本，四科分開計時。")}</p>
      <div className="overview-actions">
        <a className="ui-button ui-primary hero-action" href={"#"+next}>{current?t(`Open ${skillsText[priority][0]} practice`,`去練${skillsText[priority][1]}`):t("Open mock timers","去模考頁")}<Icon name="arrow"/></a>
        <nav aria-label={t("Practice by skill","四科練習")} className="skill-links">
          {skills.map(skill=><a key={skill} href={"#"+skill.toLowerCase()}>{label(skill)}</a>)}
        </nav>
      </div>
      <div className="goal-ruler">
        <p><span>{t("Target band","目標總分")} <strong>{prefs.target.toFixed(1)}</strong></span>
          {current && <span>{t(`Last mock ${overall(current.data.bands).toFixed(1)}`,`上次模考 ${overall(current.data.bands).toFixed(1)}`)} · {dateText(current.data.taken,lang)}</span>}</p>
        <BandRuler value={current?overall(current.data.bands):undefined} target={prefs.target}/>
      </div>
    </section>
    <div className="dashboard-columns">
      <section className="ui-panel ui-glass plan-card">
        <div className="panel-head">
          <h2>{t("Today’s plan","今天的計畫")}</h2>
          <span className="ui-chip items-center gap-1">
            {completion && <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path data-plan-check d="m5 12 4 4L19 6"/></svg>}
            {marked} / {plan.length} {t("complete","已完成")}
          </span>
        </div>
        <div className="divide-y divide-[var(--line)]">
          {plan.map(([skill,minutes])=><div key={skill} className="plan-row">
            <button type="button" data-task={skill} className="plan-toggle" disabled={Boolean(pending)} aria-pressed={done.has(skill)}
              aria-label={done.has(skill)?t(`Mark ${skillsText[skill][0]} incomplete`,`取消完成${skillsText[skill][1]}`):
                t(`Complete ${skillsText[skill][0]}`,`標記${skillsText[skill][1]}為完成`)} onClick={()=>toggle(skill)}>
              {done.has(skill) && <Icon name="check"/>}
            </button>
            <div className="min-w-0 flex-1"><a className="plan-label" href={skill==="mock"?"#scores":"#"+skill.toLowerCase()}>{label(skill)}</a>
              <p className="ui-muted">{t(...quick[skill])}</p></div>
            <small>{minutes} {t("min","分鐘")}</small>
          </div>)}
        </div>
        <p className="plan-extras">
          {cards.cards.length>0 && <button type="button" className="plan-extras-link" data-open-daily onClick={()=>setDailyOpen(true)}>
            {t(`${cards.cards.length} words today`,`今天的單字 ${cards.cards.length} 個`)}</button>}
          {mistakes>0 && <a href="#review">{t(`${mistakes} mistakes to review`,`待複習錯題 ${mistakes} 題`)}</a>}
          <span>{t(`This week ${hours.toFixed(1)} / ${prefs.hours} h`,`本週 ${hours.toFixed(1)} / ${prefs.hours} 小時`)}</span>
        </p>
        {current && <details className="week-plan">
          <summary>{t("Weekly plan","本週安排")}</summary>
          <div className="week-rows">
            {Array.from({length:7},(_,index)=>{
              const date=addDays(weekStart(day),index);
              const blocks=dayPlan(records,prefs,date);
              return <div key={date} className="week-row" data-today={date===day}>
                <time dateTime={date}>{dateText(date,lang,{weekday:"short",day:"numeric",month:"short"})}</time>
                <span>{blocks.slice(0,2).map(([skill])=>label(skill)).join(" + ")}</span>
                <small>{blocks.reduce((sum,[,minutes])=>sum+minutes,0)} {t("min","分鐘")}</small>
              </div>;
            })}
          </div>
        </details>}
      </section>
      <section className="ui-panel ui-glass profile-card">
        <div className="panel-head">
          <h2>{t("Scores by skill","各科分數")}</h2>
          <a className="ui-link text-sm" href="#scores">{t("Score history","歷次成績")}</a>
        </div>
        {current && <p className="ui-muted">{current.data.source}</p>}
        {skills.map(skill=><div key={skill} className="skill-band">
          <div className="flex justify-between gap-2"><span>{label(skill)}</span>
            <span className="ui-muted">{current?current.data.bands[skill].toFixed(1):"—"} / {goals[skill].toFixed(1)}</span></div>
          <BandRuler value={current?.data.bands[skill]} target={goals[skill]} compact/>
        </div>)}
      </section>
    </div>
    <DailyWords ui={ui} cards={cards.cards} meanings={meanings} deckMeanings={deckMeanings} open={dailyOpen} onClose={()=>setDailyOpen(false)}/>
  </div>;
}
