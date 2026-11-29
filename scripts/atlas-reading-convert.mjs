// Converts pinned IELTS Atlas reading data into sanitized passages with derived answer sheets.
import {readFileSync, readdirSync} from "node:fs";
import vm from "node:vm";
import {defaultTreeAdapter as tree, parseFragment, serialize} from "parse5";
import {acceptedAnswers} from "../src/features/reading-bank/marking.js";

export {acceptedAnswers};

const DROP = new Set(["script", "style", "iframe", "object", "embed", "link", "meta", "template", "noscript", "button", "textarea", "svg", "math", "audio", "video", "canvas"]);
const KEEP = new Set(["h2", "h3", "h4", "h5", "h6", "p", "div", "span", "strong", "b", "em", "i", "u", "ul", "ol", "li", "br", "hr", "table", "thead", "tbody", "tfoot", "tr", "th", "td", "small", "sub", "sup", "img", "blockquote"]);
const RENAME = {label: "span", a: "span", h1: "h2", caption: "p"};
const ATTRIBUTES = new Set(["colspan", "rowspan", "alt", "lang"]);
const DRAG_VALUE = ["data-heading", "data-option", "data-word", "data-key", "data-value", "data-answer"];
const TFNG = ["TRUE", "FALSE", "NOT GIVEN"], YNNG = ["YES", "NO", "NOT GIVEN"];
const kindOf = kind => kind === "multiple_choice" ? "multi_choice" : kind;

/** Runs Atlas `register(id, data)` files in an isolated context and returns their data by ID. */
export function loadRegistry(directory, registry) {
  const entries = new Map();
  const context = vm.createContext({[registry]: {register: (id, data) => entries.set(id, data)}});
  context.window = context;
  for (const file of readdirSync(directory).filter(name => /^p\d.*\.js$/.test(name)).sort()) {
    vm.runInContext(readFileSync(new URL(file, directory), "utf8"), context, {filename: file});
  }
  return entries;
}

const attr = (node, name) => node.attrs?.find(item => item.name === name)?.value;
const isElement = node => typeof node.tagName === "string";
function* walk(node) {
  for (const child of node.childNodes || []) {
    yield child;
    if (child.content) yield* walk(child.content);
    yield* walk(child);
  }
}
const textOf = node => node.nodeName === "#text" ? node.value : (node.childNodes || []).map(textOf).join("");
const squash = text => text.replace(/\s+/g, " ").trim();
const numbers = name => (String(name).match(/\d+/g) || []).map(Number);

function gap(number) {
  const node = tree.createElement("span", "http://www.w3.org/1999/xhtml", [{name: "data-gap", value: String(number)}]);
  tree.insertText(node, String(number));
  return node;
}
function replace(node, replacement) {
  const parent = node.parentNode, index = parent.childNodes.indexOf(node);
  if (replacement) { replacement.parentNode = parent; parent.childNodes[index] = replacement; }
  else parent.childNodes.splice(index, 1);
}
function unwrap(node) {
  const parent = node.parentNode, index = parent.childNodes.indexOf(node);
  for (const child of node.childNodes) child.parentNode = parent;
  parent.childNodes.splice(index, 1, ...node.childNodes);
}

const INSTRUCTION = /^(drag|click|tap)\b/i;
/** Removes the leading drag-and-drop sentence (and a line break after it); returns true when nothing is left. */
function trimInstruction(node) {
  const first = [...walk(node)].find(item => item.nodeName === "#text" && item.value.trim());
  const end = first ? first.value.search(/\.(\s|$)/) : -1;
  if (end < 0) return true;
  first.value = first.value.slice(end + 1).trimStart();
  if (!first.value) {
    const siblings = first.parentNode.childNodes, next = siblings[siblings.indexOf(first) + 1];
    replace(first);
    if (next?.tagName === "br") replace(next);
  }
  return !squash(textOf(node));
}
function clean(node, gaps, media, questions) {
  for (const child of [...node.childNodes || []]) {
    if (child.nodeName === "#comment") { replace(child); continue; }
    if (!isElement(child)) continue;
    const tag = child.tagName.toLowerCase();
    const question = attr(child, "name") || attr(child, "data-question");
    const isZone = /drop/i.test(attr(child, "class") || "") && attr(child, "data-question");
    if (isZone || tag === "select" || (tag === "input" && !["radio", "checkbox", "hidden", "button", "submit"].includes(attr(child, "type") || "text"))) {
      replace(child, gaps[question] ? gap(gaps[question]) : null);
      continue;
    }
    if (DROP.has(tag) || tag === "input" || tag === "option") { replace(child); continue; }
    if (questions && ["p", "em", "small", "li"].includes(tag) && INSTRUCTION.test(squash(textOf(child))) && trimInstruction(child)) { replace(child); continue; }
    clean(child, gaps, media, questions);
    if (tag === "img") {
      const file = (attr(child, "src") || "").match(/^media\/([\w.-]+)$/)?.[1];
      if (!file) { replace(child); continue; }
      media.push(file);
      child.attrs = [{name: "data-media", value: file}, ...child.attrs.filter(item => item.name === "alt")];
      continue;
    }
    const renamed = RENAME[tag] || tag;
    if (!KEEP.has(renamed)) { unwrap(child); continue; }
    child.tagName = child.nodeName = renamed;
    child.attrs = child.attrs.filter(item => ATTRIBUTES.has(item.name));
  }
}

/** Returns sanitized HTML; inputs listed in `gaps` ({qid: label}) become numbered gap markers.
 * With `questions`, Atlas's drag-and-drop instructions are removed. */
export function cleanHtml(html, gaps = {}, {questions = false} = {}) {
  const fragment = parseFragment(String(html));
  const media = [];
  clean(fragment, gaps, media, questions);
  return {html: serialize(fragment).replace(/\n\s*\n+/g, "\n").trim(), media};
}

function optionLabel(node, value) {
  let label = node.parentNode;
  while (label && isElement(label) && !["label", "li", "p"].includes(label.tagName)) label = label.parentNode;
  const text = label && isElement(label) ? squash(textOf(label)) : "";
  return text.replace(new RegExp(`^${value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}[.)]?\\s*`, "i"), "");
}
function dedupe(options) {
  const seen = new Map();
  for (const option of options) if (option.value && !seen.has(option.value)) seen.set(option.value, option);
  return [...seen.values()];
}
function letterOptions(key, html) {
  const range = html.match(/\b([A-Z])\s*[–-]\s*([A-Z])\b/);
  const last = Math.max(key.charCodeAt(0), range ? range[2].charCodeAt(0) : 0);
  return Array.from({length: last - 64}, (_, i) => ({value: String.fromCharCode(65 + i), label: ""}));
}

function sheetFor(exam) {
  const display = qid => String(exam.questionDisplayMap?.[qid] ?? qid.slice(1)).replace(/\s*[-–]\s*/, "–");
  const sheet = [];
  for (const group of exam.questionGroups) {
    const html = (group.leadHtml || "") + group.bodyHtml;
    const nodes = [...walk(parseFragment(html))].filter(isElement);
    const drag = dedupe(nodes.filter(node => attr(node, "draggable") === "true").map(node => {
      const value = DRAG_VALUE.map(name => attr(node, name)).find(Boolean) || "";
      return {value, label: squash(textOf(node)).replace(new RegExp(`^${value}[.)]?\\s*`, "i"), "")};
    }));
    for (const qid of group.questionIds) {
      const raw = exam.answerKey[qid] ?? "", key = Array.isArray(raw) ? raw.join(",") : String(raw);
      const label = display(qid), [first, last = first] = numbers(label);
      const entry = {qid, n: first, label, marks: last - first + 1, kind: kindOf(group.kind)};
      const radios = nodes.filter(node => node.tagName === "input" && attr(node, "name") === qid && attr(node, "type") === "radio");
      const select = nodes.find(node => node.tagName === "select" && attr(node, "name") === qid);
      const texts = nodes.filter(node => node.tagName === "input" && attr(node, "name") === qid && !["radio", "checkbox"].includes(attr(node, "type")));
      const text = texts[0];
      const boxes = nodes.filter(node => node.tagName === "input" && attr(node, "type") === "checkbox" && numbers(attr(node, "name")).includes(Number(qid.slice(1))));
      if (radios.length) Object.assign(entry, {type: "choice", options: dedupe(radios.map(node => ({value: attr(node, "value"), label: optionLabel(node, attr(node, "value"))}))), accept: [key]});
      else if (select) Object.assign(entry, {type: "choice", options: dedupe([...walk(select)].filter(node => node.tagName === "option").map(node => ({value: attr(node, "value") ?? squash(textOf(node)), label: ""}))), accept: [key]});
      else if (boxes.length) {
        const name = attr(boxes[0], "name"), members = numbers(name).map(n => "q" + n).filter(id => id in exam.answerKey);
        const letters = key.split(/\s*,\s*/).filter(Boolean);
        Object.assign(entry, {type: "set", set: name, pick: members.length > 1 ? members.length : letters.length, marks: members.length > 1 ? 1 : letters.length,
          options: dedupe(nodes.filter(node => attr(node, "name") === name).map(node => ({value: attr(node, "value"), label: optionLabel(node, attr(node, "value"))}))), accept: letters});
      }
      else if (texts.length > 1) Object.assign(entry, {type: "text", blanks: texts.length, accept: Array.isArray(raw) ? Array.from(raw, String) : key.split(",")});
      else if (text) Object.assign(entry, {type: "text", accept: acceptedAnswers(key)});
      else if (drag.length) Object.assign(entry, {type: "choice", options: drag, accept: [key]});
      else {
        const fixed = TFNG.includes(key) ? TFNG : YNNG.includes(key) ? YNNG : null;
        Object.assign(entry, {fallback: true, ...(fixed ? {type: "choice", options: fixed.map(value => ({value, label: ""})), accept: [key]}
          : /^[A-Z]$/.test(key) ? {type: "choice", options: letterOptions(key, squash(textOf(parseFragment(html)))), accept: [key]}
            : {type: "text", accept: acceptedAnswers(key)})});
      }
      sheet.push(entry);
    }
  }
  return sheet;
}

const splitTitle = title => {
  const [en, zh = ""] = squash(title).split(/\s+(?=[^\x00-\x7F]*\p{Script=Han})(?=[^A-Za-z]*$)/u, 2);
  return {title: en.trim(), zh: zh.trim()};
};

/** Converts one Atlas exam and its optional explanation. `toTraditional` converts Chinese text. */
export function convertExam(exam, explanation, toTraditional) {
  const sheet = sheetFor(exam);
  const gaps = Object.fromEntries(sheet.map(entry => [entry.qid, entry.label]));
  const media = [];
  const html = (source, questions) => { const result = cleanHtml(source, gaps, {questions}); media.push(...result.media); return result.html; };
  const {title, zh} = splitTitle(exam.meta.title);
  const explain = {};
  for (const section of explanation?.questionExplanations || []) {
    for (const item of section.items || []) {
      const qid = item.questionId || sheet.find(entry => entry.n === item.questionNumber)?.qid;
      if (qid && item.text) explain[qid] = toTraditional(item.text.trim());
    }
  }
  return {
    id: exam.examId, title, zh: toTraditional(zh), category: exam.meta.category, frequency: exam.meta.frequency,
    month: exam.meta.frequencyMonth || "",
    passage: exam.passage.blocks.map(block => html(block.html ?? block.bodyHtml ?? "")).join("\n"),
    groups: exam.questionGroups.map(group => ({kind: kindOf(group.kind), questions: group.questionIds, html: html((group.leadHtml || "") + group.bodyHtml, true)})),
    sheet, media: [...new Set(media)],
    notes: (explanation?.passageNotes || []).map(note => ({label: note.label, text: toTraditional(note.text)})),
    explain,
  };
}
