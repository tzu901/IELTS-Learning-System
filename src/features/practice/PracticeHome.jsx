import {Icon} from "../../shared/components/Icon.jsx";
import {skillLabels} from "../../shared/study-labels.js";
import "./practice-home.css";

const practiceCards=[
  ["Reading",["Try a timed passage and check the explanations.","做一篇限時閱讀，交卷後看解析。"]],
  ["Listening",["Timed questions, dictation and shadowing.","限時做題、聽寫、跟讀。"]],
  ["Writing",["Write Task 1 or Task 2 and compare drafts.","寫 Task 1 或 Task 2，比較修改前後的版本。"]],
  ["Speaking",["Record and replay answers for Parts 1–3.","練 Part 1 到 Part 3，錄音後回聽。"]]
];
export function PracticeHome({ui:{t}}) {
  return <div>
    <header className="view-heading"><h1 className="ui-heading">{t("Practice","四科練習")}</h1></header>
    <div className="practice-list">
      {practiceCards.map(([skill,description])=><a className="practice-tile" key={skill} data-skill={skill.toLowerCase()} href={"#"+skill.toLowerCase()}>
        <span className="practice-art" aria-hidden="true"/>
        <span className="practice-go" aria-hidden="true"><Icon name="arrow"/></span>
        <div className="practice-copy"><h2>{t(...skillLabels[skill])}</h2><p>{t(...description)}</p></div>
      </a>)}
    </div>
    <nav aria-label={t("Full tests and materials","整份試題與教材")} className="quiet-links">
      <a href="#scores">{t("Full mock","整份模考")}</a>
      <a href="/atlas/index.html" target="_blank" rel="noreferrer">{t("Atlas question bank","Atlas 題庫")} <span aria-hidden="true">↗</span></a>
      <a href="#library">{t("My materials","我的教材")}</a>
    </nav>
  </div>;
}
