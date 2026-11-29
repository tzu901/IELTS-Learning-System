import { en, exercises } from "./studio-en.js";
import { zh } from "./studio-zh.js";
import { renderTracker } from "./programmes.js";
import { request } from "../src/shared/study-store.js";

const MAX_AUDIO_BYTES = 15 * 1024 * 1024;
const criteriaUrl = "https://ielts.org/take-a-test/your-results/ielts-scoring-in-detail";
const pendingDrafts = new Map();
const journalPrefix = "ielts-studio.unsaved.";
const ignoredWords = new Set("their there would could should about these those because which where while that this with from have were been they also into when them then more than very some many other people does your they are the and for one had who but its his her was our you".split(" "));

function storageRead(storage, key) {
  try { return JSON.parse(window[storage].getItem(key)); } catch { return null; }
}
function storageWrite(storage, key, value) {
  try {
    if (value === null) window[storage].removeItem(key);
    else window[storage].setItem(key, JSON.stringify(value));
    return true;
  } catch { return false; }
}
function draftData(ui, id) {
  return pendingDrafts.get(id)?.data || storageRead("localStorage", journalPrefix + id) ||
    ui.records.find(item => item.kind === "studio_draft" && item.id === id)?.data || {};
}
// Journal text synchronously before the debounced SQLite write. Recordings use a separate
// immutable record so a keystroke never rewrites a multi-megabyte attachment.
function stageDraft(ui, id, data, notify) {
  let entry = pendingDrafts.get(id);
  if (!entry) {
    entry = { data, revision: 0, timer: null, inFlight: null };
    pendingDrafts.set(id, entry);
  }
  entry.data = { ...data };
  entry.revision++;
  entry.notify = notify;
  entry.ui = ui;
  storageWrite("localStorage", journalPrefix + id, entry.data);
  clearTimeout(entry.timer);
  entry.timer = setTimeout(() => flushDraft(id), 650);
}
async function flushDraft(id) {
  const entry = pendingDrafts.get(id);
  if (!entry) return true;
  clearTimeout(entry.timer);
  if (entry.inFlight) { await entry.inFlight; return pendingDrafts.has(id) ? flushDraft(id) : true; }
  const revision = entry.revision;
  entry.inFlight = Promise.resolve().then(() => entry.ui.save("studio_draft", entry.data, id));
  try {
    await entry.inFlight;
    if (revision === entry.revision) {
      storageWrite("localStorage", journalPrefix + id, null);
      pendingDrafts.delete(id);
      entry.notify?.(true);
    }
  } catch {
    entry.notify?.(false);
    return false;
  } finally { entry.inFlight = null; }
  return revision === entry.revision || flushDraft(id);
}

export function analyseText(input) {
  const text = String(input ?? "").trim();
  const words = text.match(/[A-Za-z0-9]+(?:[’'-][A-Za-z0-9]+)*/g) || [];
  const sentences = text.split(/(?<=[.!?])\s+|\n+/).filter(part => /[A-Za-z]/.test(part));
  const counts = new Map();
  for (const word of words) {
    const lower = word.toLowerCase();
    if (lower.length >= 4 && !ignoredWords.has(lower) && /^[a-z]/.test(lower)) counts.set(lower, (counts.get(lower) || 0) + 1);
  }
  const repeated = [...counts].filter(([, count]) => count > 1).sort((a, b) => b[1] - a[1])[0];
  const longest = sentences.reduce((best, sentence) => sentence.length > best.length ? sentence : best, "");
  return { count: words.length, paragraphs: text ? text.split(/\n\s*\n/).length : 0, first: sentences[0] || "", longest, repeated };
}
function spoken(item) { return ["part1", "part2", "part3", "interview", "academicSpeech"].includes(item.type); }
function criteria(item) {
  if (item.type === "task1" || item.type === "task2") return [item.type === "task1" ? "achievement" : "response", "coherence", "lexical", "grammar"];
  if (["part1", "part2", "part3"].includes(item.type)) return ["fluency", "lexical", "grammar", "pronunciation"];
  return [];
}
function questionAt(item, turn) { return [item.question, ...(item.follow || [])][turn] ?? item.question; }
function validTurn(item, value) { return Number.isInteger(value) && value >= 0 && value <= (item.follow?.length || 0) ? value : 0; }
function tableText(table) { return [table.caption, table.headings.join(" | "), ...table.rows.map(row => row.join(" | "))].join("\n"); }
export function makeTutorPrompt(item, turn, response, lang) {
  const language = lang === "zh-TW" ? zh : en;
  const template = criteria(item).length ? (spoken(item) ? "tutorSpeaking" : "tutorWriting") : "tutorPhd";
  const source = item.table ? tableText(item.table) : item.extract;
  return [language[template], lang === "both" ? en.tutorBilingual : language.tutorLanguage,
    language.promptQuestion + "\n" + questionAt(item, turn),
    source ? language.promptEvidence + "\n" + source : "",
    language.promptDraft + "\n" + response].filter(Boolean).join("\n\n");
}
function clock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  return String(Math.floor(total / 60)).padStart(2, "0") + ":" + String(total % 60).padStart(2, "0");
}
function findClip(ui, id) {
  const row = id && ui.records.find(record => record.id === id && record.kind === "studio_audio");
  return row?.data?.hasAudio ? {...row.data,id} : null;
}
function safeWeb(value) {
  try { const url = new URL(value); return ["https:", "http:"].includes(url.protocol) ? url.href : ""; } catch { return ""; }
}
function sourceTable(table, esc) {
  return `<div class="scroll-table"><table lang="en"><caption>${esc(table.caption)}</caption><thead><tr>${table.headings.map(cell => `<th scope="col">${esc(cell)}</th>`).join("")}</tr></thead><tbody>${table.rows.map(row => `<tr><th scope="row">${esc(row[0])}</th>${row.slice(1).map(cell => `<td>${esc(String(cell))}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
function audioElement(clip, title, esc) {
  return clip ? `<button type="button" data-load-clip="${esc(clip.id)}">${esc(title)}</button><audio controls preload="none" hidden aria-label="${esc(title)}"></audio>` : "";
}
export function silenceCount(samples, sampleRate) {
  const windowSize=Math.max(1,Math.round(sampleRate*.05));
  let silent=0, speaking=false, pauses=0;
  // ponytail: RMS gate on one channel. Add a noise-floor calibration if room noise makes counts unreliable.
  for(let start=0;start<samples.length;start+=windowSize) {
    const end=Math.min(start+windowSize,samples.length);
    let energy=0;
    for(let i=start;i<end;i++)energy+=samples[i]*samples[i];
    if(energy/(end-start)<.000225) silent+=end-start;
    else {
      if(speaking && silent>sampleRate) pauses++;
      speaking=true;
      silent=0;
    }
  }
  return pauses;
}
export function speechMetrics(text,seconds) {
  const words=analyseText(text).count;
  return {rate:words && seconds>0?Math.round(words*60/seconds):null,
    fillers:(text.match(/\b(?:um+|uh+|erm|hmm|you know|i mean)\b/gi)||[]).length};
}
function renderFeedback(item, value, clip, L, esc, pauses) {
  const analysis = analyseText(value);
  const check = item.type === "task1" ? "chartAdvice" : item.type === "task2" ? "argumentAdvice" : spoken(item) ? "speakingAdvice" : "academicAdvice";
  let html = `<h3>${L("evidence")}</h3>`;
  if (analysis.first) {
    html += `<p><strong>${L("firstQuote")}</strong></p><blockquote lang="en">${esc(analysis.first)}</blockquote>
      <p>${L(check)}</p>`;
    if (analysis.longest !== analysis.first) html += `<p class="spaced"><strong>${L("longestQuote")}</strong></p><blockquote lang="en">${esc(analysis.longest)}</blockquote>`;
    html += `<p>${L(analyseText(analysis.longest).count >= 22 ? "longSentence" : "shortSentence")}</p>`;
    if (!spoken(item)) html += `<p>${analysis.paragraphs} ${L("paragraphs")}. ${L("paraAdvice")}</p>`;
    if (analysis.repeated) html += `<p><strong>${L("repeated")}</strong> · <span lang="en">${esc(analysis.repeated[0])}</span> (${analysis.repeated[1]} ${L("times")}). ${L("lexicalAdvice")}</p>`;
    if (item.minimum && analysis.count < item.minimum) html += `<p>${L("targetWords")} · ${item.minimum - analysis.count}</p>`;
  } else html += `<p>${L("noText")}</p>`;
  if(spoken(item) && (value.trim() || clip)){
    const metrics=speechMetrics(value,clip?.seconds);
    html+=`<p>${metrics.rate===null?"":metrics.rate+" "+L("wordsPerMinute")+" · "}${L("fillers")} ${metrics.fillers}${pauses!=null?" · "+L("longPauses")+" "+pauses:""}</p>`;
  }
  if (criteria(item).length) html += `<p class="hint">${L("insufficient")}</p>`;
  return html;
}
function sessionId() { return crypto.randomUUID(); }
function readBlob(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function renderStudio(root, ui, route) {
  const esc = ui.esc;
  const t = key => ui.t(en[key], zh[key]);
  const L = key => esc(t(key));
  const topics = exercises[route];
  const selectionKey = "ielts-studio.selection." + route;
  const selection = storageRead("sessionStorage", selectionKey) || {};
  let item = topics.find(topic => topic.id === selection.item) || topics[0];
  let turn = validTurn(item, selection.turn);
  let active = true;
  let context;
  let timer;
  let capture;
  let savingVersion = false;
  let trackerCleanup;
  let whisperAvailable=false;
  let analysed;
  const host = document.createElement("div");
  root.replaceChildren(host);
  host.innerHTML = `<header class="page-head"><h1>${L(route)}</h1></header>
    <div class="stack"><div data-practice></div>${route === "phd" ? '<div data-tracker></div>' : ""}</div>`;
  const panel = host.querySelector("[data-practice]");
  const $ = selector => panel.querySelector(selector);
  const current = ctx => active && context === ctx;
  function releaseAudio(container) {
    container.querySelectorAll("audio[src^='blob:']").forEach(audio=>{
      audio.pause();
      URL.revokeObjectURL(audio.src);
    });
  }
  async function getClip(id) {
    const response=await fetch("/api/audio?id="+encodeURIComponent(id),{headers:{"X-Study-Request":"1"}});
    if(!response.ok)throw Error(t("missingAudio"));
    return response.blob();
  }
  function bindAudio(container) {
    container.querySelectorAll("[data-load-clip]").forEach(button=>button.onclick=async()=>{
      const audio=button.nextElementSibling;
      button.disabled=true;
      try {
        const blob=await getClip(button.dataset.loadClip);
        if(!audio.isConnected)return;
        audio.src=URL.createObjectURL(blob);
        audio.hidden=false;
        button.hidden=true;
        await audio.play().catch(()=>{});
      } catch(error){ui.message(error.message,true);}
      finally{button.disabled=false;}
    });
  }
  async function logTimer(ctx,seconds,complete=false) {
    const skill=spoken(ctx.item)?"Speaking":route==="writing"?"Writing":"PhD";
    const id=ctx.data.timeId || ctx.data.audioId;
    try {
      if(id) await ui.logStudy(skill,seconds,"studio-"+id,complete,ctx.data.timeDay || ui.today());
      else if(complete) await ui.completePlanned(skill);
    } catch(error) {if(current(ctx))ui.message(error.message,true);}
  }
  function notice(key, ctx = context) {
    if (current(ctx) && $("[data-notice]")) $("[data-notice]").textContent = t(key);
  }
  function mark(ctx = context) {
    if (current(ctx)) {
      $("[data-draft-status]").textContent = t("pending");
      $("button[data-retry]").hidden = true;
    }
    stageDraft(ui, ctx.id, ctx.data, okay => {
      if (!current(ctx)) return;
      $("[data-draft-status]").textContent = t(okay ? "savedDraft" : "failed");
      $("button[data-retry]").hidden = okay;
    });
  }
  function versions(ctx = context) {
    return ui.records.filter(row => row.kind === route && row.data?.promptId === ctx.item.id && (row.data.turn || 0) === ctx.turn)
      .sort((a,b) => String(b.data.savedAt || b.date).localeCompare(String(a.data.savedAt || a.date)));
  }
  function remaining(ctx = context) {
    const data = ctx.data;
    return data.timerEnd ? Math.max(0, Math.min(data.timerRemaining, (data.timerEnd - Date.now()) / 1000)) : data.timerRemaining;
  }
  function stopTimer(ctx = context) {
    if (!ctx.data.timerEnd) return;
    const left = remaining(ctx);
    const elapsed=Math.max(0,ctx.data.timerRemaining-left);
    if(ctx.data.timerMode==="prep"){
      ctx.data.prepId ||= sessionId();
      ctx.data.prepSeconds=(ctx.data.prepSeconds || 0)+elapsed;
      void ui.logStudy("Speaking",ctx.data.prepSeconds,"prep-"+ctx.data.prepId).catch(error=>{
        if(current(ctx))ui.message(error.message,true);
      });
    }else{
      ctx.data.workSeconds+=elapsed;
      void logTimer(ctx,ctx.data.workSeconds,left===0);
    }
    ctx.data.timerRemaining = left;
    ctx.data.timerEnd = 0;
  }
  function showTimer() {
    const data = context.data;
    if (data.timerEnd && remaining() <= 0) {
      stopTimer(); mark();
      notice(data.timerMode === "prep" ? "prepFinished" : "doneTimer");
    }
    $("[data-clock]").textContent = clock(remaining());
    $("[data-timer-mode]").textContent = t(data.timerMode === "prep" ? "prepTimer" : "time");
    $("[data-start]").textContent = t(data.timerEnd ? "pause" : "start");
    $("[data-start]").disabled = !remaining();
  }
  function select(topic, step) {
    if (capture || savingVersion) { notice("audioBusy"); return; }
    stopTimer(); if (context.timerTouched) mark();
    void flushDraft(context.id);
    item = topic; turn = validTurn(item, step);
    storageWrite("sessionStorage", selectionKey, {item: item.id, turn});
    renderQuestion();
  }
  function renderQuestion() {
    releaseAudio(panel);
    const id = `studio-draft-${route}-${item.id}-${turn}`;
    const stored = draftData(ui, id);
    const duration = turn && spoken(item) ? 60 : item.seconds;
    context = { id, item, turn, duration, data: {
      promptId: item.id, turn, text: "", audioId: "", timerMode: "response", timerRemaining: duration,
      timerEnd: 0, workSeconds: 0, ...stored
    }};
    const ctx = context;
    ctx.timerTouched = Boolean(ctx.data.timerEnd);
    const data = ctx.data;
    const total = 1 + (item.follow?.length || 0);
    panel.innerHTML = `<div class="stack">
      <label>${L("exercise")}<select data-topic>${topics.map(topic => `<option value="${topic.id}" ${topic === item ? "selected" : ""}>${L(topic.id)}</option>`).join("")}</select></label>
      <div class="two-col">
        <section class="panel"><p class="eyebrow">${L(turn ? "followup" : "task")}${total > 1 ? " · " + (turn+1) + " / " + total : ""}</p>
        <h2 lang="en">${esc(item.title)}</h2>${item.extract ? `<blockquote lang="en">${esc(item.extract)}</blockquote>` : ""}
        <p lang="en">${esc(questionAt(item, turn))}</p>${item.table ? sourceTable(item.table, esc) : ""}
        <p class="small-note spaced">${L("original")}${item.minimum ? ` · ${L("minimum")} ${item.minimum} ${L("words")}` : ""}</p>
        ${total > 1 ? `<div class="actions"><button data-prev ${turn ? "" : "disabled"}>${L("previous")}</button><button data-next ${turn+1 < total ? "" : "disabled"}>${L("next")}</button></div>` : ""}
        <div class="spaced"><p class="eyebrow" data-timer-mode></p><div class="section-head"><strong class="metric-value" role="timer" data-clock></strong>
        <div class="actions"><button data-start></button><button data-reset>${L("reset")}</button></div></div>
        ${item.type === "part2" && !turn ? `<button data-prep>${L(data.timerMode === "prep" ? "answerTimer" : "prep")}</button>` : ""}</div></section>
        <section class="panel"><h2>${L(spoken(item) ? "transcript" : "write")}</h2>
        ${spoken(item) ? `<p class="hint">${L("micHint")}</p><div class="actions"><button data-record>${L("record")}</button><button data-stop disabled>${L("stop")}</button></div><div class="spaced" data-audio></div>
        <p class="hint">${L("transcriptHint")}</p>` : ""}
        <label><span class="sr-only">${L(spoken(item) ? "transcript" : "write")}</span><textarea lang="en" rows="10" data-text placeholder="${L("addText")}" maxlength="200000">${esc(data.text)}</textarea></label>
        <p class="muted"><span data-word-count></span> ${L("words")} · <span data-draft-status>${Object.keys(stored).length ? L("draftRecovery") : L("practice")}</span></p>
        <div class="actions"><button class="primary" data-save>${L("save")}</button><button data-feedback>${L("localReview")}</button><button hidden data-retry>${L("retry")}</button></div></section>
      </div><p data-notice role="status" aria-live="polite"></p>
      <section class="panel" data-feedback-panel hidden></section>
      <section class="panel"><h2>${L("history")}</h2><div data-history></div></section>
      <section class="panel"><details><summary>${L("rubric")}</summary>
      ${criteria(item).length ? `<ul>${criteria(item).map(key => `<li>${L(key)}</li>`).join("")}</ul><a href="${criteriaUrl}" target="_blank" rel="noreferrer">${L("official")}</a>` : L("criteriaPhd")}</details>
      <details data-tutor><summary>${L("tutor")}</summary><p class="hint">${L("tutorHelp")}</p>
      <textarea aria-label="${L("tutor")}" readonly rows="6" data-prompt></textarea><button class="spaced" data-copy>${L("copy")}</button></details></section></div>`;
    updateText();
    showTimer();
    renderAudio();
    renderHistory();
    $("[data-topic]").onchange = event => {
      const next = topics.find(topic => topic.id === event.target.value);
      if (capture) event.target.value = item.id;
      if (next) select(next, 0);
    };
    if ($("[data-next]")) {
      $("[data-next]").onclick = () => select(item, turn+1);
      $("[data-prev]").onclick = () => select(item, turn-1);
    }
    $("[data-text]").oninput = event => {
      data.text = event.target.value; mark(); updateText();
      if ($("[data-version]")) renderComparison();
    };
    $("[data-start]").onclick = () => {
      ctx.timerTouched = true;
      if (data.timerEnd) stopTimer();
      else {
        data.timeId ||= sessionId();
        data.timeDay ||= ui.today();
        data.timerEnd = Date.now() + data.timerRemaining * 1000;
      }
      showTimer(); mark();
    };
    $("[data-reset]").onclick = () => {
      ctx.timerTouched = true;
      stopTimer(); data.timerRemaining = data.timerMode === "prep" ? 60 : duration;
      if(data.timerMode!=="prep") {data.timeId=sessionId();data.timeDay=ui.today();data.workSeconds=0;}
      else {data.prepId=sessionId();data.prepSeconds=0;}
      showTimer(); mark();
    };
    if ($("[data-prep]")) $("[data-prep]").onclick = event => {
      ctx.timerTouched = true; stopTimer();
      data.timerMode = data.timerMode === "prep" ? "response" : "prep";
      data.timeId ||= sessionId(); data.timeDay ||= ui.today();
      if(data.timerMode==="prep"){data.prepId=sessionId();data.prepSeconds=0;}
      data.timerRemaining = data.timerMode === "prep" ? 60 : duration;
      data.timerEnd = Date.now() + data.timerRemaining * 1000;
      event.target.textContent = t(data.timerMode === "prep" ? "answerTimer" : "prep");
      showTimer(); mark();
    };
    $("[data-retry]").onclick = () => { mark(); void flushDraft(ctx.id); };
    $("[data-feedback]").onclick = () => {
      const box = $("[data-feedback-panel]");
      box.hidden = false; updateText();
      box.scrollIntoView({block: "nearest"});
    };
    $("[data-save]").onclick = saveVersion;
    $("[data-copy]").onclick = async () => {
      const input = $("[data-prompt]");
      try { await navigator.clipboard.writeText(input.value); notice("copied", ctx); }
      catch { if (current(ctx)) { input.focus(); input.select(); notice("copyManual", ctx); } }
    };
    if (spoken(item)) {
      $("[data-record]").onclick = startRecording;
      $("[data-stop]").onclick = stopRecording;
    }
  }
  function updateText() {
    $("[data-word-count]").textContent = analyseText(context.data.text).count;
    $("[data-prompt]").value = makeTutorPrompt(item, turn, context.data.text, ui.lang);
    const feedback = $("[data-feedback-panel]");
    const clip=findClip(ui,context.data.audioId);
    if (!feedback.hidden) feedback.innerHTML = renderFeedback(item, context.data.text, clip, L, esc,
      analysed?.id===clip?.id ? analysed?.count : null);
  }
  function renderAudio() {
    const holder=$("[data-audio]");
    if(!holder)return;
    const ctx=context;
    const clip=findClip(ui,ctx.data.audioId);
    releaseAudio(holder);
    holder.innerHTML=clip?`<p>${L("speechTime")} · ${clock(clip.seconds)}</p><div class="actions">${audioElement(clip,t("playAudio"),esc)}
      <button type="button" data-analyse-clip>${L("measurePauses")}</button>
      ${whisperAvailable?`<button type="button" data-transcribe>${L("transcribe")}</button>`:""}</div>`:
      ctx.data.audioId?L("missingAudio"):"";
    if(!clip)return;
    bindAudio(holder);
    const measure=holder.querySelector("[data-analyse-clip]");
    measure.onclick=async()=>{
      measure.disabled=true;
      let audioContext;
      try{
        const blob=await getClip(clip.id);
        audioContext=new AudioContext();
        const samples=await audioContext.decodeAudioData(await blob.arrayBuffer());
        if(!current(ctx) || ctx.data.audioId!==clip.id)return;
        analysed={id:clip.id,count:silenceCount(samples.getChannelData(0),samples.sampleRate)};
        $("[data-feedback-panel]").hidden=false;
        updateText();
      } catch{ui.message(t("analysisFailed"),true);}
      finally{measure.disabled=false;void audioContext?.close().catch(()=>{});}
    };
    const transcription=holder.querySelector("[data-transcribe]");
    if(transcription)transcription.onclick=async()=>{
      transcription.disabled=true;
      const previous=ctx.data.text;
      const replace=previous.trim() && !window.confirm(t("replaceTranscript"));
      if(replace){transcription.disabled=false;return;}
      try{
        const {text}=await request("/api/transcribe",{id:clip.id});
        if(!current(ctx) || ctx.data.audioId!==clip.id)return;
        if(ctx.data.text!==previous){ui.message(t("transcriptChanged"),true);return;}
        if(!text?.trim()){ui.message(t("transcriptEmpty"),true);return;}
        const field=$("[data-text]");
        field.value=text;
        field.dispatchEvent(new Event("input",{bubbles:true}));
      }catch(error){ui.message(error.message,true);}
      finally{transcription.disabled=false;}
    };
  }
  async function saveVersion() {
    const ctx = context, data = ctx.data;
    if (savingVersion) return;
    if (capture) { notice("audioBusy"); return; }
    if (!data.text.trim() && !data.audioId) { notice("emptyResponse"); return; }
    const latest = versions()[0]?.data;
    if (latest && latest.text === data.text && (latest.audioId || "") === data.audioId) { notice("unchanged"); return; }
    savingVersion = true;
    $("[data-save]").disabled = true; notice("saving");
    const measured = data.workSeconds + (data.timerEnd && data.timerMode !== "prep" ? data.timerRemaining - remaining() : 0);
    const clip = findClip(ui, data.audioId);
    const seconds = Math.round(Math.max(measured, clip?.seconds || 0));
    const savedAt = new Date().toISOString();
    const versionData = {promptId: item.id, turn, title: item.title, question: questionAt(item, turn), skill: route,
      type: item.type, text: data.text, audioId: data.audioId || "", wordCount: analyseText(data.text).count,
      elapsedSeconds: seconds, minutes: seconds / 60, savedAt, status: "completed", provenance: "original"};
    if (spoken(item)) versionData.transcript = data.text;
    try {
      await ui.save(route, versionData, "studio-version-" + sessionId());
      await logTimer(ctx,seconds,true);
      if (current(ctx)) { renderHistory(); notice("savedVersion"); }
    } catch { notice("failed", ctx); }
    finally { savingVersion = false; if (current(ctx)) $("[data-save]").disabled = false; }
  }
  function renderHistory() {
    const list = versions();
    const box = $("[data-history]");
    releaseAudio(box);
    if (!list.length) { box.innerHTML = `<p class="muted">${L("emptyHistory")}</p>`; return; }
    box.innerHTML = `<label>${L("compare")}<select data-version>${list.map((row,index) => `<option value="${esc(row.id)}">${L("version")} ${list.length-index} · ${esc(row.date)} · ${Number(row.data.wordCount) || 0} ${L("words")}</option>`).join("")}</select></label>
      <div data-comp></div><div data-reviews></div>`;
    $("[data-version]").onchange = () => { renderComparison(); renderReviews(); };
    renderComparison(); renderReviews();
  }
  function selectedVersion() { return versions().find(row => row.id === $("[data-version]")?.value); }
  function renderComparison() {
    const selected = selectedVersion();
    if (!selected) return;
    const prior = selected.data;
    const now = context.data;
    const delta = analyseText(now.text).count - analyseText(prior.text).count;
    const comparison=$("[data-comp]");
    releaseAudio(comparison);
    comparison.innerHTML = `<div class="two-col spaced">
      <div><h3>${L("earlier")}</h3><p class="record-copy" lang="en">${esc(prior.text || "") || L("noVersionText")}</p></div>
      <div><h3>${L("current")}</h3><p class="record-copy" lang="en">${esc(now.text || "") || L("noVersionText")}</p></div></div>
      <p class="hint spaced">${L("change")} · ${delta > 0 ? "+" : ""}${delta} ${L("words")}
      ${spoken(item) && (prior.audioId || now.audioId) ? " · " + L(prior.audioId === now.audioId ? "sameAudio" : "changeAudio") : ""}</p>
      ${prior.audioId ? audioElement(findClip(ui, prior.audioId), t("checkSpeech"), esc) || L("missingAudio") : ""}`;
    bindAudio(comparison);
  }
  function renderReviews() {
    const holder = $("[data-reviews]");
    const row = selectedVersion();
    const keys = criteria(item);
    if (!row || !keys.length) { holder.innerHTML = ""; return; }
    const reviews = ui.records.filter(record => record.kind === "studio_review" && record.data?.versionId === row.id);
    const options = keys.filter(key => !["fluency", "pronunciation"].includes(key) || findClip(ui, row.data.audioId));
    holder.innerHTML = `<details class="spaced"><summary>${L("review")}</summary>
      <p class="hint">${L("reviewHint")}</p>${reviews.length ? `<ul>${reviews.map(({data}) => `<li><strong>${L(data.criterion in en ? data.criterion : "criterion")} · ${esc(String(data.low))}–${esc(String(data.high))}</strong> · ${esc(data.reviewer)}<blockquote>${esc(data.evidence)}</blockquote></li>`).join("")}</ul>` : `<p class="muted">${L("noAssessment")}</p>`}
      <form data-grade><div class="fields"><label>${L("criterion")}<select name="criterion">${options.map(key => `<option value="${key}">${L(key)}</option>`).join("")}</select></label>
      <label>${L("low")}<input type="number" name="low" min="0" max="9" step="0.5" required></label>
      <label>${L("high")}<input type="number" name="high" min="0" max="9" step="0.5" required></label></div>
      <label>${L("reviewer")}<input name="reviewer" maxlength="160" required></label><label>${L("cite")}<textarea name="evidence" rows="2" maxlength="10000" required></textarea></label>
      <button>${L("reviewSave")}</button><p role="status" data-grade-status></p></form></details>`;
    const form = holder.querySelector("form");
    form.onsubmit = async event => {
      event.preventDefault();
      const {criterion,reviewer,evidence,low,high} = Object.fromEntries(new FormData(form));
      const message = form.querySelector("[data-grade-status]");
      if (!reviewer.trim() || !evidence.trim() || !options.includes(criterion) || Number(low) > Number(high)) { message.textContent = t("reviewInvalid"); return; }
      const ctx = context;
      const submit = form.querySelector("button");
      submit.disabled = true;
      try {
        await ui.save("studio_review", {versionId: row.id, skill: route, criterion, reviewer: reviewer.trim(), evidence: evidence.trim(), low: Number(low), high: Number(high), scoreType: "estimate"});
        if (current(ctx) && selectedVersion()?.id === row.id) { renderReviews(); holder.querySelector("details").open = true; notice("reviewSaved"); }
      } catch { message.textContent = t("failed"); }
      finally { submit.disabled = false; }
    };
  }

  function updateMicButtons() {
    if (!active || !$("[data-record]")) return;
    $("[data-record]").disabled = Boolean(capture) || unsavedTakes.has(context.id);
    $("[data-stop]").disabled = !capture || capture.recorder?.state !== "recording";
    $("[data-topic]").disabled = Boolean(capture);
    $("[data-save]").disabled = Boolean(capture) || unsavedTakes.has(context.id);
    if ($("[data-next]")) {
      $("[data-next]").disabled = Boolean(capture) || turn >= item.follow.length;
      $("[data-prev]").disabled = Boolean(capture) || !turn;
    }
  }
  async function persistTake(ctx, take) {
    if (take.persisting) return;
    take.persisting = true;
    if (current(ctx)) { notice("saving"); showTakeRecovery(ctx); }
    try {
      const audio = await readBlob(take.blob);
      await ui.save("studio_audio", {audio, seconds: take.seconds, promptId: ctx.item.id, turn: ctx.turn, mime: take.blob.type}, take.audioId);
      // A navigation or language switch can create a newer edit context meanwhile.
      // Merge only the new audio reference into its latest journal or persisted draft.
      const data = current(ctx) ? ctx.data : { ...ctx.data, ...draftData(ui, ctx.id) };
      data.audioId = take.audioId;
      void logTimer(current(ctx)?ctx:{...ctx,data},Math.max(data.workSeconds || 0,take.seconds),true);
      if (current(ctx)) mark(ctx);
      else stageDraft(ui, ctx.id, data);
      const ok = await flushDraft(ctx.id);
      if (!ok) throw new Error("Could not link the recording to its draft");
      unsavedTakes.delete(ctx.id);
      URL.revokeObjectURL(take.url);
      window.dispatchEvent(new CustomEvent("studio-clip", {detail: {id: ctx.id, audioId: take.audioId}}));
      if (current(ctx)) { renderAudio(); notice("audioSaved"); }
    } catch { if (current(ctx)) { notice("audioFail"); showTakeRecovery(ctx); } }
    finally {
      take.persisting = false;
      if (current(ctx)) { if (unsavedTakes.has(ctx.id)) showTakeRecovery(ctx); updateMicButtons(); }
    }
  }
  function showTakeRecovery(ctx = context) {
    const take = unsavedTakes.get(ctx.id);
    if (!take || !current(ctx)) return;
    const tooLarge = take.blob.size > MAX_AUDIO_BYTES;
    const box = $("[data-audio]");
    box.innerHTML = `<p role="status">${L(take.persisting ? "saving" : tooLarge ? "audioLimit" : "audioFail")}</p>
      <audio controls aria-label="${L("audio")}" src="${esc(take.url)}"></audio><div class="actions">
      <a class="button" href="${esc(take.url)}" download="speaking-take.${take.blob.type.includes("mp4") ? "m4a" : take.blob.type.includes("ogg") ? "ogg" : "webm"}">${L("download")}</a>
      ${tooLarge ? "" : `<button data-retry-audio ${take.persisting ? "disabled" : ""}>${L("retryAudio")}</button>`}
      <button data-discard-audio ${take.persisting ? "disabled" : ""}>${L("discardTake")}</button></div>`;
    const retry = box.querySelector("[data-retry-audio]");
    if (retry) retry.onclick = () => persistTake(ctx, take);
    box.querySelector("[data-discard-audio]").onclick = () => {
      if (!window.confirm(t("confirmDiscard"))) return;
      URL.revokeObjectURL(take.url); unsavedTakes.delete(ctx.id); renderAudio(); updateMicButtons();
    };
  }
  async function startRecording() {
    const ctx = context;
    if (capture || unsavedTakes.has(ctx.id)) return;
    const take = {ctx, stream: null, recorder: null, cancelled: false};
    capture = take; updateMicButtons(); notice("beginning");
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) throw new Error("Microphone unsupported");
      take.stream = await navigator.mediaDevices.getUserMedia({audio: true});
      if (take.cancelled || !current(ctx)) { take.stream.getTracks().forEach(track => track.stop()); return; }
      const recorder = new MediaRecorder(take.stream, { audioBitsPerSecond: 32000 });
      take.recorder = recorder;
      const chunks = [];
      let size = 0;
      recorder.ondataavailable = event => {
        if (!event.data.size) return;
        chunks.push(event.data); size += event.data.size;
        if (size > MAX_AUDIO_BYTES && recorder.state === "recording") stopRecording();
      };
      recorder.onstop = async () => {
        take.stream.getTracks().forEach(track => track.stop());
        const blob = new Blob(chunks, {type: recorder.mimeType || chunks[0]?.type || "audio/webm"});
        try {
          if (!blob.size) { notice("audioError", ctx); return; }
          const clip = {blob, url: URL.createObjectURL(blob), seconds: Math.max(1, Math.round(((take.stopped || Date.now())-take.started)/1000)), audioId: "studio-audio-" + sessionId()};
          unsavedTakes.set(ctx.id, clip);
          if (blob.size <= MAX_AUDIO_BYTES) await persistTake(ctx, clip);
          else { notice("audioLimit", ctx); showTakeRecovery(ctx); }
        } finally {
          if (capture === take) capture = null;
          updateMicButtons();
        }
      };
      recorder.onerror = () => { notice("audioError", ctx); stopRecording(); };
      take.started = Date.now();
      recorder.start(1000); updateMicButtons(); notice("recording");
    } catch {
      take.stream?.getTracks().forEach(track => track.stop());
      if (capture === take) capture = null;
      updateMicButtons(); notice("audioError", ctx);
    }
  }
  function stopRecording() {
    if (!capture) return;
    capture.cancelled = true;
    if (capture.recorder?.state === "recording") {
      capture.stopped = Date.now(); capture.recorder.stop();
      capture.stream?.getTracks().forEach(track => track.stop());
      notice("saving", capture.ctx); updateMicButtons();
    }
  }
  function onClip(event) {
    if (active && event.detail.id === context.id) {
      context.data.audioId = event.detail.audioId;
      renderAudio(); updateText(); if ($("[data-version]")) renderComparison(); updateMicButtons();
    }
  }
  function warnOnClose(event) {
    if (capture || unsavedTakes.size) { event.preventDefault(); event.returnValue = ""; }
  }
  renderQuestion();
  if(route!=="writing") request("/api/transcribe").then(({whisper})=>{
    if(active && whisper){whisperAvailable=true;renderAudio();}
  }).catch(()=>{});
  showTakeRecovery(); updateMicButtons();
  timer = setInterval(() => { if (active) showTimer(); }, 350);
  window.addEventListener("studio-clip", onClip); window.addEventListener("beforeunload", warnOnClose);
  if (route === "phd") trackerCleanup = renderTracker(host.querySelector("[data-tracker]"), ui, t, L);
  return () => {
    const ctx = context;
    stopRecording(); if (ctx.data.timerEnd) { stopTimer(); mark(); }
    active = false; clearInterval(timer);
    releaseAudio(panel);
    window.removeEventListener("studio-clip", onClip); window.removeEventListener("beforeunload", warnOnClose);
    trackerCleanup?.(); void flushDraft(ctx.id);
  };
}
const unsavedTakes = new Map();
