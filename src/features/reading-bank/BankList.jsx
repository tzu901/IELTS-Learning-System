import {useMemo, useState} from "react";
import {DateText} from "../../shared/components/StudyManagementPage.jsx";
import {frequencyLabels, kindLabels, passages} from "./bank-data.js";
import {completedPassages, pickRandom} from "./picking.js";

const page = 30;
const kinds = [...new Set(passages.flatMap(row => row.kinds))].filter(kind => kindLabels[kind]);
const search = text => String(text).toLowerCase();

export function BankList({ui, onStart, onOpen}) {
  const {t} = ui;
  const [category, setCategory] = useState("");
  const [frequency, setFrequency] = useState("");
  const [kind, setKind] = useState("");
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(page);
  const attempts = useMemo(() => ui.records.filter(row => row.kind === "attempt" && row.data.bank === "atlas"), [ui.records]);
  const done = useMemo(() => completedPassages(ui.records), [ui.records]);
  const best = useMemo(() => {
    const scores = new Map();
    for (const {data} of attempts) {
      if (data.set) continue;
      const id = data.passages[0], previous = scores.get(id);
      if (!previous || data.correct > previous.correct) scores.set(id, data);
    }
    return scores;
  }, [attempts]);
  const needle = search(query.trim());
  const rows = passages.filter(row => (!category || row.category === category) && (!frequency || row.frequency === frequency) &&
    (!kind || row.kinds.includes(kind)) && (!status || (status === "done") === done.has(row.id)) &&
    (!needle || search(row.title + " " + row.zh).includes(needle)));
  const reset = setter => event => { setter(event.target.value); setLimit(page); };
  const recent = attempts.slice(-5).reverse();

  return <div className="rb-bank">
    <div className="rb-filters">
      <div className="ui-tabs" role="group" aria-label={t("Passage", "篇章")}>
        {["", "P1", "P2", "P3"].map(value => <button key={value} type="button" aria-pressed={category === value}
          onClick={() => { setCategory(value); setLimit(page); }}>{value || t("All", "全部")}</button>)}
      </div>
      <label>{t("Frequency", "頻率")}<select className="ui-field" value={frequency} onChange={reset(setFrequency)}>
        <option value="">{t("All", "全部")}</option>
        {Object.entries(frequencyLabels).map(([value, label]) => <option key={value} value={value}>{t(...label)}</option>)}
      </select></label>
      <label>{t("Question type", "題型")}<select className="ui-field" value={kind} onChange={reset(setKind)}>
        <option value="">{t("All", "全部")}</option>
        {kinds.map(value => <option key={value} value={value}>{t(...kindLabels[value])}</option>)}
      </select></label>
      <label>{t("Status", "狀態")}<select className="ui-field" value={status} onChange={reset(setStatus)}>
        <option value="">{t("All", "全部")}</option>
        <option value="new">{t("Not done", "未做")}</option>
        <option value="done">{t("Done", "做過")}</option>
      </select></label>
      <label className="rb-search">{t("Search", "搜尋")}<input className="ui-field" type="search" value={query} onChange={reset(setQuery)}
        placeholder={t("Title", "標題")}/></label>
      <button type="button" className="ui-button ui-primary" disabled={!rows.length}
        onClick={() => onStart([pickRandom(rows, done)], false)}>{t("Random passage", "隨機一篇")}</button>
    </div>
    <p className="ui-muted rb-count">{t(`${rows.length} passages · 20 minutes each`, `${rows.length} 篇 · 每篇 20 分鐘`)}</p>
    <ul className="rb-list">
      {rows.slice(0, limit).map(row => {
        const score = best.get(row.id);
        return <li key={row.id} className="rb-row">
          <div className="rb-row-main">
            <strong lang="en">{row.title}</strong>
            <small>{[row.category, t(...frequencyLabels[row.frequency] || ["", ""]), t(`${row.count} questions`, `${row.count} 題`), row.zh].filter(Boolean).join(" · ")}</small>
          </div>
          {score && <span className="rb-best">{score.correct}/{score.total}</span>}
          <button type="button" className="ui-button" onClick={() => onStart([row.id], false)}>{done.has(row.id) ? t("Again", "再練") : t("Start", "開始")}</button>
        </li>;
      })}
    </ul>
    {rows.length > limit && <button type="button" className="ui-button rb-more" onClick={() => setLimit(value => value + page)}>{t("Show more", "顯示更多")}</button>}
    {!rows.length && <p className="ui-muted">{t("No passages match.", "沒有符合的篇章。")}</p>}
    {recent.length > 0 && <section className="rb-recent">
      <h2>{t("Recent", "最近紀錄")}</h2>
      {recent.map(({id, data, date}) => <div key={id} className="rb-row">
        <div className="rb-row-main"><strong lang="en">{data.source}</strong><small><DateText day={date} lang={ui.lang}/></small></div>
        <span className="rb-best">{data.correct}/{data.total}{data.band !== undefined && ` · ${data.band}`}</span>
        <button type="button" className="ui-button" onClick={() => onOpen(id)}>{t("Review", "檢討")}</button>
      </div>)}
    </section>}
  </div>;
}
