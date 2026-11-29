import {mockMinutes as times, skills} from "../../shared/model.mjs";

const storageKey = "ielts-academic-mock-v1";
const limits = ["≈30","60","60","11–14"];
const formatUrl = "https://ielts.org/take-a-test/test-types/ielts-academic-test";
let memory;

function restoreDraft() {
  if(memory) return memory;
  try {
    const value=JSON.parse(sessionStorage.getItem(storageKey));
    if(value && Array.isArray(value.sections) && value.sections.length===4 && typeof value.source==="string") return value;
  } catch { /* The current mock can still be used with in-memory state. */ }
  return {source:"",sections:skills.map(()=>({}))};
}
function writeDraft(draft) {
  memory=draft;
  try {sessionStorage.setItem(storageKey,JSON.stringify(draft));} catch { /* Keep the active draft in memory. */ }
}
function clock(ms) {
  const seconds=Math.max(0,Math.ceil(ms/1000));
  return String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0");
}

export function renderMock(root, {tr,sk,esc,onComplete,logStudy,completePlanned}) {
  let draft=restoreDraft();
  let active=true;
  function finish(i) {
    const row=draft.sections[i];
    row.done=true;
    writeDraft(draft);
    draw();
    const start=row.start || row.end-times[i]*60000;
    const seconds=Math.max(0,(Math.min(Date.now(),row.end)-start)/1000);
    void (async()=>{
      try {
        await logStudy(skills[i],seconds,"mock-"+i+"-"+row.end,true);
        if(draft.sections.every(section=>section.done)) await completePlanned("mock");
      } catch(error) {
        if(active) root.querySelector("[data-mock-status]").textContent=error.message;
      }
    })();
  }
  const draw=()=>{
    root.innerHTML='<div class="section-head"><h2>'+tr("fullMock")+'</h2><a href="'+formatUrl+'" target="_blank" rel="noreferrer">'+tr("testFormat")+' ↗</a></div>'+
      '<p class="hint">'+tr("fullMockHelp")+'</p><label>'+tr("source")+
      '<input data-mock-source maxlength="220" value="'+esc(draft.source)+'" placeholder="'+tr("sampleSource")+'"></label>'+
      '<div class="spaced">'+skills.map((skill,i)=>{
        const row=draft.sections[i];
        return '<div class="result-row"><div class="grow"><strong>'+sk(skill)+'</strong><small>'+limits[i]+' '+tr("minutes")+
          '</small></div><span data-mock-timer="'+i+'"></span><button type="button" data-mock-section="'+i+'"'+(row.done?' disabled':'')+'>'+
          tr(row.done?"logged":row.end?"finishSection":"startSection")+'</button></div>';
      }).join("")+'</div><div class="actions spaced"><button type="button" data-copy-source class="primary">'+tr("logMock")+
      '</button><button type="button" data-reset-mock>'+tr("newMock")+'</button></div><p class="subtext" data-mock-status role="status"></p>';
    const source=root.querySelector("[data-mock-source]");
    const status=root.querySelector("[data-mock-status]");
    source.oninput=()=>{draft.source=source.value;writeDraft(draft);};
    root.querySelectorAll("[data-mock-section]").forEach(button=>button.onclick=()=>{
      if(!draft.source.trim()) {source.focus();status.textContent=tr("needSource");return;}
      const i=Number(button.dataset.mockSection), row=draft.sections[i];
      if(draft.sections.some((item,j)=>j!==i && item.end && !item.done && item.end>Date.now())) {
        status.textContent=tr("activeSection"); return;
      }
      if(row.end) return finish(i);
      row.start=Date.now();
      row.end=row.start+times[i]*60000;
      writeDraft(draft); draw();
    });
    root.querySelector("[data-copy-source]").onclick=()=>{
      if(!draft.source.trim() || !draft.sections.every(row=>row.done)) {
        status.textContent=tr("completeMock");return;
      }
      onComplete(draft.source.trim());
    };
    root.querySelector("[data-reset-mock]").onclick=()=>{
      if(draft.sections.some(row=>row.end) && !window.confirm(tr("resetMock"))) return;
      draft={source:"",sections:skills.map(()=>({}))};
      writeDraft(draft);draw();
    };
    update();
  };
  function update() {
    draft.sections.forEach((row,i)=>{
      const timer=root.querySelector('[data-mock-timer="'+i+'"]');
      if(row.done || !row.end) {timer.textContent="";return;}
      const remaining=row.end-Date.now();
      if(remaining<=0) finish(i);
      else timer.textContent=clock(remaining);
    });
  }
  draw();
  const tick=setInterval(update,500);
  return ()=>{active=false;clearInterval(tick);};
}
