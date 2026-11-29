import {useMemo, useState} from "react";
import {passages} from "./bank-data.js";
import {completedPassages, pickSet, setShape} from "./picking.js";

export function SetBuilder({ui, onStart}) {
  const {t} = ui;
  const [choice, setChoice] = useState({P1: "", P2: "", P3: ""});
  const done = useMemo(() => completedPassages(ui.records), [ui.records]);
  function start() {
    const random = pickSet(passages, done);
    onStart(setShape.map(([category], i) => choice[category] || random[i]), true);
  }
  return <section className="ui-panel rb-set">
    <h2>{t("Full reading test", "整份閱讀套題")}</h2>
    <p className="ui-muted">{t("One P1, P2 and P3 passage: 40 questions in 60 minutes. The test ends when time runs out. The band is an estimate from Atlas passages, not an official result.",
      "P1、P2、P3 各一篇，共 40 題、60 分鐘，時間到自動交卷。Band 是用 Atlas 題庫估算，不是官方成績。")}</p>
    <div className="rb-set-fields">
      {setShape.map(([category, count]) => <label key={category}>{category}
        <select className="ui-field" value={choice[category]} onChange={event => setChoice(current => ({...current, [category]: event.target.value}))}>
          <option value="">{t("Random, new first", "隨機（未做過優先）")}</option>
          {passages.filter(row => row.category === category && row.count === count).map(row =>
            <option key={row.id} value={row.id}>{done.has(row.id) ? "✓ " : ""}{row.title}</option>)}
        </select>
      </label>)}
    </div>
    <button type="button" className="ui-button ui-primary" onClick={start}>{t("Start the test", "開始套題")}</button>
  </section>;
}
