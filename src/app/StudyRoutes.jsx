import {lazy, Suspense} from "react";
import {Dashboard} from "../features/overview/Dashboard.jsx";
import {PracticeHome} from "../features/practice/PracticeHome.jsx";
import {Review} from "../features/review/Review.jsx";
import {Scores} from "../features/scores/Scores.jsx";
import {Settings} from "../features/settings/Settings.jsx";
import {Vocabulary} from "../features/vocabulary/Vocabulary.jsx";
import {LegacyPractice} from "../legacy/LegacyPractice.jsx";
import {Icon} from "../shared/components/Icon.jsx";
import {StudyManagementPage} from "../shared/components/StudyManagementPage.jsx";
import {skillRoutes} from "./routes.js";

const ReadingPage = lazy(() => import("../features/reading-bank/ReadingPage.jsx").then(module => ({default: module.ReadingPage})));
const screens = {overview: Dashboard, practice: PracticeHome, vocabulary: Vocabulary};
const management = {scores: Scores, review: Review, settings: Settings};

export function StudyRoutes({route, ui}) {
  const Screen = screens[route];
  if (Screen) return <Screen ui={ui}/>;
  const ManagementScreen = management[route];
  if (ManagementScreen) return <StudyManagementPage route={route} ui={ui} Screen={ManagementScreen}/>;
  return <div className="space-y-4">
    {skillRoutes.includes(route) && <a className="ui-link inline-flex min-h-10 items-center gap-2 text-sm" href="#practice">
      <Icon name="arrow" className="rotate-180"/>{ui.t("All practice","四科練習")}</a>}
    {route === "reading" ? <Suspense fallback={<p className="ui-muted">{ui.t("Opening Reading…","正在開啟閱讀…")}</p>}><ReadingPage ui={ui}/></Suspense>
      : <LegacyPractice route={route} ui={ui}/>}
  </div>;
}
