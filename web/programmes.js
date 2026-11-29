const labels = {
  title: ["PhD and funding applications", "博士班與獎學金申請"],
  intro: ["Check each programme’s official page and record its requirements here.", "請核對各計畫的官方網頁，並在此記錄申請條件。"],
  programme: ["Programme and institution", "系所與學校"],
  funding: ["Funding or scholarship", "資助或獎學金"],
  deadline: ["Application deadline", "申請截止日"],
  fundingDeadline: ["Funding deadline", "獎學金截止日"],
  source: ["Official requirements URL", "官方申請條件網址"],
  overall: ["Minimum overall", "最低總分"],
  minimum: ["Minimum per skill", "單科最低分數"],
  notes: ["Notes and next action", "備註與下一步"],
  add: ["Save application", "儲存申請紀錄"],
  edit: ["Edit", "編輯"],
  cancel: ["Clear form", "清除欄位"],
  saved: ["Application saved.", "已儲存申請紀錄。"],
  empty: ["Add a programme to track its deadlines and IELTS requirements.", "新增計畫以追蹤截止日與 IELTS 要求。"],
  bad: ["Enter an official http or https URL.", "請輸入以 http 或 https 開頭的官方網址。"],
  visit: ["Open requirements", "查看申請條件"]
};
const bands = [["Listening","聽力"],["Reading","閱讀"],["Writing","寫作"],["Speaking","口說"]];

function safeUrl(value) {
  try {
    const url = new URL(value);
    return ["https:","http:"].includes(url.protocol) && !url.username && !url.password ? url.href : "";
  } catch { return ""; }
}

export function renderTracker(root, {t,esc,records,save}) {
  const label = name => esc(t(...labels[name]));
  let editing, active = true;
  const input = (key, options) => '<label>'+label(key)+'<input name="'+key+'" '+options+'></label>';
  root.innerHTML = '<section class="panel"><h2>'+label("title")+'</h2><p class="hint">'+label("intro")+'</p><div class="two-col spaced"><form data-application>'+
    input("programme",'required maxlength="180"')+input("funding",'maxlength="180"')+
    '<div class="fields">'+input("deadline",'type="date"')+input("fundingDeadline",'type="date"')+'</div>'+
    input("source",'required type="url" maxlength="500"')+
    input("overall",'type="number" min="0" max="9" step=".5"')+
    '<fieldset><legend>'+label("minimum")+'</legend><div class="fields">'+bands.map(([name,zh])=>'<label>'+esc(t(name,zh))+'<input type="number" min="0" max="9" step=".5" name="'+name+'"></label>').join("")+'</div></fieldset>'+
    '<label>'+label("notes")+'<textarea name="notes" maxlength="2500" rows="3"></textarea></label><div class="actions"><button class="primary">'+label("add")+'</button><button type="reset">'+label("cancel")+'</button></div><p role="status" data-application-status></p></form><div data-applications></div></div></section>';
  const form=root.querySelector("form"), result=root.querySelector("[data-applications]"), status=root.querySelector("[data-application-status]");
  function show() {
    const list=records.filter(r=>r.kind==="application").sort((a,b)=>(a.data.deadline || "9999").localeCompare(b.data.deadline || "9999"));
    result.innerHTML=list.length ? list.map(({id,data:d})=>{
      const source=safeUrl(d.source), minima=bands.filter(([n])=>d[n]!=="" && d[n]!=null).map(([n,z])=>esc(t(n,z))+" "+esc(d[n]));
      return '<article class="result-row"><div class="grow"><h3>'+esc(d.programme)+'</h3>'+
        (d.funding?'<p>'+esc(d.funding)+'</p>':'')+
        (d.deadline?'<small>'+label("deadline")+' · <time>'+esc(d.deadline)+'</time></small>':'')+
        (d.fundingDeadline?'<small>'+label("fundingDeadline")+' · <time>'+esc(d.fundingDeadline)+'</time></small>':'')+
        (d.overall!=="" && d.overall!=null?'<small>'+label("overall")+' · '+esc(d.overall)+'</small>':'')+
        (minima.length?'<small>'+minima.join(" · ")+'</small>':'')+
        (d.notes?'<p class="record-copy">'+esc(d.notes)+'</p>':'')+
        (source?'<a href="'+esc(source)+'" target="_blank" rel="noopener noreferrer">'+label("visit")+' ↗</a>':'')+
        '</div><button type="button" data-edit="'+esc(id)+'">'+label("edit")+'</button></article>';
    }).join("") : '<p>'+label("empty")+'</p>';
    result.querySelectorAll("[data-edit]").forEach(button=>button.onclick=()=>{
      const row=list.find(item=>item.id===button.dataset.edit);
      editing=row.id;
      for(const field of form.elements) if(field.name) field.value=row.data[field.name] ?? "";
      form.elements.programme.focus();
    });
  }
  form.onreset=()=>{editing=undefined;status.textContent="";};
  form.onsubmit=async e=>{
    e.preventDefault();
    const data=Object.fromEntries([...new FormData(form)].map(([key,value])=>[key,value.trim()]));
    data.source=safeUrl(data.source);
    if(!data.source || !data.programme) {status.textContent=t(...labels.bad); return;}
    const button=form.querySelector("button");
    button.disabled=true;
    try {
      await save("application",data,editing);
      if(active) {form.reset();show();status.textContent=t(...labels.saved);}
    } catch(error) {if(active) status.textContent=error.message;}
    finally {button.disabled=false;}
  };
  show();
  return ()=>{active=false;};
}
