import {dayPlan, defaults, localDay, rateVocabulary} from "../../web/model.mjs";

const queue = new Map();
const listeners = new Set();
let state = {records:[],generation:0,ready:false,error:""};
let bootRequest;

export const readDesk = () => state;
export function subscribeDesk(listener) {
  listeners.add(listener);
  return ()=>listeners.delete(listener);
}
function emit(update) {
  state = {...state,...update};
  listeners.forEach(listener=>listener());
}
export async function request(path, payload) {
  const response = await fetch(path,{
    method:payload ? "POST":"GET",
    headers:{"X-Study-Request":"1","Content-Type":"application/json"},
    body:payload ? JSON.stringify(payload) : undefined
  });
  const body=await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(body.error || "HTTP "+response.status);
  return body;
}
export const snapshot = () => request("/api/state");
export const backups = () => request("/api/backups");
export const createBackup = () => request("/api/backups",{});
export function bootDesk() {
  if (!bootRequest) {
    emit({error:""});
    bootRequest=snapshot().then(result=>emit({...result,ready:true}),error=>emit({error:error.message}))
      .finally(()=>{bootRequest=undefined;});
  }
  return bootRequest;
}
function put(record) {
  const index=state.records.findIndex(row=>row.id===record.id);
  if(index===-1) state.records.push(record);
  else state.records[index]=record;
}
function payload(kind,data,id,date) {
  return {kind,data,id,date,expected:state.records.find(row=>row.id===id)?.rev || 0};
}
async function serial(id,write) {
  const pending=(queue.get(id) || Promise.resolve()).catch(()=>{}).then(write);
  queue.set(id,pending);
  try{return await pending;} finally{if(queue.get(id)===pending)queue.delete(id);}
}
export function save(kind,data,id=crypto.randomUUID(),day=localDay()) {
  return serial(id,()=>persist(kind,data,id,day));
}
async function persist(kind,data,id,day) {
  const result=await request("/api/record",payload(kind,data,id,day));
  put(result.record);
  emit({generation:Math.max(state.generation,result.generation)});
  return result.record;
}
export function review(row,rating,mode) {
  return serial(row.id,async()=>{
    const current=state.records.find(candidate=>candidate.id===row.id) || row;
    const now=new Date(),today=localDay(now);
    const data=rateVocabulary({...current.data,errorDate:current.data.errorDate || current.date},rating,today,now);
    const card=payload("error",data,row.id,today);
    const entry=payload("review",{cardId:row.id,skill:data.skill,rating,mode,due:data.due,at:now.toISOString()},crypto.randomUUID(),today);
    const result=await request("/api/review",{card,entry});
    put(result.record);
    put(result.entry);
    emit({generation:Math.max(state.generation,result.generation)});
    return result.record;
  });
}
export async function completePlanned(skill,day=localDay()) {
  const prefs={...defaults,...state.records.find(record=>record.id==="preferences")?.data};
  if(!dayPlan(state.records,prefs,day).some(([item])=>item===skill)) return;
  const id="plan-"+day+"-"+skill;
  if(state.records.find(row=>row.id===id)?.data.done) return;
  return save("plan",{day,skill,done:true},id,day);
}
export async function logStudy(skill,seconds,id,complete=false,day=localDay()) {
  seconds=Math.round(Number(seconds));
  if(Number.isFinite(seconds) && seconds>0) {
    const key="time-"+id;
    await serial(key,()=>{
      const existing=state.records.find(row=>row.id===key);
      if(!existing || existing.data.seconds<seconds) return persist("time",{skill,seconds},key,existing?.date || day);
    });
  }
  if(complete) await completePlanned(skill,day);
}
export async function restore(backup,expected) {
  const result=await request("/api/restore",typeof backup==="string"?{name:backup,expected}:{backup,expected});
  emit(result);
  return result;
}
