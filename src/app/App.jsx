import {useEffect, useRef, useState, useSyncExternalStore} from "react";
import {gsap} from "gsap";
import {useGSAP} from "@gsap/react";
import {DrawSVGPlugin} from "gsap/DrawSVGPlugin";
import {defaults, localDay} from "../shared/model.mjs";
import {backups, bootDesk, completePlanned, createBackup, logStudy, readDesk, restore, review, save, snapshot, subscribeDesk} from "../shared/study-store.js";
import {Icon} from "../shared/components/Icon.jsx";
import {AppShell} from "./AppShell.jsx";
import {StudyRoutes} from "./StudyRoutes.jsx";
import {getRoute, go} from "./routes.js";

// Retains compatibility with the standalone practice controllers.
gsap.registerPlugin(useGSAP,DrawSVGPlugin);
window.gsap=gsap;

const escapeHtml=value=>String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);

export function App() {
  const state=useSyncExternalStore(subscribeDesk,readDesk);
  const [route,setRoute]=useState(getRoute);
  const [notice,setNotice]=useState(null);
  const [switching,setSwitching]=useState(false);
  const [wordDraft,setWordDraft]=useState(null);
  const pane=useRef(null);
  const main=useRef(null);
  const timer=useRef(0);
  const previousRoute=useRef("");
  const prefs={...defaults,...state.records.find(record=>record.id==="preferences")?.data};
  const lang=prefs.lang;
  const t=(en,zh)=>lang==="zh-TW"?zh:lang==="both" && en!==zh?en+" · "+zh:en;
  function message(text,error=false) {
    clearTimeout(timer.current);
    setNotice({text,error});
    if(!error) timer.current=setTimeout(()=>setNotice(null),3800);
  }
  useEffect(()=>{
    bootDesk();
    const update=()=>setRoute(getRoute());
    window.addEventListener("hashchange",update);
    return ()=>{
      window.removeEventListener("hashchange",update);
      clearTimeout(timer.current);
    };
  },[]);
  useEffect(()=>{document.documentElement.lang=lang==="zh-TW"?"zh-TW":"en";},[lang]);
  useGSAP(()=>{
    if(!state.ready || !pane.current) return;
    if(previousRoute.current && previousRoute.current!==route) {
      window.scrollTo(0,0);
      main.current.focus({preventScroll:true});
      setNotice(null);
    }
    previousRoute.current=route;
    const motion=gsap.matchMedia();
    motion.add("(prefers-reduced-motion: no-preference)",()=>{
      gsap.fromTo(pane.current,{opacity:.82,y:6},{opacity:1,y:0,duration:.24,ease:"power2.out",clearProps:"opacity,transform"});
    });
    return ()=>motion.revert();
  },{scope:pane,dependencies:[route,state.ready],revertOnUpdate:true});
  const saveToday=(kind,data,id)=>save(kind,data,id,localDay());
  async function setLanguage(event) {
    const value=event.target.value;
    setSwitching(true);
    try {await saveToday("settings",{...prefs,lang:value},"preferences");}
    catch(error){message(error.message,true);}
    finally{setSwitching(false);}
  }
  const ui={t,lang,records:state.records,generation:state.generation,prefs,save:saveToday,snapshot,restore,backups,createBackup,
    review,logStudy,completePlanned,today:localDay,go,message,esc:escapeHtml,wordDraft,
    stageWord:draft=>{setWordDraft(draft);go("vocabulary");},clearWordDraft:()=>setWordDraft(null)};
  return <AppShell route={route} t={t} lang={lang} mainRef={main} onLanguageChange={setLanguage}
    languageDisabled={switching || !state.ready}>
    {notice && <div role="status" className="desk-notice" data-error={notice.error}>
      <span>{notice.text}</span><button className="ui-icon-button" type="button" onClick={()=>setNotice(null)}
        aria-label={t("Dismiss","關閉")}><Icon name="close"/></button>
    </div>}
    <div ref={pane} className="desk-pane">
      {state.ready?<StudyRoutes key={route} route={route} ui={ui}/>:
        <section className="ui-panel"><h1 className="ui-heading">IELTS Study Desk</h1>
          <p className="ui-muted mt-2">{state.error || t("Opening your study records…","正在開啟學習紀錄…")}</p>
          {state.error && <button type="button" className="ui-button ui-primary mt-4" onClick={bootDesk}>{t("Retry","重試")}</button>}
        </section>}
    </div>
  </AppShell>;
}
