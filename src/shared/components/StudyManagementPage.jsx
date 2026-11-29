import en from "../../../web/desk-en.js";
import zh from "../../../web/desk-zh.js";
import {dateText, skills} from "../../../web/model.mjs";
import "../../styles/management.css";

export function DateText({ day, lang }) {
  return <time dateTime={day}>{dateText(day,lang)}</time>;
}

export function ExternalLink({ href, children }) {
  return <a className="ui-link" href={href} target="_blank" rel="noopener noreferrer">{children} <span aria-hidden="true">↗</span></a>;
}

export function StudyManagementPage({ route, ui, Screen }) {
  const tr = key => ui.t(en[key], zh[key]);
  const skillName = skill => {
    const key = String(skill).toLowerCase();
    return skills.includes(skill) ? tr(key) : skill;
  };

  return <div className="management-page">
    <header className="management-header"><h1 className="ui-heading">{tr(route)}</h1></header>
    <Screen ui={ui} tr={tr} skillName={skillName} />
  </div>;
}
