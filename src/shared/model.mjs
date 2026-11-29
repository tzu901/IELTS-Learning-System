export const skills = ["Listening", "Reading", "Writing", "Speaking"];
export const mockMinutes = [30,60,60,14];
export const defaults = { lang: "en", hours: 18, target: 7.5, exam: "2027-05-01" };
export const profile = target => Object.fromEntries(skills.map((s,i) => [s, (i < 2 ? 8 : 7) + (target === 8 ? .5 : 0)]));
export function localDay(d = new Date()) {
  const pad = n => String(n).padStart(2, "0");
  return [d.getFullYear(), pad(d.getMonth()+1), pad(d.getDate())].join("-");
}
export function addDays(date, n) {
  const d = new Date(date + "T12:00:00");
  d.setDate(d.getDate() + n);
  return localDay(d);
}
export const daysBetween = (start,end) => Math.round((Date.parse(end + "T12:00:00Z") - Date.parse(start + "T12:00:00Z")) / 86400000);
export function dateText(day,lang,options={day:"numeric",month:"short",year:"numeric"}) {
  const date=new Date(day+"T12:00:00");
  return Number.isNaN(+date)?day:new Intl.DateTimeFormat(lang==="zh-TW"?"zh-TW":"en-GB",options).format(date);
}
export const overall = bands => Math.round(skills.reduce((sum,s) => sum + bands[s], 0) / 4 * 2) / 2;
export const sortedScores = rows => rows.filter(r=>r.kind === "score").sort((a,b) => b.data.taken.localeCompare(a.data.taken) || b.rev-a.rev);
export const freshScore = rows => sortedScores(rows).find(r => r.data.evidence === "unseen");
export const dueErrors = (rows,day) => rows.filter(r=>r.kind === "error" && r.data.due <= day).sort((a,b)=>a.data.due.localeCompare(b.data.due));

export const isVocabulary = row => row.kind === "error" && row.data.skill === "Vocabulary";
export const vocabularyKey = text => String(text ?? "").normalize("NFKC").trim().toLowerCase().replace(/\s+/g," ");

export function vocabularyCards(records, starter) {
  const saved = records.filter(row => isVocabulary(row) && row.data.cue && row.data.answer);
  const savedWords = new Set(saved.map(row=>vocabularyKey(row.data.cue)));
  const cards = starter.filter(word=>!savedWords.has(vocabularyKey(word.cue))).map(word=>({
    id:"vocab-starter-"+vocabularyKey(word.cue).replace(/[^a-z0-9]+/g,"-"),
    data:{...word,skill:"Vocabulary",source:"IELTS Study Desk",vocabNew:true,starter:true}
  }));
  return [...saved,...cards];
}

export function vocabularyQueue(bank, today, deck = "", newLimit = 6) {
  const sample = deck ? bank.filter(({data})=>deck==="atlas" ? data.atlas || data.deck==="atlas" : (data.deck || "personal")===deck) : bank;
  const due = sample.filter(({data})=>!data.vocabNew && data.due && data.due<=today)
    .sort((a,b)=>a.data.due.localeCompare(b.data.due));
  const introduced = bank.filter(({data})=>data.firstReviewed===today).length;
  const fresh = sample.filter(({data})=>data.vocabNew || !data.due);
  const remaining = Math.max(0,Math.min(30,Number(newLimit) || 0)-introduced);
  const cards = [...due,...fresh.slice(0,remaining)].slice(0,12);
  return {
    due:due.length, newCount:Math.max(0,cards.length-due.length), total:sample.length, cards
  };
}

const scheduler=fsrs(generatorParameters({enable_short_term:false,enable_fuzz:false,maximum_interval:60}));
const grades={again:Rating.Again,hard:Rating.Hard,good:Rating.Good,easy:Rating.Easy,known:Rating.Good};
export function rateVocabulary(data, rating, day, reviewedAt=new Date(day+"T12:00:00")) {
  const previous=Number(data.interval);
  const base=createEmptyCard(reviewedAt);
  const historical=data.lastReviewed && previous>0 ? {
    ...base, state:State.Review, stability:previous, difficulty:5,
    scheduled_days:previous, reps:1,last_review:new Date(data.lastReviewed+"T12:00:00")
  }:base;
  const card=scheduler.next(data.fsrs || historical,reviewedAt,grades[rating]).card;
  return {...data,vocabNew:false,interval:card.scheduled_days,due:localDay(card.due),fsrs:card,
    firstReviewed:data.firstReviewed || (data.vocabNew || !data.due ? day : null),lastReviewed:day,rating};
}

export function recentErrors(rows, day=localDay()) {
  const start=addDays(day,-29);
  return rows.filter(row=>row.kind==="error" && !isVocabulary(row) && (row.data.errorDate || row.date)>=start &&
    (row.data.errorDate || row.date)<=day);
}

export function priorities(rows, target, day=localDay()) {
  const latest = freshScore(rows), goals = profile(target);
  const recent=recentErrors(rows,day);
  const defaultOrder = ["Writing", "Speaking", "Reading", "Listening"];
  function weight(s) {
    const gap = latest ? Math.max(0, goals[s] - latest.data.bands[s]) : 0;
    const counts=new Map();
    for(const {data} of recent) {
      if(data.skill!==s) continue;
      const key=[data.questionType,data.cause].filter(Boolean).join(" · ");
      if(key) counts.set(key,(counts.get(key) || 0)+1);
    }
    const repeated=Math.max(0,...counts.values());
    return gap*4+Math.min(4,repeated)*.45;
  }
  return defaultOrder.sort((a,b)=>weight(b)-weight(a));
}

export function weekStart(day) {
  const weekday = new Date(day + "T12:00:00").getDay();
  return addDays(day, -((weekday+6)%7));
}

export function dayPlan(rows, settings, day) {
  const first = weekStart(day), offset = daysBetween(first,day);
  const total = Math.floor(settings.hours * 60 / 7) + (offset < settings.hours * 60 % 7 ? 1 : 0);
  if(!freshScore(rows)) return [["mock",mockMinutes.reduce((sum,minutes)=>sum+minutes,0)]];
  const ordered = priorities(rows,settings.target,day);
  // Four days revisit the largest gap. Rotate across the other three skills.
  const primary = ordered[offset % 2 === 0 ? 0 : 1 + Math.floor(offset/2)];
  const choices = ordered.filter(s=>s !== primary);
  const secondary = choices[offset % choices.length];
  const review = Math.max(2, Math.round(total * .12));
  const main = Math.round((total - review) * .57);
  return [[primary,main],[secondary,total-review-main],["review",review]];
}
import {createEmptyCard, fsrs, generatorParameters, Rating, State} from "ts-fsrs";


export function weeklyStudy(records,day) {
  const first=weekStart(day);
  const output=Array.from({length:7},(_,i)=>({date:addDays(first,i),seconds:0}));
  const counted=new Set(records.filter(row=>row.kind==="time").map(row=>row.id));
  for(const row of records) {
    const bucket=output.find(entry=>entry.date===row.date);
    if(!bucket)continue;
    if(row.kind==="time") bucket.seconds+=Number(row.data.seconds)||0;
    if(row.kind==="attempt" && !counted.has("time-drill-"+row.id)) bucket.seconds+=Number(row.data.elapsed)||0;
  }
  return output;
}

export function estimateBand(skill, correct, total) {
  const bands=skill==="Listening"?[[16,5],[23,6],[30,7],[35,8]]:
    skill==="Reading"?[[15,5],[23,6],[30,7],[35,8]]:null;
  if(total!==40 || !bands || !Number.isInteger(correct) || correct<0 || correct>total) return null;
  if(correct<bands[0][0]) return "<5";
  if(correct>35) return "≥8";
  const upper=bands.findIndex(([count])=>count>=correct);
  if(bands[upper][0]===correct) return bands[upper][1];
  const [[low,base],[high,next]]=bands.slice(upper-1,upper+1);
  return Math.round(2*(base+(next-base)*(correct-low)/(high-low)))/2;
}
