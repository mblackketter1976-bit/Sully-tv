"use strict";
/* "I have 47 minutes": which free titles finish in the time you have.
   Uses only confirmed runtimes and links that currently pass the availability rules. Nothing plays here. */
(function(){
const ROOM="⏱️ I Have Time",MIN=5,MAX=480,GAPS=[0,5,10,15,20,30],DELAYS=[0,5,10,15,30],PRESETS=[15,30,47,60,90,120,180];
const LANGS=[["all","Any language"],["en","English"],["es","Español"],["silent","No dialogue"]];
const whole=(value,min,max,fallback)=>{const n=/^\d{1,4}$/.test(value??"")?Number(value):NaN;return n>=min&&n<=max?n:fallback};
const pick=(value,list,fallback)=>list.includes(Number(value))&&value!==""&&value!==null?Number(value):fallback;
function readState(params){return {minutes:whole(params.get("m"),MIN,MAX,47),double:params.get("mode")==="double",gap:pick(params.get("gap"),GAPS,10),delay:pick(params.get("in"),DELAYS,0),lang:LANGS.some(l=>l[0]===params.get("lang"))?params.get("lang"):"all"}}
function writeState(s){const p=new URLSearchParams();if(s.minutes!==47)p.set("m",s.minutes);if(s.double)p.set("mode","double");if(s.double&&s.gap!==10)p.set("gap",s.gap);if(s.delay)p.set("in",s.delay);if(s.lang!=="all")p.set("lang",s.lang);return p}
const seconds=i=>typeof i.durationSeconds==="number"&&Number.isFinite(i.durationSeconds)&&i.durationSeconds>0?i.durationSeconds:null;
// Two editions of one film are not a double feature.
const work=i=>String(i._popArticle||i.wikiArticle||i.title).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/\([^)]*\)/g,"").replace(/[^\p{L}\p{N}]+/gu," ").trim();
const byName=(a,b)=>String(a.title).localeCompare(String(b.title),"en")||String(a.id).localeCompare(String(b.id),"en");
const shared=(a,b)=>{const other=new Set((b.genres||[]).map(g=>String(g).toLowerCase()));return (a.genres||[]).find(g=>other.has(String(g).toLowerCase()))||""};
function singles(pool,minutes){const budget=minutes*60;return pool.filter(i=>seconds(i)!==null&&seconds(i)<=budget).sort((a,b)=>seconds(b)-seconds(a)||(b._popularity??-1)-(a._popularity??-1)||byName(a,b))}
// Closest total first, with a small preference for a shared genre. Each film appears once so the list stays varied.
function pairs(pool,minutes,gap,limit=12){
 const budget=(minutes-gap)*60,least=Math.max(300,minutes*12),known=pool.filter(i=>seconds(i)>=least&&seconds(i)<=budget-least).sort((a,b)=>seconds(a)-seconds(b)||byName(a,b)),found=[];
 for(let i=0;i<known.length;i++)for(let j=i+1;j<known.length;j++){
  const left=budget-seconds(known[i])-seconds(known[j]);if(left<0)break;if(work(known[i])===work(known[j])||known[i].id===known[j].id)continue;
  const genre=shared(known[i],known[j]);found.push({first:known[i],second:known[j],left,genre,cost:left/60-(genre?6:0)});
 }
 found.sort((a,b)=>a.cost-b.cost||byName(a.first,b.first)||byName(a.second,b.second));
 const used=new Set(),out=[];for(const p of found){const a=work(p.first),b=work(p.second);if(used.has(a)||used.has(b))continue;used.add(a);used.add(b);out.push(p);if(out.length>=limit)break}
 return out;
}
const upMinute=ms=>Math.ceil(ms/60000)*60000;
function clock(ms,now=Date.now()){
 const d=new Date(ms),day=x=>new Date(x.getFullYear(),x.getMonth(),x.getDate()),days=Math.round((day(d)-day(new Date(now)))/86400000);
 return d.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"})+(days===1?" tomorrow":days>1?" "+d.toLocaleDateString("en-US",{weekday:"long"}):"");
}
const length=s=>{const m=Math.max(1,Math.round(s/60));return m<60?m+" min":Math.floor(m/60)+" hr"+(m%60?" "+m%60+" min":"")};
const spoken=m=>m<60?m+" minutes":length(m*60);
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
function timeTag(offset){const t=el("time");t.dataset.offset=String(offset);return t}
let timer=null,refresh=null;
document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh?.()});
function show(root,params){
 clearInterval(timer);
 const state=readState(params),intro=el("p","muted","Pick your time and see what finishes before it runs out. Only titles with a confirmed length and a current free link are shown.");
 const form=el("form","flicktownPlanner");form.setAttribute("aria-label","Time you have");form.onsubmit=e=>e.preventDefault();
 const box=el("fieldset"),legend=el("legend","","How long do you have?"),presets=el("div","flicktownPlannerRow"),row=el("div","flicktownPlannerRow"),options=el("div","flicktownPlannerRow");
 const range=el("input"),number=el("input");range.type="range";range.min=MIN;range.max=240;range.step=1;range.setAttribute("aria-label","Minutes available, slider");
 number.type="number";number.min=MIN;number.max=MAX;number.step=1;number.inputMode="numeric";
 const label=(text,control)=>{const l=el("label","",text);l.append(control);return l};
 const menu=(text,list,value,change)=>{const s=el("select");for(const [v,t] of list)s.add(new Option(t,v));s.value=String(value);s.dataset.arrows="move";s.onchange=()=>{change(s.value);update()};return [label(text,s),s]};
 const slide=label("Slide to choose",range);slide.style.flex="3 1 220px";row.append(slide,label("Minutes",number));
 const chips=PRESETS.map(m=>{const b=sullyAction(length(m*60),()=>{state.minutes=m;update()},"flicktownChip");b.setAttribute("aria-label",spoken(m));presets.append(b);return [m,b]});
 const one=sullyAction("One title",()=>{state.double=false;update()},"flicktownChip"),two=sullyAction("Double feature",()=>{state.double=true;update()},"flicktownChip"),kinds=el("div","flicktownPlannerRow");kinds.setAttribute("role","group");kinds.setAttribute("aria-label","How many titles");kinds.append(one,two);
 const [gapLabel,gapSelect]=menu("Break between titles",GAPS.map(g=>[g,g?g+" minutes":"No break"]),state.gap,v=>state.gap=Number(v));
 const [delayLabel]=menu("Starting",DELAYS.map(d=>[d,d?"In "+d+" minutes":"Now"]),state.delay,v=>state.delay=Number(v));
 const [langLabel]=menu("Language",LANGS,state.lang,v=>state.lang=v);
 options.append(delayLabel,gapLabel,langLabel);box.append(legend,presets,row);form.append(box,kinds,options);
 const status=el("p","flicktownPlanStatus");status.setAttribute("role","status");const until=el("p","flicktownPlanNote");
 const results=el("div","flicktownPlanResults"),more=sullyAction("Show more",()=>{limit+=24;paint(true)},"sullyCleanButton"),notes=el("div","flicktownPlanNote");more.hidden=true;
 root.append(intro,form,status,until,results,more,notes);status.textContent="Loading titles…";
 let direct=[],links=[],popularity={scores:{}},ready=false,limit=24,signature="";
 range.oninput=()=>{state.minutes=Number(range.value);update()};
 number.oninput=()=>{const n=whole(number.value,MIN,MAX,null);if(n!==null){state.minutes=n;update(number)}};number.onchange=()=>{state.minutes=whole(number.value,MIN,MAX,state.minutes);update()};
 function update(typing){
  range.value=Math.min(240,state.minutes);range.setAttribute("aria-valuetext",spoken(state.minutes));if(typing!==number)number.value=state.minutes;
  for(const [m,b] of chips)b.setAttribute("aria-pressed",String(m===state.minutes));one.setAttribute("aria-pressed",String(!state.double));two.setAttribute("aria-pressed",String(state.double));
  gapLabel.hidden=!state.double;limit=24;flicktownSetFeatureQuery(writeState(state));paint();
 }
 const pool=()=>flicktownFreeEntries(direct,links,popularity).filter(i=>state.lang==="all"||sullyTitleLanguageMatches(i,state.lang));
 function times(){
  const now=Date.now(),start=now+state.delay*60000;until.textContent="Your time runs out at "+clock(upMinute(start+state.minutes*60000),now)+". End times assume you start "+(state.delay?"in "+state.delay+" minutes":"now")+". Provider ads and pauses add to them.";
  for(const t of results.querySelectorAll("time[data-offset]")){const at=upMinute(start+Number(t.dataset.offset)*1000);t.dateTime=new Date(at).toISOString();t.textContent=clock(at,now)}
 }
 function suggest(minutes,text){results.append(sullyAction(text,()=>{state.minutes=minutes;update();number.focus({preventScroll:true})},"flicktownChip"))}
 function paint(force){
  if(!ready||!results.isConnected)return;
  const all=pool(),known=all.filter(i=>seconds(i)!==null),unknown=all.length-known.length,list=state.double?pairs(all,state.minutes,state.gap):singles(all,state.minutes);
  const next=JSON.stringify([state,limit,unknown,list.map(x=>state.double?[x.first.id,x.second.id]:x.id)]);if(!force&&next===signature){times();return}signature=next;
  results.replaceChildren();results.className="flicktownPlanResults";more.hidden=true;
  if(!list.length){
   status.textContent=(state.double?"No two different titles fit ":"No title fits ")+spoken(state.minutes)+(state.double&&state.gap?" with a "+state.gap+"-minute break":"")+".";
   const shortest=known.map(seconds).sort((a,b)=>a-b)[0];
   if(state.double){let m=state.minutes;while(m<MAX&&!pairs(all,m,state.gap,1).length)m+=5;m=Math.min(m,MAX);if(m>state.minutes&&pairs(all,m,state.gap,1).length)suggest(m,"Try "+spoken(m))}
   else if(shortest)suggest(Math.min(MAX,Math.max(MIN,Math.ceil(shortest/60))),"The shortest is "+length(shortest)+". Use that");
   if(state.lang!=="all")results.append(sullyAction("Any language",()=>{state.lang="all";langLabel.querySelector("select").value="all";update()},"flicktownChip"));
  }else if(state.double){
   status.textContent=list.length+" double feature"+(list.length===1?" fits ":"s fit ")+spoken(state.minutes)+", closest fit first.";
   const ul=el("ul","flicktownPairs");
   for(const p of list){
    const li=el("li","flicktownPair"),steps=el("ol"),a=seconds(p.first),begin=a+state.gap*60;
    const step=(offset,name,detail,item)=>{const s=el("li"),body=el("div"),strong=el("strong","",name);body.append(strong,el("small","",detail));if(item)body.append(opener(item));s.append(timeTag(offset),body);steps.append(s)};
    step(0,p.first.title,facts(p.first),p.first);if(state.gap)step(a,"Break",state.gap+" minutes");step(begin,p.second.title,facts(p.second),p.second);
    const end=el("p","flicktownEnds","Ends about ");end.append(timeTag(begin+seconds(p.second)),el("span","",Math.floor(p.left/60)+" min to spare"+(p.genre?" · paired because both are "+p.genre.toLowerCase():"")));
    li.append(steps,end);ul.append(li);
   }
   results.append(ul);
  }else{
   status.textContent=list.length+" title"+(list.length===1?" fits ":"s fit ")+spoken(state.minutes)+", closest fit first.";results.classList.add("sullyCleanProgramGrid");
   for(const i of list.slice(0,limit)){const card=sullyProgramCard(i,!i._direct),end=el("p","flicktownEnds","Ends about ");end.append(timeTag(seconds(i)),el("span","",Math.floor((state.minutes*60-seconds(i))/60)+" min to spare"));card.append(end);results.append(card)}
   more.hidden=list.length<=limit;
  }
  notes.replaceChildren();if(unknown)notes.append(unknown+" free title"+(unknown===1?" has":"s have")+" no confirmed length, mostly series, so we left "+(unknown===1?"it":"them")+" out rather than guess. ",sullyAction("See them",()=>{location.hash="#/on-demand?length=unknown"},"sullyTextButton"));
  times();
 }
 const facts=i=>[i.year,length(seconds(i)),"Free on "+(i.provider||"provider")].filter(Boolean).join(" · ");
 function opener(i){if(i._direct){const b=sullyAction("Play "+i.title,()=>sullyOpenProgram(i),"sullyTextButton");return b}const a=el("a","","Open on "+(i.provider||"provider")+" ↗");a.href=i.url;a.target="_blank";a.rel="noopener noreferrer";a.setAttribute("aria-label","Open "+i.title+" on "+(i.provider||"provider"));return a}
 update();
 Promise.all([sullyGetPlayable().catch(()=>[]),sullyGetProviderTitles(),flicktownGetPopularity()]).then(([a,b,c])=>{if(!results.isConnected)return;direct=a;links=b;popularity=c;ready=true;if(!b.length&&!a.length){status.textContent="The title list is unavailable right now. Please try again.";return}paint();timer=setInterval(()=>{if(!results.isConnected){clearInterval(timer);return}if(!document.hidden)paint()},15000)});
 refresh=()=>{if(results.isConnected)paint()};
}
globalThis.FlicktownTime={singles,pairs,readState,clock};
flicktownRegisterFeature(ROOM,show);
})();
