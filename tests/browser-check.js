async page => {
  const base = new URL(page.url()).origin;
  if (!base.endsWith(":8801")) throw new Error("Run against the isolated port 8801 test instance.");
  const failures = [];
  page.on("pageerror", error => failures.push(error.message));
  const check = (ok, label) => { if (!ok) throw new Error(label); };
  const shown = selector => page.locator(selector).waitFor({state:"visible",timeout:5000});
  const go = async (route, selector) => { await page.goto(base+"/#"+route); await shown(selector); };
  const state = () => page.evaluate(() => fetch("/api/state",{headers:{"X-Study-Request":"1"}}).then(r=>r.json()));
  const original = await state();
  const startBackup=await page.evaluate(async()=>{
    const result=await fetch("/api/backups",{method:"POST",headers:{"X-Study-Request":"1","Content-Type":"application/json"},body:"{}"});
    return (await result.json()).backup.name;
  });
  const marker = "QA-"+Date.now();
  await page.evaluate(()=>{
    for(const key of ["ielts-academic-mock-v1","practice-v1-reading","practice-v1-listening"])sessionStorage.removeItem(key);
  });

  await go("overview",".overview-next");
  const shortcuts=page.getByRole("navigation",{name:"Practice by skill"});
  check(await shortcuts.getByRole("link").count()===4,"Four skill shortcuts on the overview");
  await shortcuts.getByRole("link",{name:"Reading",exact:true}).click();
  await shown('[data-start="learning"]');
  await go("overview",".overview-next");
  const firstTask=page.locator("[data-task]").first();
  if(await firstTask.getAttribute("aria-pressed")!=="true")await firstTask.click();
  await page.locator('[data-task][aria-pressed="true"]').first().waitFor();
  await go("practice",".practice-tile:first-child");
  check(await page.locator(".practice-tile").count()===4,"Four-skill practice hub");
  const practiceResources=page.getByRole("navigation",{name:"Full tests and materials"});
  check(await practiceResources.getByRole("link",{name:"Atlas question bank"}).getAttribute("href")==="/atlas/index.html","Direct Atlas link");
  await practiceResources.getByRole("link",{name:"Full mock"}).click();
  await shown('[data-mock-source]');
  await page.locator("[data-mock-source]").fill(marker);
  await page.locator('[data-mock-section="0"]').click();
  check(/^(29:\d{2}|30:00)$/.test(await page.locator('[data-mock-timer="0"]').textContent()),"Mock countdown starts");
  await page.reload();
  await shown('[data-mock-section="0"]');
  check((await page.locator('[data-mock-section="0"]').textContent()).includes("Finish"),"Mock countdown restores on reload");
  await page.locator('[data-mock-section="0"]').click();
  for(const i of [1,2,3]) {
    const section=page.locator('[data-mock-section="'+i+'"]');
    await section.click();
    await section.click();
  }
  await page.locator("[data-copy-source]").click();
  check(await page.locator("#score-form [name=source]").inputValue()===marker,"Completed mock copies the source to Diagnostics");
  for(const [name,value] of Object.entries({source:marker,Listening:"8",Reading:"8",Writing:"7",Speaking:"7"})) {
    await page.locator('#score-form [name="'+name+'"]').fill(value);
  }
  await page.locator('#score-form [name="rater"]').selectOption("teacher");
  await page.locator("#score-form button").click();
  await page.getByText(marker,{exact:false}).first().waitFor();
  check((await state()).records.some(r=>r.kind==="score" && r.data.source===marker),"Diagnostic persisted");

  await go("reading","[data-start=exam]");
  await page.locator("[data-start=exam]").click();
  check(await page.locator(".pp-summary").count()===0,"Answers hidden during reading test");
  for(const [index,value] of ["FALSE","TRUE","NOT GIVEN","rain","Testing another explanation for the gap","soil"].entries()) {
    const question=page.locator("#pp-q"+index);
    if([0,1,2,4].includes(index)) await question.selectOption(value);
    else await question.fill(value);
  }
  await page.reload();
  await shown("#pp-q3");
  check(await page.locator("#pp-q3").inputValue()==="rain","Exam draft recovered");
  await page.locator("[data-submit]").click();
  await shown(".pp-summary");
  check((await page.locator(".pp-summary h2").textContent()).includes("5 / 6"),"Reading key");
  const cause=page.locator("[data-error] select");
  await cause.selectOption({index:1});
  await page.locator("[data-error] button").click();
  await page.getByText(/Added to review/).first().waitFor();

  await go("listening","[data-start=exam]");
  await page.locator("[data-start=exam]").click();
  await page.locator("[data-play]").click();
  await page.waitForFunction(()=>document.querySelector("audio")?.currentTime > 0);
  check(await page.locator("[data-play]").isDisabled(),"Listening single play");
  for(const [i,value] of ["bakery","09:30","binoculars","yellow"].entries()) await page.locator("#pp-q"+i).fill(value);
  await page.locator("[data-submit]").click();
  await shown(".pp-summary");
  check((await page.locator(".pp-summary h2").textContent()).includes("4 / 4"),"Listening key");
  await page.locator("[data-lab]").click();
  await shown("[data-player]");
  await page.locator("[data-show]").click();
  await shown("[data-script]");

  await go("writing","[data-text]");
  await page.locator("[data-text]").fill("The first proposal considers access to a public service. "+marker);
  await page.locator("[data-save]").click();
  await shown("[data-version]");
  await page.locator("[data-text]").fill("The revised argument explains how access could be measured. "+marker);
  await page.locator("[data-save]").click();
  await page.waitForFunction(()=>document.querySelector("[data-version]")?.options.length>=2);
  await page.locator("[data-feedback]").click();
  await shown("[data-feedback-panel]");
  check((await page.locator("[data-prompt]").inputValue()).includes(marker),"Tutor prompt includes the draft");

  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia=async ()=>{
      const context=new AudioContext();
      await context.resume();
      const oscillator=context.createOscillator(), gain=context.createGain();
      const destination=context.createMediaStreamDestination();
      gain.gain.value=0.001;
      oscillator.connect(gain).connect(destination);
      oscillator.start();
      return destination.stream;
    };
  });
  await page.goto(base+"/?test=media#speaking");
  await shown("[data-record]");
  await page.locator("[data-record]").click();
  await page.waitForFunction(()=>!document.querySelector("[data-stop]")?.disabled);
  await page.waitForTimeout(400);
  await page.locator("[data-stop]").click();
  await shown("[data-audio] [data-load-clip]");
  check(!(await state()).records.some(row=>row.kind==="studio_audio" && row.data.audio),"Audio excluded from startup state");
  await page.locator("[data-audio] [data-load-clip]").click();
  await shown("[data-audio] audio");
  await page.locator("[data-text]").fill("A short test transcript "+marker);
  await page.locator("[data-save]").click();
  await shown("[data-version]");
  await page.reload();
  await shown("[data-audio] [data-load-clip]");
  check(!(await page.locator("[data-audio] audio").isVisible()),"Recording waits for a playback click");
  await page.locator("[data-audio] [data-load-clip]").click();
  await shown("[data-audio] audio");

  await go("phd","[data-application]");
  await page.locator("[name=programme]").fill("QA doctoral programme "+marker);
  await page.locator("[name=source]").fill("https://example.com/requirements");
  await page.locator("[name=overall]").fill("7.5");
  await page.locator("[data-application] button.primary").click();
  await shown("[data-edit]");

  await go("library",".pp-library");
  check(await page.getByRole("link",{name:"IELTS Academic sample questions",exact:false}).count()>0,"Official library");
  const materialForm=page.locator("[data-register]");
  const titlePdf=marker+" reading PDF", titleAudio=marker+" listening audio", book=marker+" Cambridge";
  for(const [title,name,mimeType,contents] of [[titlePdf,"reading.pdf","application/pdf","%PDF-1.4"],[titleAudio,"listening.wav","audio/wav","RIFF"]]){
    await materialForm.locator('[name="file"]').setInputFiles({name,mimeType,buffer:Buffer.from(contents)});
    for(const [field,value] of Object.entries({title,book,test:"Test 1",section:"Section 1",source:"QA fixture"})){
      await materialForm.locator(`[name="${field}"]`).fill(value);
    }
    await materialForm.getByRole("button",{name:"Add to library",exact:true}).click();
    await page.getByText(title,{exact:true}).waitFor();
  }
  check(await page.getByRole("heading",{name:book,exact:true}).count()===1,"Materials grouped by book");
  const fileType=page.getByLabel("File type");
  await fileType.selectOption("pdf");
  check(await page.getByText(titlePdf,{exact:true}).isVisible() && !await page.getByText(titleAudio,{exact:true}).count(),"PDF filter");
  await fileType.selectOption("audio");
  check(await page.getByText(titleAudio,{exact:true}).isVisible() && !await page.getByText(titlePdf,{exact:true}).count(),"Audio filter");
  await page.getByLabel("Search materials").fill("unmatched material");
  check(await page.getByText("No matching materials.").isVisible(),"Search combines with file type");
  await page.locator("#language").selectOption("zh-TW");
  await page.waitForFunction(()=>document.documentElement.lang==="zh-TW");
  await page.reload();
  await page.waitForFunction(()=>document.documentElement.lang==="zh-TW");
  check((await state()).records.some(r=>r.kind==="speaking" && r.data.text.includes(marker)),"Language preserved practice history");
  await page.locator("#language").selectOption("en");
  await page.waitForFunction(()=>document.documentElement.lang==="en");

  await go("review","#new-card");
  for(const [name,value] of Object.entries({cause:"QA paraphrase",cue:marker+" review",answer:"Find the quoted evidence.",source:"QA"})) {
    await page.locator('#new-card [name="'+name+'"]').fill(value);
  }
  await page.locator("#new-card button").click();
  const card=page.locator(".management-card").filter({hasText:marker+" review"});
  await card.locator("summary").click();
  check(await card.getByText("Find the quoted evidence.").isVisible(),"Notebook reveals correction");
  await card.locator("[data-review=known]").click();
  await card.waitFor({state:"hidden"});
  const notebook=(await state()).records;
  const reviewed=notebook.find(row=>row.data.cue===marker+" review");
  check(reviewed?.data.fsrs && notebook.some(row=>row.kind==="review" && row.data.cardId===reviewed.id),"Notebook FSRS review persisted");

  await go("settings","#export");
  const complete=await state();
  await page.locator("#export").click();
  await page.waitForFunction(()=>[...document.querySelector('select[name="backup"]').options].filter(option=>option.value.startsWith("study-backup-")).length>=2);
  await page.locator('select[name="backup"]').selectOption(startBackup);
  await page.locator('select[name="backup"]').locator("xpath=ancestor::form").locator("button").click();
  await shown("#approve-restore");
  await page.locator("#approve-restore").click();
  await page.locator("#approve-restore").waitFor({state:"hidden"});
  check((await state()).records.length===original.records.length,"Backup restore");
  check(complete.records.length>original.records.length+7,"Session records persisted");
  await page.setViewportSize({width:390,height:844});
  await go("overview",".overview-next");
  check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"No mobile page overflow");
  await page.locator('#quick-nav button').click();
  const more=page.locator(".desk-menu");
  await shown(".desk-menu[open]");
  await more.locator('a[href="#settings"]').click();
  await shown("#export");
  check(!await more.isVisible(),"Mobile sheet closes after navigation");
  await page.setViewportSize({width:1440,height:1000});
  await go("overview",".overview-next");
  check(failures.length===0,failures.join("; "));
  return "Dashboard shortcuts, full mock, Atlas entry, material grouping and filters, practice, bilingual persistence, backup restore and mobile layout passed.";
}
