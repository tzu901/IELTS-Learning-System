import {useEffect, useLayoutEffect, useRef, useState} from "react";
import {Icon} from "../shared/components/Icon.jsx";
import {labels, primary, secondary, skillRoutes} from "./routes.js";
import "./shell.css";

function Brand() {
  return <a className="desk-brand" href="#overview">
    <span className="desk-brand-mark">Study Desk</span>
    <span className="desk-brand-note">IELTS<br/>Academic</span>
  </a>;
}
function NavLink({route,current,t,onClick}) {
  const selected=route===current || (route==="practice" && skillRoutes.includes(current));
  return <a className="desk-nav-link" href={"#"+route} data-selected={selected} onClick={onClick}
    aria-current={route===current?"page":undefined}>
    <Icon name={route}/><span>{t(...labels[route])}</span>
  </a>;
}
function DesktopNav({route,t}) {
  const more=useRef(null);
  const inMore=secondary.includes(route);
  // The menu lives in the top layer, so it is placed under its button by hand.
  function place(event) {
    const box=event.currentTarget.getBoundingClientRect();
    more.current.style.setProperty("--more-top",box.bottom+10+"px");
    more.current.style.setProperty("--more-left",box.left+"px");
  }
  return <nav aria-label={t("Study navigation","學習導覽")} className="desk-nav">
    <div className="desk-nav-pill">
      {primary.map(item=><NavLink key={item} route={item} current={route} t={t}/>)}
      <button type="button" className="desk-nav-link" popoverTarget="desk-more" data-selected={inMore} onClick={place}>
        <span>{inMore?t(...labels[route]):t("More","更多")}</span>
        <svg className="desk-chevron" viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor"
          strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
      </button>
    </div>
    <div id="desk-more" ref={more} popover="auto" className="desk-more">
      {secondary.map(item=><NavLink key={item} route={item} current={route} t={t} onClick={()=>more.current.hidePopover()}/>)}
    </div>
  </nav>;
}
function MobileNav({route,t}) {
  const more=useRef(null);
  return <>
    <nav id="quick-nav" className="mobile-nav" aria-label={t("Quick navigation","快速導覽")}>
      {primary.map(item=><NavLink key={item} route={item} current={route} t={t}/>)}
      <button type="button" className="desk-nav-link" data-selected={secondary.includes(route)}
        aria-haspopup="dialog" onClick={()=>more.current.showModal()}>
        <Icon name="more"/><span>{t("More","更多")}</span></button>
    </nav>
    <dialog className="desk-menu" ref={more} aria-labelledby="desk-menu-title" onClick={event=>{
      if(event.currentTarget===event.target) more.current.close();
    }}>
      <div className="desk-menu-content">
        <div className="flex items-center justify-between gap-3">
          <h2 id="desk-menu-title">{t("More","更多")}</h2>
          <button className="ui-icon-button" type="button" aria-label={t("Close","關閉")} onClick={()=>more.current.close()}><Icon name="close"/></button>
        </div>
        {secondary.map(item=><NavLink key={item} route={item} current={route} t={t} onClick={()=>more.current.close()}/>)}
      </div>
    </dialog>
  </>;
}

export function AppShell({route, t, lang, mainRef, onLanguageChange, languageDisabled, children}) {
  const [dark,setDark]=useState(()=>document.documentElement.dataset.theme==="dark");
  const [scrolled,setScrolled]=useState(false);
  const bar=useRef(null);
  const [stacked,setStacked]=useState(false);
  // Nav labels change width with the language and with the page shown under "More". When the centred pill
  // would cover the brand or the toolbar, it moves to a row of its own.
  useLayoutEffect(()=>{
    const header=bar.current;
    const [brand,nav,tools]=header.children;
    const pill=nav.firstElementChild;
    const fit=()=>{
      const style=getComputedStyle(header);
      const room=header.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
      const side=Math.max(brand.offsetWidth,tools.offsetWidth);
      setStacked(pill.scrollWidth+2*side+2*parseFloat(style.columnGap)>room);
    };
    const observer=new ResizeObserver(fit);
    for(const element of [header,brand,pill,tools]) observer.observe(element);
    return ()=>observer.disconnect();
  },[]);
  useLayoutEffect(()=>{
    const root=document.documentElement;
    root.dataset.theme=dark?"dark":"light";
    document.querySelector('meta[name="color-scheme"]').content=root.dataset.theme;
    document.querySelector('meta[name="theme-color"]').content=getComputedStyle(root).getPropertyValue("--bg").trim();
  },[dark]);
  useEffect(()=>{
    const update=()=>setScrolled(window.scrollY>8);
    update();
    window.addEventListener("scroll",update,{passive:true});
    return ()=>window.removeEventListener("scroll",update);
  },[]);
  function toggleTheme() {
    setDark(!dark);
    try {localStorage.setItem("ielts-theme",dark?"light":"dark");} catch { /* The current page can still switch themes. */ }
  }
  return <div className="desk-layout">
    <a href="#content" className="desk-skip" onClick={event=>{event.preventDefault();mainRef.current.focus();}}>{t("Skip to study content","跳至學習內容")}</a>
    <header ref={bar} className="desk-topbar" data-scrolled={scrolled} data-stacked={stacked}>
      <Brand/>
      <DesktopNav route={route} t={t}/>
      <div className="desk-toolbar-actions">
        <label className="language-picker"><span className="sr-only">{t("Language","語言")}</span>
          <select id="language" value={lang} onChange={onLanguageChange} disabled={languageDisabled} aria-label="Language / 語言">
            <option value="en">English</option><option value="zh-TW">繁體中文</option><option value="both">English + 繁中</option>
          </select>
        </label>
        <button className="ui-icon-button" type="button" onClick={toggleTheme} aria-pressed={dark}
          aria-label={t("Dark mode","深色模式")}
          title={dark?t("Switch to light mode","切換到淺色模式"):t("Switch to dark mode","切換到深色模式")}>
          <Icon name={dark?"sun":"moon"}/>
        </button>
      </div>
    </header>
    <main id="content" ref={mainRef} className="desk-main" tabIndex={-1}>
      {children}
    </main>
    <MobileNav route={route} t={t}/>
  </div>;
}
