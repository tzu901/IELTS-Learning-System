import {useEffect, useRef, useState} from "react";
import "../../web/practice.css";

const practice = new Set(["reading","listening","library"]);
export function LegacyPractice({route,ui}) {
  const host=useRef(null);
  const context=useRef(ui);
  const [failed,setFailed]=useState("");
  const [resume,setResume]=useState(0);
  context.current=ui;
  useEffect(()=>{
    setFailed("");
    const mount=document.createElement("div");
    host.current.replaceChildren(mount);
    let cancelled=false, dispose;
    const load=async()=>{
      try {
        const isPractice=practice.has(route);
        const module=isPractice?await import("../../web/practice.js"):await import("../../web/studio.js");
        if(cancelled) return;
        const draw=isPractice?module.renderPractice:module.renderStudio;
        dispose=await draw(mount, context.current,route);
        if(cancelled && typeof dispose==="function") dispose();
      } catch(error) {if(!cancelled)setFailed(error.message);}
    };
    load();
    const release=()=>{ if(typeof dispose==="function") {dispose();dispose=undefined;} };
    const resumeFromCache=event=>{if(event.persisted)setResume(value=>value+1);};
    window.addEventListener("pagehide",release);
    window.addEventListener("pageshow",resumeFromCache);
    return ()=>{
      cancelled=true;
      window.removeEventListener("pagehide",release);
      window.removeEventListener("pageshow",resumeFromCache);
      release();
      mount.remove();
    };
  },[route,ui.lang,ui.records,resume]);
  return <>
    <div ref={host} className="legacy-surface"/>
    {failed && <p className="ui-panel" role="alert">{failed}</p>}
  </>;
}
