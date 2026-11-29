const paths = {
  book:<><path d="M3 6h5c2 0 4 1 4 2 0-1 2-2 4-2h5v13h-5c-2 0-4 1-4 2 0-1-2-2-4-2H3z"/><path d="M12 8v13"/></>,
  overview:<><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="14" y="3" width="7" height="8" rx="1.5"/><rect x="3" y="14" width="8" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></>,
  practice:<><circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.6"/><circle cx="12" cy="12" r="1"/></>,
  vocabulary:<><rect x="5" y="5" width="15" height="16" rx="2"/><path d="M15 3H6a3 3 0 0 0-3 3v12m6-6h7m-7 4h5"/></>,
  scores:<><path d="M4 20h16M6 16v-3m6 3V8m6 8V4"/><path d="M5 16h2m4 0h2m4 0h2"/></>,
  review:<><path d="M3 12a9 9 0 1 1 3 6.6M3 12V6m0 6h6"/><path d="M12 7v5l3 2"/></>,
  library:<><path d="M4 5h4v14H4zm6 0h4v14h-4zm7-.1 3.2-.7 3 13.7-3.2.7z"/></>,
  phd:<><path d="m2 9 10-5 10 5-10 5zm5 2.5v4c3 3 7 3 10 0v-4M21 10v6"/></>,
  settings:<><circle cx="12" cy="12" r="3"/><path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2 2m8.8 8.8 2 2m0-12.8-2 2m-8.8 8.8-2 2"/><circle cx="12" cy="12" r="6.5"/></>,
  reading:<><path d="M5 4h12l3 3v13H5zm4 5h7m-7 4h7m-7 4h5"/></>,
  listening:<><path d="M4 13v-2a8 8 0 1 1 16 0v2"/><rect x="3" y="12" width="5" height="8" rx="2"/><rect x="16" y="12" width="5" height="8" rx="2"/></>,
  writing:<><path d="m5 16 11-11 3 3L8 19l-4 1zM14 7l3 3M13 20h8"/></>,
  speaking:<><rect x="9" y="3" width="6" height="12" rx="3"/><path d="M6 11v1a6 6 0 0 0 12 0v-1m-6 7v3m-3 0h6"/></>,
  more:<><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></>,
  arrow:<path d="M4 12h15m-6-6 6 6-6 6"/>,
  check:<path d="m5 12 4 4L19 6"/>,
  moon:<path d="M20.9 13.3A9 9 0 1 1 10.7 3.1 7 7 0 0 0 20.9 13.3Z"/>,
  sun:<><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></>,
  calendar:<><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4m8-4v4M4 10h16"/></>,
  close:<path d="m6 6 12 12M18 6 6 18"/>
};
export function Icon({name,className=""}) {
  return <svg className={className} viewBox="0 0 24 24" width="20" height="20" fill="none"
    stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {paths[name]}
  </svg>;
}
