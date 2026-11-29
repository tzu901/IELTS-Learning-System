import {atlasNoticesUrl,ecdictNoticesUrl} from "./vocabulary-data.js";

export function WordDetails({ data, t, usage, translate }) {
  return <div className="vocab-details">
    {data.ipa && <p lang="en" aria-label={t("ipa")} data-ipa>/{data.ipa}/</p>}
    {data.meaning && <p lang="en">{data.meaning}</p>}
    {data.example && <blockquote lang="en">{data.example}</blockquote>}
    {data.phrase && <p><strong>{t("phrase")}</strong> · <span lang="en">{data.phrase}</span></p>}
    {usage && <small data-active-use>{translate(`Used in ${usage.writing} writing and ${usage.speaking} speaking samples`,
      `用於 ${usage.writing} 份寫作及 ${usage.speaking} 份口說逐字稿`)}</small>}
    {data.source && data.source !== "IELTS Atlas" && data.source !== "ECDICT" && <small>{t("source")} · {data.source}</small>}
    {(data.atlas || data.deck === "atlas") && <small><a href={atlasNoticesUrl} target="_blank" rel="noreferrer" data-source="atlas">{t("atlasSource")}</a></small>}
    {data.deck === "ecdict" && <small><a href={ecdictNoticesUrl} target="_blank" rel="noreferrer" data-source="ecdict">{t("ecdictSource")}</a></small>}
  </div>;
}
