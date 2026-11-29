import {skillLabels} from "../shared/study-labels.js";

export const labels={
  overview:["Overview","總覽"], practice:["Practice","練習"], vocabulary:["Vocabulary","單字"],
  scores:["Mock tests","模考"], review:["Mistakes","錯題本"], library:["Materials","教材"],
  phd:["PhD English","博士英文"], settings:["Settings & backup","設定與備份"],
  reading:skillLabels.Reading, listening:skillLabels.Listening, writing:skillLabels.Writing, speaking:skillLabels.Speaking
};
export const primary=["overview","practice","vocabulary","scores"];
export const secondary=["review","library","phd","settings"];
export const skillRoutes=["reading","listening","writing","speaking"];
export const getRoute=()=>{
  const candidate=location.hash.slice(1);
  return Object.hasOwn(labels,candidate)?candidate:"overview";
};
export const go=route=>{location.hash=route;};
