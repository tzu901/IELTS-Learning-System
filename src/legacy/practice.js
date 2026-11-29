import { en, drills, passages, segments, officialLinks } from './practice-en.js';
import { zh } from './practice-zh.js';

import {addDays,vocabularyKey} from "../shared/model.mjs";

const sampleAudio = new URL('./audio/spring-survey.wav', import.meta.url).href;
const selectedFiles = new Map();
const liveDrafts = new Map();
const currentViews = new Map();
const normalized = vocabularyKey;
const mmss = seconds => `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const translate = (ui, key) => ui.t(en[key], zh[key]);
const readingCause = [0, 1, 2, 3, 4, 5, 6, 7], listeningCause = [7, 8, 9, 10, 11, 1, 0, 6];

export function markAnswers(questions, answers) {
  return questions.map((q, i) => q.key.some(key => normalized(key) === normalized(answers[i])));
}

export function parseTranscript(text, duration) {
  const rows = String(text).split(/\r?\n/).filter(line => line.trim()).map(line => {
    const match = line.trim().match(/^(\d{1,4}):([0-5]\d)(?:\.(\d{1,3}))?\s+(.+)$/);
    if (!match) throw Error('Invalid transcript');
    return [Number(match[1]) * 60 + Number(match[2]) + Number(`0.${match[3] || 0}`), match[4].trim()];
  });
  if (!rows.length || !Number.isFinite(duration) || rows.some(([time], i) => time >= duration || (i && time <= rows[i-1][0]))) throw Error('Invalid transcript');
  return rows;
}

function getDraft(route) {
  if (liveDrafts.has(route)) return liveDrafts.get(route);
  try {
    const draft = JSON.parse(sessionStorage.getItem('practice-v1-' + route));
    if (draft && ['exam', 'learning'].includes(draft.conditions) && Array.isArray(draft.answers) && Number.isFinite(draft.start)) {
      liveDrafts.set(route, draft);
      return draft;
    }
  } catch { /* The in-memory session still works when storage is unavailable. */ }
  return null;
}
function putDraft(route, draft) {
  if (draft) liveDrafts.set(route, draft);
  else liveDrafts.delete(route);
  try {
    if (draft) sessionStorage.setItem('practice-v1-' + route, JSON.stringify(draft));
    else sessionStorage.removeItem('practice-v1-' + route);
  } catch { /* Storage restrictions do not prevent submission to the local desk. */ }
}
function header(title, description = '') {
  return `<header class="page-head"><h1>${title}</h1>${description ? `<p class="muted">${description}</p>` : ''}</header>`;
}
function atlasCard(route, tr) {
  return `<article class="panel"><h2>${tr(route === 'reading' ? 'atlasReading' : 'atlasListening')}</h2><p class="muted">${tr(route === 'reading' ? 'atlasReadHelp' : 'atlasListenHelp')}</p><a class="button" href="/atlas/index.html" target="_blank" rel="noopener noreferrer">${tr('openAtlas')} ↗</a></article>`;
}
function highlight(text, excerpt, esc) {
  const i = text.indexOf(excerpt);
  return i < 0 ? esc(text) : esc(text.slice(0,i)) + '<mark>' + esc(excerpt) + '</mark>' + esc(text.slice(i + excerpt.length));
}
function causePicker(indices, ui) {
  return `<label>${translate(ui,'cause')}<select required name="cause"><option value="">${translate(ui,'chooseCause')}</option>${indices.map(i => `<option value="${i}">${ui.t(en.causeLabels[i], zh.causeLabels[i])}</option>`).join('')}</select></label>`;
}
function localStatus(box, text) {
  const node = box.querySelector('[data-status]');
  if (node) node.textContent = text;
}
function wordTokens(text) {
  return String(text).toLowerCase().replace(/[’‘]/g,"'").match(/[a-z0-9]+(?:'[a-z0-9]+)*/g) || [];
}

// Longest common subsequence keeps insertions or omissions from shifting every later word.
export function compareWords(expected, answer) {
  const words = wordTokens(expected), heard = wordTokens(answer);
  if (words.length > 500 || heard.length > 500) return { exact: words.join(' ') === heard.join(' '), words, matching: [] };
  const lengths = Array.from({length:words.length + 1}, () => new Uint16Array(heard.length + 1));
  for (let i = words.length-1; i >= 0; i--) {
    for (let j = heard.length-1; j >= 0; j--) {
      lengths[i][j] = words[i] === heard[j] ? 1 + lengths[i+1][j+1] : Math.max(lengths[i+1][j], lengths[i][j+1]);
    }
  }
  let i=0, j=0;
  const matching = [];
  while (i < words.length && j < heard.length) {
    if (words[i] === heard[j]) { matching.push(i); i++; j++; }
    else if (lengths[i+1][j] >= lengths[i][j+1]) i++;
    else j++;
  }
  return { exact: lengths[0][0] === words.length && words.length === heard.length, words, matching };
}

export async function renderPractice(root, ui, route) {
  if (route === 'library') return renderLibrary(root, ui);
  const drill = drills[route];
  if (!drill) throw Error('Unknown practice route.');
  const tr = key => translate(ui, key), esc = ui.esc;
  const reading = route === 'reading';
  let cleanupScreen = () => {}, disposed = false;
  const switchPage = (page, draw) => {
    if (disposed) return;
    cleanupScreen();
    cleanupScreen = () => {};
    currentViews.set(route, page);
    draw();
  };
  const attempts = () => ui.records.filter(r => r.kind === 'attempt' && r.data.source === drill.source);

  function home() {
    const history = [...attempts()].reverse();
    root.innerHTML = header(tr(route)) + `<div class="stack">
      <section class="panel pp-feature"><div class="eyebrow">${tr('original')}</div><h2 lang="en">${drill.title}</h2>
      <p class="muted">${tr(route + 'Meta')}${reading ? '' : ' · ' + tr('sampleVoice')}</p>
      <div class="two-col pp-modes">
      <div><h3>${tr('learning')}</h3><p class="muted">${tr(reading ? 'learnRead' : 'learnListen')}</p><button class="primary" data-start="learning">${tr('startLearn')}</button></div>
      <div><h3>${tr('test')}</h3><p class="muted">${tr(reading ? 'testRead' : 'testListen')}</p><button data-start="exam">${tr('startTest')}</button></div></div></section>
      <div class="${reading ? 'stack' : 'two-col'}">${atlasCard(route,tr)}
      ${reading ? '' : `<section class="panel"><h2>${tr('lab')}</h2><p class="muted">${tr('labIntro')}</p><button data-lab>${tr('builtinLab')}</button></section>`}</div>
      ${history.length ? `<section class="panel"><h2>${tr('history')}</h2>` + history.map(r => `<div class="result-row"><div class="grow"><strong>${esc(r.data.correct)} / ${esc(r.data.total)}</strong> · ${tr(r.data.mode === 'repeat' ? 'repeat' : 'first')}<small>${esc(r.date)} · ${tr(r.data.conditions === 'exam' ? 'test' : 'learning')}</small></div>${Array.isArray(r.data.answers) ? `<button data-review="${esc(r.id)}">${tr('reviewAttempt')}</button>` : ''}</div>`).join('') + '</section>' : ''}</div>`;
    for (const button of root.querySelectorAll('[data-start]')) button.onclick = () => {
      const draft = { id:crypto.randomUUID(), start:Date.now(), conditions:button.dataset.start, answers:drill.questions.map(() => ''), played:false };
      putDraft(route, draft);
      switchPage('run', () => run(draft));
    };
    for (const button of root.querySelectorAll('[data-review]')) button.onclick = () => {
      const record = history.find(r => r.id === button.dataset.review);
      switchPage({review:record.id}, () => review(record));
    };
    const lab = root.querySelector('[data-lab]');
    if (lab) lab.onclick = () => switchPage('lab', workshop);
  }

  function run(draft) {
    const exam = draft.conditions === 'exam', label = key => exam ? en[key] : tr(key);
    let busy = false, active = true;
    const deadline = draft.start + drill.minutes * 60_000;
    root.innerHTML = header(drill.title) + `<div class="stack">
      <div class="pp-sessionbar"><span>${label(exam ? 'test' : 'learning')}</span>${exam ? `<span>${label('timer')} <strong data-time></strong></span>` : ''}</div>
      <div class="${reading ? 'two-col pp-exam' : 'stack'}">
      ${reading ? `<article class="panel pp-passage" lang="en"><h2>Passage</h2>${passages.map((p,i) => `<p><b>${'ABC'[i]}</b> <span data-paragraph="${i}">${p}</span></p>`).join('')}${!exam?'<button type="button" data-save-selection hidden>'+ui.t('Add selected word','將所選文字加入單字庫')+'</button>':''}</article>` : `<section class="panel"><h2>${exam ? 'Recording' : tr('audio')}</h2>
       <audio data-audio preload="auto" ${exam ? '' : 'controls'} src="${sampleAudio}"></audio>
       ${exam ? `<button data-play ${draft.played ? 'disabled' : ''}>${label(draft.played ? 'played' : 'playOnce')}</button>` : `<label>${tr('speed')} ${speedSelect()}</label>`}
       <p data-audio-status role="status"></p></section>`}
      <form class="panel" data-answers><h2>${exam ? 'Questions' : ui.t('Questions','題目')}</h2><p>${label(reading ? 'directionsRead' : 'directionsListen')}</p>
      ${drill.questions.map((q,i) => `<div class="pp-question" lang="en"><label for="pp-q${i}">${i+1}. ${q.prompt}</label><small>${q.rule}</small>
       ${q.options ? `<select id="pp-q${i}" name="q${i}"><option value="">${label('choose')}</option>${q.options.map(o => `<option ${draft.answers[i] === o ? 'selected' : ''}>${o}</option>`).join('')}</select>` : `<input id="pp-q${i}" autocomplete="off" spellcheck="false" name="q${i}" maxlength="160" value="${esc(draft.answers[i])}">`}</div>`).join('')}
       <button class="primary" data-submit>${label('submit')}</button><p role="status" data-status></p></form></div></div>`;
    const form = root.querySelector('[data-answers]');
    const audio = root.querySelector('audio');
    const play = root.querySelector('[data-play]');
    const wordButton=root.querySelector("[data-save-selection]");
    let wordDraft;
    function selectWord() {
      const selection=window.getSelection();
      if(!selection || selection.isCollapsed || !selection.rangeCount) return;
      const element=selection.getRangeAt(0).commonAncestorContainer;
      const paragraph=(element.nodeType===Node.ELEMENT_NODE?element:element.parentElement)?.closest("[data-paragraph]");
      const cue=selection.toString().trim();
      if(!paragraph || !root.contains(paragraph) || !/^[\p{L}][\p{L}\p{N} ’'-]{0,79}$/u.test(cue)) return;
      const text=passages[Number(paragraph.dataset.paragraph)];
      const prefix=selection.getRangeAt(0).cloneRange();
      prefix.selectNodeContents(paragraph);
      prefix.setEnd(selection.getRangeAt(0).startContainer,selection.getRangeAt(0).startOffset);
      const example=new Intl.Segmenter("en",{granularity:"sentence"}).segment(text).containing(prefix.toString().length)?.segment.trim() || text;
      wordDraft={cue,example,source:drill.source};
      wordButton.textContent=ui.t("Add “"+cue+"” to vocabulary","將「"+cue+"」加入單字庫");
      wordButton.hidden=false;
    }
    if(wordButton) {
      wordButton.onclick=()=>{if(wordDraft)ui.stageWord(wordDraft);};
      document.addEventListener("selectionchange",selectWord);
    }
    if (play) {
      play.onclick = async () => {
        if (draft.played) return;
        play.disabled = true;
        try {
          await audio.play();
          draft.played = true; putDraft(route, draft); play.textContent = en.playing;
        } catch { play.disabled = false; root.querySelector('[data-audio-status]').textContent = en.badAudio; }
      };
      audio.onended = () => { play.textContent = en.played; };
    }
    if (audio && !exam) root.querySelector('[data-speed]').onchange = e => { audio.playbackRate = Number(e.target.value); };
    if (audio) audio.onerror = () => { const msg = root.querySelector('[data-audio-status]'); if (msg) msg.textContent = label('badAudio'); };
    form.oninput = event => {
      if (draft.ended || (exam && Date.now() >= deadline)) { submit(); return; }
      const index = drill.questions.findIndex((_,i) => `q${i}` === event.target.name);
      if (index >= 0) { draft.answers[index] = event.target.value; putDraft(route, draft); }
    };
    form.onsubmit = e => { e.preventDefault(); submit(); };
    let tick;
    const submit = async () => {
      if (busy) return;
      busy = true;
      draft.ended ||= exam ? Math.min(Date.now(), deadline) : Date.now();
      putDraft(route,draft);
      audio?.pause();
      clearInterval(tick);
      const flags = markAnswers(drill.questions, draft.answers);
      const data = { skill:drill.skill, source:drill.source, correct:flags.filter(Boolean).length, total:flags.length,
        mode:attempts().some(r => r.id !== draft.id) ? 'repeat' : 'first', conditions:draft.conditions, answers:[...draft.answers],
        elapsed:Math.max(0, Math.floor((draft.ended - draft.start)/1000)), expired:exam && draft.ended >= deadline };
      for (const field of form.elements) field.disabled = true;
      try {
        await ui.save('attempt',data,draft.id);
        await ui.logStudy(drill.skill,data.elapsed,"drill-"+draft.id,true);
        putDraft(route,null);
        if (active) switchPage({review:draft.id}, () => review({id:draft.id,data}));
      } catch {
        busy = false;
        if (!active) return;
        const submitButton = form.querySelector('[data-submit]');
        submitButton.textContent = label('retry'); submitButton.disabled = false;
        localStatus(form,label('saveFail'));
      }
    };
    const updateTime = () => {
      const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      root.querySelector('[data-time]').textContent = mmss(remaining);
      if (!remaining) submit();
    };
    cleanupScreen = () => { active = false; clearInterval(tick); audio?.pause(); document.removeEventListener("selectionchange",selectWord); };
    if (draft.ended) submit();
    else if (exam) { tick = setInterval(updateTime, 250); updateTime(); }
  }

  function review(record) {
    const {data} = record, flags = markAnswers(drill.questions,data.answers);
    const errorId = i => `${record.id}-q${i+1}`;
    const notes = reading ? 'readingNotes' : 'listeningNotes';
    root.innerHTML = header(tr('submitted'), drill.title) + `<div class="stack">
      <section class="panel pp-summary"><span class="eyebrow">${tr('scoreLabel')}</span><h2>${esc(data.correct)} / ${esc(data.total)}</h2>
      <p>${tr(data.mode === 'repeat' ? 'repeat' : 'first')} · ${tr(data.conditions === 'exam' ? 'test' : 'learning')} · ${mmss(Number(data.elapsed)||0)}${data.expired ? ' · ' + tr('timedOut') : ''}</p><p class="muted">${tr('mini')}</p><button data-home>${tr('readAgain')}</button></section>
      ${drill.questions.map((q,i) => {
        const marked = ui.records.some(r => r.kind === 'error' && r.id === errorId(i));
        const context = reading ? passages[q.unit] : segments[q.unit][1];
        return `<article class="panel"><div class="section-head"><h3 lang="en">${i+1}. ${q.prompt}</h3><span class="tag">${tr(flags[i] ? 'matched' : 'missed')}</span></div>
        <p><b>${tr('response')}</b> · ${esc(data.answers[i] || tr('blank'))}<br><b>${tr('key')}</b> · ${esc(q.key[0])}</p>
        <p>${ui.t(en[notes][i], zh[notes][i])}</p><details><summary>${tr('detail')} · ${reading ? '¶ ' + 'ABC'[q.unit] : mmss(segments[q.unit][0])}</summary>
        <blockquote lang="en">${highlight(context,q.evidence,esc)}</blockquote></details>
        ${!flags[i] && !marked ? `<form data-error="${i}">${causePicker(reading ? readingCause : listeningCause,ui)}<button>${tr('saveError')}</button><small data-status role="status"></small></form>` : marked ? `<small>${tr('saved')}</small>` : ''}</article>`;
      }).join('')}
      ${reading ? `<article class="panel"><h2>${tr('workOn')}</h2><blockquote lang="en">Although the two teams now spent equal time listening, the western site still produced a shorter list.</blockquote><p><b>${tr('paraphrase')}</b> · The western list remained shorter even when both teams listened for the same length of time.</p><p><b>${tr('syntax')}</b> · ${tr('syntaxNote')}</p></article>` : `<button data-lab>${tr('builtinLab')}</button>`}
      <div><button data-home>${tr('readAgain')}</button></div></div>`;
    for (const b of root.querySelectorAll('[data-home]')) b.onclick = () => switchPage('home',home);
    const lab = root.querySelector('[data-lab]');
    if (lab) lab.onclick = () => switchPage('lab',workshop);
    for (const form of root.querySelectorAll('[data-error]')) form.onsubmit = async e => {
      e.preventDefault();
      const i = Number(form.dataset.error), q = drill.questions[i], button = form.querySelector('button');
      const cause = en.causeLabels[Number(form.elements.cause.value)];
      button.disabled = true;
      try {
        await ui.save('error',{skill:drill.skill, cue:q.prompt, answer:q.key[0], cause, questionType:q.type, due:addDays(ui.today(),1), interval:1,
          source:drill.source, learnerAnswer:data.answers[i], evidence:q.evidence, attemptId:record.id, ...(reading ? {paragraph:'ABC'[q.unit]} : {seconds:segments[q.unit][0]})},errorId(i));
        form.textContent = tr('saved') + ' · ' + tr('nextDue');
      } catch { button.disabled = false; localStatus(form,tr('saveFail')); }
    };
  }

  function workshop() {
    cleanupScreen = listeningWorkshop(root,ui,() => switchPage('home',home));
  }
  const draft = getDraft(route), view = currentViews.get(route);
  const existing = draft && attempts().find(r => r.id === draft.id);
  const record = view?.review && attempts().find(r => r.id === view.review);
  if (existing) { putDraft(route,null); switchPage({review:existing.id},() => review(existing)); }
  else if (draft) switchPage('run', () => run(draft));
  else if (record) switchPage(view,() => review(record));
  else if (!reading && view === 'lab') switchPage('lab',workshop);
  else switchPage('home',home);
  return () => { disposed = true; cleanupScreen(); };
}

function speedSelect() {
  return '<select data-speed><option>0.75</option><option selected>1</option><option>1.25</option><option>1.5</option></select>';
}

function listeningWorkshop(root, ui, back) {
  const tr = key => translate(ui,key), esc = ui.esc;
  root.innerHTML = header(tr('lab'),tr('labIntro')) + `<div class="stack">
    <article class="panel"><div class="section-head"><h2 data-audio-title></h2><button data-back>${tr('readAgain')}</button></div>
    <audio data-player controls preload="metadata"></audio><div class="fields pp-controls"><label>${tr('speed')}${speedSelect()}</label>
    <label>${tr('segment')}<select data-segment></select></label></div>
    <div class="actions spaced"><button data-play class="primary">${tr('playSegment')}</button><button data-shadow>${tr('shadow')}</button><button data-show aria-expanded="false">${tr('reveal')}</button></div>
    <p data-message role="status"></p><blockquote data-script lang="en" hidden></blockquote>
    <label>${tr('dictation')}<textarea lang="en" data-dict maxlength="4000" spellcheck="false"></textarea></label>
    <button data-compare>${tr('compare')}</button><div data-comparison aria-live="polite"></div></article>
    <section class="panel"><h2>${tr('editSource')}</h2><p class="muted">${tr('audioHelp')}</p>
    <form data-local><label>${tr('useFile')}<input name="audioFile" type="file" accept="audio/*,.m4a,.mp3,.ogg,.opus,.aac,.flac,.wav,.webm" required></label>
    <label>${tr('sourceLabel')}<input name="source" maxlength="180" required placeholder="${esc(tr('sourceHint'))}"></label>
    <label>${ui.t('Import timestamped text (optional)','匯入時間標記文字檔（選填）')}<input name="textFile" type="file" accept=".txt,text/plain"></label>
    <label>${tr('transcript')}<textarea name="transcript" lang="en" required maxlength="120000" placeholder="00:00 Welcome to the workshop."></textarea></label><small>${tr('alignHelp')}</small>
    <div class="actions"><button class="primary">${tr('loadPair')}</button><button type="button" data-sample>${tr('sample')}</button></div><p data-status role="status"></p></form></section></div>`;
  const player = root.querySelector('[data-player]'), picker = root.querySelector('[data-segment]');
  const input = root.querySelector('[data-dict]'), script = root.querySelector('[data-script]'), comparison = root.querySelector('[data-comparison]');
  const show = root.querySelector('[data-show]'), playState = root.querySelector('[data-message]'), form = root.querySelector('[data-local]');
  let lines = segments, source = drills.listening.source, blobURL = '', active = true, stopAt = null, shadow = false, segmentTimer;
  let generation = 0, pendingPlayer;
  const entries = new Map();
  const stopClip = () => { clearInterval(segmentTimer); stopAt = null; shadow = false; };
  const done = () => {
    if (stopAt === null) return;
    const shouldShadow = shadow;
    stopClip();
    player.pause();
    if (shouldShadow) playState.textContent = tr('shadowNow');
  };
  const updateSegment = () => {
    stopClip();
    player.pause();
    input.value = entries.get(picker.selectedIndex) || '';
    script.textContent = lines[picker.selectedIndex][1]; script.hidden = true;
    show.setAttribute('aria-expanded','false'); show.textContent = tr('reveal');
    comparison.replaceChildren(); playState.textContent = '';
  };
  const use = (url, selectedLines, label, materialSource) => {
    player.pause();
    if (blobURL) URL.revokeObjectURL(blobURL);
    blobURL = url.startsWith('blob:') ? url : '';
    lines = selectedLines; source = materialSource; entries.clear();
    player.src = url;
    root.querySelector('[data-audio-title]').textContent = label;
    picker.replaceChildren(...lines.map(([time],i) => new Option(`${i+1} · ${mmss(time)}`,String(i))));
    updateSegment();
  };
  const useSample = () => use(sampleAudio,segments,drills.listening.title,drills.listening.source);
  useSample();
  root.querySelector('[data-sample]').onclick = () => { generation++; pendingPlayer?.load(); useSample(); localStatus(form,''); };
  root.querySelector('[data-back]').onclick = back;
  input.oninput = () => { entries.set(picker.selectedIndex,input.value); comparison.replaceChildren(); };
  picker.onchange = updateSegment;
  root.querySelector('[data-speed]').onchange = event => { player.playbackRate = Number(event.target.value); };
  const playSegment = async withShadow => {
    const i = picker.selectedIndex;
    stopClip();
    player.currentTime = lines[i][0];
    stopAt = i+1 < lines.length ? lines[i+1][0] : player.duration || Infinity;
    shadow = withShadow;
    playState.textContent = '';
    try {
      await player.play();
      if (!active) return;
      segmentTimer = setInterval(() => { if (stopAt !== null && player.currentTime >= stopAt) done(); },50);
    } catch { stopClip(); playState.textContent = tr('badAudio'); }
  };
  root.querySelector('[data-play]').onclick = () => playSegment(false);
  root.querySelector('[data-shadow]').onclick = () => playSegment(true);
  player.onended = done;
  player.onerror = () => { if (active) playState.textContent = tr('badAudio'); };
  show.onclick = () => { script.hidden = !script.hidden; show.textContent = tr(script.hidden ? 'reveal' : 'hide'); show.setAttribute('aria-expanded', String(!script.hidden)); };
  root.querySelector('[data-compare]').onclick = () => {
    const ix = picker.selectedIndex, expected = lines[ix][1], answer = input.value.trim();
    if (!answer) { comparison.textContent = tr('emptyDict'); return; }
    const result = compareWords(expected, answer), reverse = compareWords(answer, expected);
    const highlighted = r => {
      const matches = new Set(r.matching);
      return r.words.map((word,i) => matches.has(i) ? esc(word) : `<mark>${esc(word)}</mark>`).join(' ');
    };
    comparison.innerHTML = `<p><b>${tr(result.exact ? 'exact' : 'mismatch')}</b></p><p><b>${tr('response')}</b><br>${highlighted(reverse)}</p>
      <p><b>${tr('expected')}</b><br>${highlighted(result)}</p><form data-log>
      ${result.exact ? '' : causePicker(listeningCause,ui)}<button>${result.exact ? ui.t('Save dictation','儲存聽寫紀錄') : tr('labSaved')}</button><small role="status" data-status></small></form>`;
    const log = comparison.querySelector('[data-log]'), recordId = crypto.randomUUID();
    log.onsubmit = async e => {
      e.preventDefault();
      const btn = log.querySelector('button');
      btn.disabled = true;
      try {
        const common = {skill:'Listening',source,seconds:lines[ix][0], learnerAnswer:answer};
        if (result.exact) await ui.save('study',{...common,activity:'Dictation',transcript:expected},recordId);
        else await ui.save('error',{...common,cue:`${source} · ${mmss(lines[ix][0])} · Dictate this segment.`, answer:expected, cause:en.causeLabels[Number(log.elements.cause.value)], questionType:'Dictation',due:addDays(ui.today(),1),interval:1},recordId);
        log.textContent = result.exact ? tr('statusSaved') : tr('saved');
      } catch { btn.disabled = false; localStatus(log,tr('saveFail')); }
    };
  };
  form.elements.textFile.onchange = async () => {
    const file = form.elements.textFile.files[0];
    if (!file) return;
    if (file.size > 500000) { localStatus(form,ui.t('Choose a transcript under 500 KB.','請選擇小於 500 KB 的逐字稿。')); return; }
    try { form.elements.transcript.value = await file.text(); localStatus(form,''); }
    catch { localStatus(form,tr('invalidRows')); }
  };
  form.onsubmit = async e => {
    e.preventDefault();
    const file = form.elements.audioFile.files[0], value = form.elements.transcript.value, owner = form.elements.source.value.trim();
    if (!owner) { form.elements.source.focus(); return; }
    const token = ++generation, url = URL.createObjectURL(file);
    const probe = new Audio();
    pendingPlayer = probe;
    try {
      await new Promise((resolve,reject) => {
        probe.preload = 'metadata';
        probe.onloadedmetadata = resolve; probe.onerror = reject;
        probe.src = url;
      });
      if (!active || token !== generation) { URL.revokeObjectURL(url); return; }
      const parsed = parseTranscript(value,probe.duration);
      use(url, parsed, file.name, owner + ' · ' + file.name);
      localStatus(form,ui.t('Recording loaded. Choose a segment above.','已載入音檔，請至上方選擇片段。'));
    } catch (error) {
      URL.revokeObjectURL(url);
      if (active && token === generation) localStatus(form,error.message === 'Invalid transcript' ? tr('invalidRows') : tr('badAudio'));
    } finally {
      probe.onloadedmetadata = null; probe.onerror = null;
      probe.removeAttribute('src'); probe.load();
      if (pendingPlayer === probe) pendingPlayer = null;
    }
  };
  return () => { active = false; generation++; stopClip(); player.pause(); player.removeAttribute('src'); player.load(); if (blobURL) URL.revokeObjectURL(blobURL); };
}

const extensions = { mp3:'audio/mpeg', m4a:'audio/mp4', mp4:'audio/mp4', wav:'audio/wav', ogg:'audio/ogg', oga:'audio/ogg', opus:'audio/ogg', aac:'audio/aac', flac:'audio/flac', webm:'audio/webm' };
function materialType(file) {
  const ext = file?.name.split('.').pop().toLowerCase();
  if (ext === 'pdf') return 'application/pdf';
  return Object.hasOwn(extensions, ext) ? extensions[ext] : '';
}
function renderLibrary(root, ui) {
  const esc = ui.esc, tr = key => translate(ui,key);
  let displayedURL = '', active = true;
  root.innerHTML = header(tr('library')) + `<div class="stack"><section class="panel">
    <h2>${tr('resources')}</h2><div class="fields"><label>${tr('librarySearch')}<input type="search" data-filter placeholder="${esc(tr('filter'))}"></label>
    <label>${tr('fileType')}<select data-file-type><option value="">${tr('allTypes')}</option><option value="pdf">${tr('pdf')}</option><option value="audio">${tr('audio')}</option></select></label></div>
    <div data-list></div><div data-preview></div></section>
    <div class="two-col pp-library"><section class="panel"><h2>${tr('registration')}</h2><p class="muted">${tr('fileHelp')}</p>
    <form data-register><label>${tr('file')}<input name="file" type="file" required accept=".pdf,.mp3,.m4a,.mp4,.wav,.ogg,.oga,.opus,.aac,.flac,.webm"></label>
    <label>${tr('resourceName')}<input name="title" maxlength="180" required></label>
    <label>${tr('book')}<input name="book" maxlength="120" placeholder="${esc(tr('bookHint'))}" required></label>
    <div class="fields"><label>${tr('fieldTest')}<input name="test" maxlength="100" placeholder="${esc(tr('testHint'))}" required></label>
    <label>${tr('section')}<input name="section" maxlength="100" placeholder="${esc(tr('sectionHint'))}" required></label></div>
    <label>${tr('provenance')}<input name="source" maxlength="300" required></label>
    <button class="primary">${tr('register')}</button><small data-status role="status"></small></form></section>
    <section class="panel"><h2>${tr('official')}</h2>${officialLinks.map(([title,owner,url],i) => `<article class="pp-official"><div class="eyebrow">${esc(owner)}</div><h3><a href="${url}" target="_blank" rel="noopener noreferrer">${title} ↗</a></h3><p class="muted">${ui.t(en.officialNotes[i],zh.officialNotes[i])}</p></article>`).join('')}</section></div>
    ${atlasCard('listening',tr)}</div>`;
  const list = root.querySelector('[data-list]'), filter = root.querySelector('[data-filter]'), preview = root.querySelector('[data-preview]');
  const typeFilter = root.querySelector('[data-file-type]');
  const form = root.querySelector('[data-register]');
  const records = () => ui.records.filter(r => r.kind === 'resource' && r.data.filename);
  function closePreview() {
    preview.querySelector('audio')?.pause();
    preview.replaceChildren();
    if (displayedURL) URL.revokeObjectURL(displayedURL);
    displayedURL = '';
  }
  function showFile(record) {
    closePreview();
    const data = record.data, file = selectedFiles.get(record.id);
    if (!file) {
      preview.innerHTML = `<label>${tr('reselect')} · ${esc(data.filename)}<input type="file" data-reselect></label><p data-status role="status"></p>`;
      preview.querySelector('[data-reselect]').onchange = e => {
        const picked = e.target.files[0];
        if (!picked) return;
        if (picked.name !== data.filename || picked.size !== data.size || materialType(picked) !== data.type) { localStatus(preview,tr('fileMismatch')); return; }
        selectedFiles.set(record.id,picked); showFile(record);
      };
      return;
    }
    const type = materialType(file);
    if (!type) { preview.textContent = tr('unsupported'); return; }
    displayedURL = URL.createObjectURL(new Blob([file],{type}));
    preview.innerHTML = `<h3>${esc(data.title)}</h3>${type === 'application/pdf' ? `<a class="button" href="${displayedURL}" target="_blank" rel="noopener noreferrer">${tr('resourcePdf')} ↗</a>` : `<audio controls src="${displayedURL}"></audio>`}`;
  }
  function drawList() {
    const query = normalized(filter.value), all = records();
    const format = data => data.type === 'application/pdf' ? 'pdf' : 'audio';
    const rows = all.filter(({ data }) => (!typeFilter.value || typeFilter.value === format(data)) &&
      ['title','book','test','section','source','filename'].some(key => normalized(data[key]).includes(query)));
    const key = r => [r.data.book,r.data.test,r.data.section,r.data.title].join('\x1f');
    rows.sort((a,b) => key(a).localeCompare(key(b),undefined,{numeric:true}));
    const books = new Map();
    for (const row of rows) {
      const book = row.data.book || tr('otherMaterials');
      if (!books.has(book)) books.set(book, []);
      books.get(book).push(row);
    }
    list.innerHTML = rows.length ? [...books].map(([book, items]) => `<section class="pp-book-group"><h3>${esc(book)}</h3>${items.map(({ id, data }) =>
      `<article class="result-row"><div class="grow"><small>${[data.test,data.section].map(esc).join(' / ')}</small><strong>${esc(data.title)}</strong> <span class="tag">${tr(format(data))}</span><small>${esc(data.source)} · ${esc(data.filename)}</small></div><button data-open="${esc(id)}">${tr('open')}</button></article>`
    ).join('')}</section>`).join('') : `<p class="muted">${tr(all.length ? 'noMatches' : 'emptyResources')}</p>`;
    for (const btn of list.querySelectorAll('[data-open]')) btn.onclick = () => showFile(rows.find(r => r.id === btn.dataset.open));
  }
  form.elements.file.onchange = () => {
    const file = form.elements.file.files[0];
    if (file && !form.elements.title.value) form.elements.title.value = file.name.replace(/\.[^.]+$/,'');
  };
  form.onsubmit = async e => {
    e.preventDefault();
    const file = form.elements.file.files[0], type = materialType(file);
    if (!type) { localStatus(form,tr('unsupported')); return; }
    const fields = {};
    for (const name of ['title','book','test','section','source']) {
      fields[name] = form.elements[name].value.trim();
      if (!fields[name]) { form.elements[name].focus(); return; }
    }
    const id = crypto.randomUUID(), submit = form.querySelector('button');
    submit.disabled = true;
    try {
      if (type === 'application/pdf' && !(await file.slice(0,1024).text()).includes('%PDF-')) { localStatus(form,tr('unsupported')); return; }
      await ui.save('resource',{...fields,filename:file.name,size:file.size,type,storage:'metadata'},id);
      selectedFiles.set(id,file);
      if (active) { form.reset(); filter.value = ''; typeFilter.value = ''; drawList(); localStatus(form,tr('materialSaved')); }
    } catch { localStatus(form,tr('saveFail')); }
    finally { submit.disabled = false; }
  };
  filter.oninput = typeFilter.onchange = () => { closePreview(); drawList(); };
  drawList();
  return () => { active = false; closePreview(); };
}
