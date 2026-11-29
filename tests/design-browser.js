async page=>{
  const base=new URL(page.url()).origin;
  if(!base.endsWith(":8801"))throw Error("Use the isolated port 8801 test instance.");
  const routes=["overview","practice","vocabulary","scores","review","library","phd","settings","reading","listening","writing","speaking"];
  const errors=[];
  const palettes=new Set();
  async function checkLightBand() {
    const band=await page.locator(".desk-layout").evaluate(element=>getComputedStyle(element,"::before").backgroundImage);
    if((band.match(/radial-gradient/g)||[]).length!==4)throw Error("The light band behind the page is missing");
  }
  page.on("pageerror",error=>errors.push(error.message));
  await page.setViewportSize({width:1440,height:1000});
  await page.emulateMedia({colorScheme:"dark",reducedMotion:"reduce"});
  await page.goto(base+"/#overview");
  await page.evaluate(()=>{
    localStorage.removeItem("ielts-theme");
    sessionStorage.removeItem("practice-v1-reading");
  });
  await page.reload();
  const scheme=()=>page.evaluate(()=>getComputedStyle(document.documentElement).colorScheme);
  if(await scheme()!=="light")throw Error("The desk must default to light even when the system is dark");
  const themeButton=page.locator("header button[aria-pressed]");
  if(await themeButton.getAttribute("aria-pressed")!=="false")throw Error("Light mode button state is missing");
  for(const theme of ["light","dark"]){
    if(theme==="dark"){
      await page.setViewportSize({width:375,height:812});
      await themeButton.focus();
      await themeButton.press("Enter");
      await page.waitForFunction(()=>getComputedStyle(document.documentElement).colorScheme==="dark");
      if(await themeButton.getAttribute("aria-pressed")!=="true")throw Error("Dark mode button state did not update");
      await page.setViewportSize({width:1440,height:1000});
    }
    for(const route of routes){
      await page.goto(`${base}/?palette=${theme}-${route}#${route}`);
      await page.waitForFunction(()=>document.querySelector("#content h1")?.textContent!=="IELTS Study Desk" && !!document.querySelector("#content h1"));
      if(["writing","speaking","phd"].includes(route)) await page.waitForFunction(()=>/^\d\d:\d\d$/.test(document.querySelector("[data-clock]")?.textContent||""));
      await page.evaluate(()=>document.fonts.ready);
      const probe=await page.evaluate(()=>({
        canvas:getComputedStyle(document.documentElement).getPropertyValue("--bg").trim(),
        dark:getComputedStyle(document.documentElement).colorScheme==="dark",
        clip:document.documentElement.scrollWidth>innerWidth,
        fonts:[...document.fonts].map(font=>font.family),
        brightPanels:[...document.querySelectorAll(".ui-panel,.panel")].some(node=>{
          const rgb=getComputedStyle(node).backgroundColor.match(/[\d.]+/g)?.slice(0,3).map(Number) || [];
          return rgb.length===3 && rgb.every(channel=>channel>180);
        })
      }));
      palettes.add(probe.canvas);
      if(probe.dark!==(theme==="dark") || !probe.canvas || probe.clip || (probe.dark && probe.brightPanels) ||
        !probe.fonts.some(font=>font.includes("Geist Variable")))throw Error(theme+" "+route+" "+JSON.stringify(probe));
      if(route==="overview") await checkLightBand();
      await page.screenshot({path:`output/verification/${theme}/${route}.png`});
      await page.setViewportSize({width:375,height:812});
      if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error("375px overflow: "+theme+" "+route);
      if(route==="overview") {
        await checkLightBand();
        const links=await page.locator(".skill-links a").evaluateAll(elements=>elements.map(element=>element.getBoundingClientRect().height));
        if(links.length!==4 || links.some(height=>height<44))throw Error("Overview practice links need 44px touch targets");
      }
      await page.setViewportSize({width:1440,height:1000});
    }
  }
  if(palettes.size!==2)throw Error("Theme button did not change the palette");
  await themeButton.click();
  await page.waitForFunction(()=>getComputedStyle(document.documentElement).colorScheme==="light");
  await page.reload();
  if(await scheme()!=="light")throw Error("Light mode did not persist");

  await page.goto(base+"/?selection-check=1#reading");
  await page.locator('[data-start="learning"]').click();
  await page.locator("[data-paragraph='0']").evaluate(element=>{
    const node=element.firstChild;
    const offset=node.textContent.indexOf("volunteers");
    const range=new Range();
    range.setStart(node,offset);
    range.setEnd(node,offset+"volunteers".length);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
  });
  await page.locator("[data-save-selection]").click();
  const dialog=page.locator(".word-dialog");
  await dialog.waitFor();
  if(await dialog.locator('[name="cue"]').inputValue()!=="volunteers")throw Error("Reading selection was lost");
  if(!(await dialog.locator('[name="example"]').inputValue()).includes("counted bird calls"))throw Error("Reading sentence was lost");
  await dialog.locator("[data-close]").click();
  const firstEntry=page.locator(".word-entry").first();
  await firstEntry.locator("summary").click();
  const google=firstEntry.locator("[data-google-link]");
  if(await google.count()){
    const href=new URL(await google.getAttribute("href"));
    if(href.origin!=="https://translate.google.com" || !href.searchParams.get("text"))throw Error("Invalid Google pronunciation link");
  }
  // Labels change width with the language and with the page shown under "More", so the bar is checked for each.
  const language=page.locator("#language");
  await page.goto(base+"/#overview");
  const savedLanguage=await language.inputValue();
  for(const lang of ["en","zh-TW","both"]){
    await page.setViewportSize({width:1440,height:900});
    await page.goto(base+"/#overview");
    await language.selectOption(lang);
    await page.waitForFunction(value=>{const select=document.querySelector("#language");return select.value===value && !select.disabled;},lang);
    for(const route of ["overview","settings"]){
      await page.goto(base+"/#"+route);
      await page.evaluate(()=>document.fonts.ready);
      for(const width of [1440,1100,960,820,720]){
        await page.setViewportSize({width,height:900});
        await page.waitForFunction(()=>{
          const box=selector=>document.querySelector(selector).getBoundingClientRect();
          const apart=(a,b)=>a.right<=b.left || b.right<=a.left || a.bottom<=b.top || b.bottom<=a.top;
          const [brand,pill,tools]=[box(".desk-brand"),box(".desk-nav-pill"),box(".desk-toolbar-actions")];
          return apart(brand,pill) && apart(pill,tools) && apart(brand,tools) && pill.left>=0 && pill.right<=innerWidth &&
            document.documentElement.scrollWidth<=innerWidth;
        },null,{timeout:3000}).catch(()=>{throw Error(`Top bar overlaps: ${lang} ${route} ${width}px`);});
      }
    }
  }
  await language.selectOption(savedLanguage);
  await page.waitForFunction(value=>document.querySelector("#language").value===value,savedLanguage);
  await page.setViewportSize({width:1440,height:1000});
  if(errors.length)throw Error(errors.join("; "));
  return "Default light mode, theme button and persistence verified. 24 desktop captures, 24 width checks, top bar in three languages, font and vocabulary selection checks passed.";
}
