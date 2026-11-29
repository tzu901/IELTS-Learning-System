async page => {
  const base=new URL(page.url()).origin;
  if(!base.endsWith(":8801")) throw new Error("Use the isolated port 8801 test instance.");
  const errors=[];
  const check=(value,message)=>{if(!value) throw new Error(message);};
  const getState=()=>page.evaluate(()=>fetch("/api/state",{headers:{"X-Study-Request":"1"}}).then(r=>r.json()));
  page.on("pageerror",error=>errors.push(error.message));
  await page.addInitScript(()=>{
    const synth=new EventTarget();
    const voices=[
      {name:"Test Local English",voiceURI:"test-local",lang:"en-GB",localService:true,default:true},
      {name:"Google UK English Female",voiceURI:"Google UK English Female",lang:"en-GB",localService:false}
    ];
    window.testPronunciations=[];
    Object.defineProperty(window,"speechSynthesis",{value:Object.assign(synth,{
      getVoices:()=>voices, cancel:()=>{},
      speak:item=>{
        window.testPronunciations.push({text:item.text,voice:item.voice.name});
        item.onend?.();
      }
    })});
    window.SpeechSynthesisUtterance=class { constructor(text) {this.text=text;} };
  });
  await page.goto(base+"/?pronunciation-test=1#vocabulary");
  await page.locator(".word-entry summary").first().click();
  await page.locator('[data-say="local"]').first().click({timeout:3000});
  await page.locator('[data-say="google"]').first().click();
  const spoken=await page.evaluate(()=>window.testPronunciations);
  check(spoken.length===2 && spoken[0].text===spoken[1].text,"Both choices pronounce the same word");
  check(spoken[0].voice==="Test Local English" && spoken[1].voice==="Google UK English Female","Explicit audio buttons choose their labelled providers");
  const backup=await getState();
  await page.getByText("Vocabulary settings",{exact:true}).click();
  const prefs=page.locator('[data-atlas-toggle]').locator("xpath=ancestor::form");
  const savePrefs=()=>prefs.locator("button").click();
  await page.locator('[data-atlas-toggle]').check({timeout:3000});
  await savePrefs();
  await page.locator('[data-topic] option[value="atlas"]').waitFor({state:"attached"});
  await page.locator('[data-topic]').selectOption('atlas');
  await page.locator('[data-search]').fill('traditional');
  const atlasWord=page.locator('.word-entry').filter({has:page.getByText('traditional',{exact:true})});
  await atlasWord.locator('summary').click();
  check((await atlasWord.locator('.word-meaning').textContent()).includes('傳統'),"Atlas definitions are converted to Traditional Chinese");
  check(await atlasWord.locator('[data-ipa]').isVisible(),"Atlas phonetic transcription is visible");
  check(await atlasWord.locator('[data-source="atlas"]').isVisible(),"Atlas examples and provenance are attributed");
  await page.locator('[data-new-limit]').fill('0');
  await savePrefs();
  await page.waitForFunction(()=>document.querySelector('[data-count="fresh"]')?.textContent==='0');
  await page.locator('[data-new-limit]').fill('6');
  await savePrefs();
  await page.waitForFunction(()=>document.querySelector('[data-count="fresh"]')?.textContent==='6');
  await page.locator('[data-atlas-toggle]').uncheck();
  await savePrefs();
  await page.locator('[data-topic] option[value="atlas"]').waitFor({state:"detached"});
  const serial=Date.now();
  const legacy="legacyword-"+serial;
  const personal="calibrate-"+serial;
  await page.evaluate(async legacy=>{
    const date=new Date().toLocaleDateString("sv-SE");
    const response=await fetch("/api/record",{method:"POST",headers:{"X-Study-Request":"1","Content-Type":"application/json"},
      body:JSON.stringify({kind:"error",id:legacy,date,expected:0,data:{cue:legacy,answer:"校準",skill:"Vocabulary",interval:1,due:date}})});
    if(!response.ok) throw new Error("Failed to set up the existing vocabulary entry.");
  },legacy);
  await page.goto(base+"/?vocabulary-test="+serial+"#vocabulary");
  await page.locator("[data-add]").waitFor();
  check(await page.evaluate(()=>window.gsap?.version==="3.15.1"),"Bundled GSAP loads");
  await page.locator("[data-search]").fill(legacy);
  check(await page.locator(".word-entry").count()===1,"Legacy notebook vocabulary found");
  await page.locator("[data-search]").fill("");
  await page.locator("[data-add]").click();
  await page.locator("dialog [name=cue]").fill(personal);
  await page.locator("dialog [name=answer]").fill("校準儀器");
  await page.locator("dialog [name=example]").fill("Technicians "+personal+" the sensor before testing.");
  await page.locator('dialog button.primary').click();
  await page.locator(".word-dialog").waitFor({state:"hidden"});
  await page.locator("[data-search]").fill(personal);
  await page.locator(".word-entry summary").click();
  await page.locator("[data-edit]").click();
  await page.locator("dialog [name=answer]").fill("調校儀器");
  await page.locator('dialog button.primary').click();
  await page.locator(".word-dialog").waitFor({state:"hidden"});
  check(await page.getByText("調校儀器",{exact:true}).count()===1,"Custom card was updated");

  await page.emulateMedia({reducedMotion:"reduce"});
  await page.locator("[data-topic]").selectOption("research");
  await page.locator("[data-mode]").selectOption("cloze");
  await page.locator("[data-study]").click();
  check((await page.locator("[data-face]").textContent()).includes("____"),"Context hides target word");
  check(await page.locator("[data-answer]").count()===0,"Answer hidden at the start");
  check(await page.locator("[data-say]").count()===0,"Pronunciation cannot reveal a cloze answer early");
  check(await page.evaluate(()=>window.gsap.getTweensOf(document.querySelector(".vocab-card")).length===0),"Reduced motion honoured");
  await page.locator("[data-spelling]").fill("x");
  await page.locator("[data-check-spelling]").click();
  await page.locator("[data-answer]").waitFor();
  check(await page.locator('.vocab-spell-result[data-correct="false"] mark').count()>0,"A wrong spelling marks the letters to fix");
  check(await page.locator('[data-rating="again"].ui-primary').count()===1,"A wrong spelling suggests Again");
  const first=await page.locator("[data-answer] h2").textContent();
  await page.keyboard.press("3");
  await page.waitForFunction(()=>document.querySelector("[data-answer]")===null);
  const rated=(await getState()).records.find(r=>r.kind==="error" && r.data.cue===first);
  check(rated?.data.interval>=0 && rated?.data.due>=rated?.data.lastReviewed,"Rating and next date persisted");
  check((await getState()).records.some(r=>r.kind==="review" && r.data.cardId===rated.id && r.data.rating==="good"),"Grade appended to review history");
  await page.reload();
  await page.locator("[data-search]").fill(first);
  check(await page.locator(".word-entry").count()===1,"Reviewed starter survives reload without a duplicate");

  await page.locator("[data-topic]").selectOption("personal");
  await page.locator("[data-mode]").selectOption("spell");
  await page.locator("[data-study]").click();
  check(await page.locator("[data-google-link]").count()===0,"Spelling keeps the term hidden in links");
  for(const [index,rating] of ["again","good","good"].entries()){
    await page.locator('[data-say="local"]').click();
    const word=await page.evaluate(()=>window.testPronunciations.at(-1).text);
    if(index===2)check(word===legacy,"Missed card returns at the end of the same session");
    await page.locator(".vocab-response input").fill(word.toUpperCase());
    await page.locator("[data-check-spelling]").click();
    await page.getByText("Correct spelling",{exact:true}).waitFor();
    await page.locator("[data-rating="+rating+"]").click();
    await page.locator("[data-answer]").waitFor({state:"hidden"});
  }
  await page.locator("[data-close-session]").click();

  await page.goto(base+"/#overview");
  await page.locator("[data-open-daily]").click();
  const choices=page.locator("[data-daily-choice]");
  await choices.first().waitFor();
  const choiceCount=await choices.count();
  check(choiceCount>=2 && choiceCount<=4,"Today's words offer 2 to 4 meanings to choose from");
  check(await page.locator("[data-daily-words] .daily-meaning").count()===0,"The meaning is not shown before a choice is made");
  const daily=(await page.locator("[data-daily-words] .daily-word").textContent()).trim();
  await choices.first().click();
  await page.locator("[data-daily-spell]").waitFor();
  check(await page.locator('[data-daily-choice][data-correct="true"]').count()===1,"Exactly one choice is marked correct after choosing");
  await page.locator("[data-daily-spell]").click();
  await page.locator("[data-spelling]").waitFor();
  await page.keyboard.type(daily);
  await page.keyboard.press("Enter");
  await page.locator(".vocab-spell-result").waitFor();
  check((await getState()).records.some(r=>r.kind==="review" && r.data.mode==="daily"),"Today's words saved a daily review");
  await page.locator("[data-daily-close]").click();

  await page.setViewportSize({width:390,height:844});
  await page.locator("#language").selectOption("zh-TW");
  await page.waitForFunction(()=>document.documentElement.lang==="zh-TW");
  check(await page.locator('#quick-nav a[href="#vocabulary"]').isVisible(),"Vocabulary quick access on mobile");
  check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"No horizontal mobile overflow");
  for(const width of [375,768,1024,1440]) {
    await page.setViewportSize({width,height:844});
    check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"No horizontal overflow at "+width);
  }
  await page.setViewportSize({width:1440,height:1000});
  const restored=await page.evaluate(async backup=>{
    const headers={"X-Study-Request":"1","Content-Type":"application/json"};
    const {generation}=await fetch("/api/state",{headers}).then(r=>r.json());
    return (await fetch("/api/restore",{method:"POST",headers,body:JSON.stringify({backup,expected:generation})})).ok;
  },backup);
  check(restored,"Restore isolated test data");
  check(!errors.length,errors.join("; "));
  return "Existing vocabulary, add/edit, both pronunciation choices, cloze reveal, keyboard rating, schedule, reduced motion and mobile UI passed.";
}
