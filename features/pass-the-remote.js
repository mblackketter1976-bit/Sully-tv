"use strict";
/* Pass the Remote: two people choose separately, then see what suits them both.
   Nothing is sent to a server. Choices stay in this tab (sessionStorage) or travel inside a short code the first person shares.
   A code only hides the choices; it is not encryption. The same two sets of choices and the same catalogue always give the same order. */
(function(){
const ROOM="🤝 Pass the Remote",KEY="flicktownTogether",ALPHABET="0123456789ABCDEFGHJKMNPQRSTVWXYZ",VERSION=1,DAYS=7;
// Order is part of the code format: add new moods at the end only.
const MOODS=[["laugh","😂","A laugh",["comedy"]],["thrill","👻","A scare or a thrill",["horror","thriller","action"]],["mystery","🕵️","A mystery",["mystery","crime"]],["adventure","🤠","An adventure",["adventure","western","fantasy","sci-fi"]],["heart","💛","Something with heart",["romance","drama"]],["wonder","🌌","A sense of wonder",["space","science","nature","sci-fi"]],["learn","💡","To learn something",["documentary","history","biography","technology","education","educational"]],["family","🧸","Family fun",["family","children","animation"]],["easy","🍵","Something easygoing",["travel","cooking","food","lifestyle","home & how-to","arts","musical"]]];
const LIMITS=[0,30,45,60,90,120,150,180];
const genres=i=>new Set((i.genres||[]).map(g=>String(g).toLowerCase())),fits=(set,m)=>MOODS[m][3].some(g=>set.has(g));
const valid=p=>!!p&&Array.isArray(p.moods)&&p.moods.length>0&&p.moods.length<=3&&new Set(p.moods).size===p.moods.length&&p.moods.every(m=>Number.isInteger(m)&&m>=0&&m<MOODS.length)&&(p.avoid===null||Number.isInteger(p.avoid)&&p.avoid>=0&&p.avoid<MOODS.length&&!p.moods.includes(p.avoid))&&LIMITS.includes(p.limit);

/* Code: version 3 bits, moods 9, avoid 4, limit 3, UTC day 10, CRC 6 = 35 bits = 7 characters. */
const utcDay=now=>Math.floor(now/86400000);
function crc(bits){let r=0;for(const b of bits+"000000"){r=(r<<1)|Number(b);if(r&64)r^=0x43}return r}
function encode(p,now=Date.now()){
 const n=(v,w)=>v.toString(2).padStart(w,"0"),body=n(VERSION,3)+MOODS.map((_,m)=>p.moods.includes(m)?1:0).join("")+n(p.avoid===null?15:p.avoid,4)+n(LIMITS.indexOf(p.limit),3)+n(utcDay(now)%1024,10),bits=body+n(crc(body),6);
 return bits.match(/.{5}/g).map(b=>ALPHABET[parseInt(b,2)]).join("");
}
function decode(text,now=Date.now()){
 const code=String(text??"").toUpperCase().replace(/[\s-]/g,"").replace(/[IL]/g,"1").replace(/O/g,"0");if(code.length!==7||[...code].some(c=>!ALPHABET.includes(c)))return {error:"bad"};
 const bits=[...code].map(c=>ALPHABET.indexOf(c).toString(2).padStart(5,"0")).join(""),at=(a,w)=>parseInt(bits.slice(a,a+w),2);if(crc(bits.slice(0,29))!==at(29,6))return {error:"bad"};
 if(at(0,3)!==VERSION)return {error:"version"};
 const avoid=at(12,4),picks={moods:MOODS.map((_,m)=>m).filter(m=>bits[3+m]==="1"),avoid:avoid===15?null:avoid,limit:LIMITS[at(16,3)]};if(!valid(picks))return {error:"bad"};
 const age=(utcDay(now)-at(19,10)+1024*64)%1024;return age<=DAYS?{picks,code}:{error:age>=512?"future":"expired"};
}
const pretty=code=>code.slice(0,3)+"-"+code.slice(3);
const WHY={bad:"That code does not look right. Check it and try again.",version:"That code is from a different version of Flicktown. Ask for a new one.",expired:"That code has expired. Codes last "+DAYS+" days, so ask for a new one.",future:"That code has a date in the future. Check the date on both devices, then make a new one."};

/* Ranking. Both people must get something: the less-pleased person's score counts first, then the total, then popularity, then name. */
const work=i=>String(i._popArticle||i.wikiArticle||i.title).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/\([^)]*\)/g,"").replace(/[^\p{L}\p{N}]+/gu," ").trim();
const length=i=>typeof i.durationSeconds==="number"&&Number.isFinite(i.durationSeconds)&&i.durationSeconds>0?i.durationSeconds:null;
const limitOf=(a,b)=>Math.min(a.limit||Infinity,b.limit||Infinity);
function rank(pool,a,b){
 const limit=limitOf(a,b),out={both:[],one:[],unknown:0};
 for(const item of pool){
  const set=genres(item);if([a,b].some(p=>p.avoid!==null&&fits(set,p.avoid)))continue;const time=length(item);
  const hits=[a,b].map(p=>p.moods.filter(m=>fits(set,m)));if(!hits[0].length&&!hits[1].length)continue;
  if(limit!==Infinity){if(time===null){if(hits[0].length&&hits[1].length)out.unknown++;continue}if(time>limit*60)continue}
  const scores=[hits[0].length/a.moods.length,hits[1].length/b.moods.length];(hits[0].length&&hits[1].length?out.both:out.one).push({item,hits,low:Math.min(...scores),sum:scores[0]+scores[1]});
 }
 const order=(x,y)=>y.low-x.low||y.sum-x.sum||(y.item._popularity??-1)-(x.item._popularity??-1)||String(x.item.title).localeCompare(String(y.item.title),"en")||String(x.item.id).localeCompare(String(y.item.id),"en");
 const once=list=>{const seen=new Set();return list.sort(order).filter(x=>{const w=work(x.item);return !seen.has(w)&&seen.add(w)})};
 out.both=once(out.both);out.one=once(out.one);
 // A compromise list takes turns, so neither person is favoured.
 const mine=out.one.filter(x=>x.hits[0].length),yours=out.one.filter(x=>x.hits[1].length);out.one=[];for(let i=0;i<Math.max(mine.length,yours.length);i++)out.one.push(...[mine[i],yours[i]].filter(Boolean));
 return out;
}
globalThis.FlicktownTogether={MOODS,LIMITS,encode,decode,rank};

const blank=()=>({step:"first",draft:{moods:[],avoid:null,limit:0},first:null,second:null,received:false,note:""});
let state=null;
function load(){
 if(state)return state;state=blank();
 try{const s=JSON.parse(sessionStorage.getItem(KEY)||"null");if(s&&["first","pass","share","second","results"].includes(s.step)){
  const d=s.draft||{},draft={moods:Array.isArray(d.moods)?d.moods:[],avoid:d.avoid??null,limit:d.limit??0};state={...blank(),step:s.step,received:s.received===true,first:valid(s.first)?s.first:null,second:valid(s.second)?s.second:null,draft:!draft.moods.length||valid(draft)?draft:blank().draft};
  if(state.step!=="first"&&!state.first||state.step==="results"&&!state.second)state=blank();
 }}catch(e){}
 return state;
}
function save(){try{sessionStorage.setItem(KEY,JSON.stringify({...state,note:""}))}catch(e){}}
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
const names=list=>list.map(m=>MOODS[m][2].toLowerCase()).join(", ");
const minutes=m=>m<60?m+" min":Math.floor(m/60)+" hr"+(m%60?" "+m%60+" min":"");
let refresh=null,timer=null;document.addEventListener("visibilitychange",()=>{if(!document.hidden)refresh?.()});

function show(root,params){
 if(window.flicktownShared){params=new URLSearchParams(window.flicktownShared);delete window.flicktownShared}
 load();refresh=null;clearInterval(timer);
 // Choices never stay in the address, the history or a later bookmark.
 if(params.has("code")){
  const code=decode(params.get("code")),other=params.has("with")?decode(params.get("with")):null,problem=code.error||other?.error;
  if(problem){const own=state.first&&!state.received;if(!own)state=blank();state.note=WHY[problem]}
  else if(other){state={...blank(),step:"results",first:other.picks,second:code.picks}}
  else if(state.step==="share"&&state.first){state.second=code.picks;state.step="results"}
  else{state={...blank(),step:"second",first:code.picks,received:true}}
  save();flicktownSetFeatureQuery(new URLSearchParams());
 }else if([...params].length)flicktownSetFeatureQuery(new URLSearchParams());
 const area=el("div","flicktownTogether");root.append(area);
 const go=(step,change={})=>{Object.assign(state,{note:""},change,{step});save();draw(true)};
 const restart=()=>{state=blank();save();draw(true)};
 function heading(text,focus){const h=el("h2","",text);h.tabIndex=-1;area.append(h);if(focus){h.focus({preventScroll:true});area.scrollIntoView({block:"nearest"});scrollTo(0,0)}return h}
 function note(){const n=el("p","flicktownTogetherNote",state.note);n.setAttribute("role","status");area.append(n);return n}
 function draw(focus=false){
  refresh=null;clearInterval(timer);area.replaceChildren();
  if(state.step==="first"||state.step==="second")choose(focus);else if(state.step==="pass")cover(focus);else if(state.step==="share")share(focus);else results(focus);
 }
 function choose(focus){
  const first=state.step==="first",draft=state.draft;heading(first?"First person":"Your turn",focus);
  area.append(el("p","muted",first?"Choose what you feel like. The other person chooses separately, then Flicktown finds what suits you both.":state.received?"Someone shared their choices with you. They stay hidden until you finish.":"The first choices are saved and stay hidden until you finish."));const status=note();
  const group=(title,cls="flicktownPlannerRow")=>{const f=el("fieldset"),r=el("div",cls);f.append(el("legend","",title),r);area.append(f);return r};
  const moods=group("Tonight I want… (up to three)","flicktownMoods"),avoid=group("Not tonight (optional)"),limit=group("Time I have (optional)");
  const chips=(list,row,press)=>list.map(([value,text,icon])=>{const b=sullyAction("",()=>{press(value);sync()},"flicktownChip");if(icon){const i=el("span","",icon);i.setAttribute("aria-hidden","true");b.append(i," ")}b.append(text);b.dataset.value=String(value);row.append(b);return [value,b]});
  const moodChips=chips(MOODS.map((m,i)=>[i,m[2],m[1]]),moods,m=>{status.textContent="";if(draft.moods.includes(m))draft.moods=draft.moods.filter(x=>x!==m);else if(draft.moods.length>=3)status.textContent="Three is the most. Take one off first.";else{draft.moods=[...draft.moods,m].sort((a,b)=>a-b);if(draft.avoid===m)draft.avoid=null}});
  const avoidChips=chips([[null,"No limits"],...MOODS.map((m,i)=>[i,m[2]])],avoid,m=>{if(m!==null&&draft.moods.includes(m))status.textContent="You already picked that one for tonight.";else{status.textContent="";draft.avoid=m}});
  const limitChips=chips(LIMITS.map(m=>[m,m?minutes(m):"Any length"]),limit,m=>draft.limit=m);
  const actions=el("div","flicktownTogetherActions");area.append(actions);
  const ready=run=>()=>{if(!draft.moods.length){status.textContent="Pick at least one thing you feel like.";moodChips[0][1].focus();return}run({moods:[...draft.moods],avoid:draft.avoid,limit:draft.limit})};
  if(first){
   actions.append(sullyAction("Pass this device",ready(p=>go("pass",{first:p,draft:blank().draft})),"flicktownChip flicktownMain"),sullyAction("Send to their phone",ready(p=>go("share",{first:p,received:false})),"flicktownChip"));
   codeBox("Got a code from someone?","Use code",picks=>go("second",{first:picks,received:true,draft:blank().draft}));
  }else actions.append(sullyAction("Show our matches",ready(p=>go("results",{second:p,draft:blank().draft})),"flicktownChip flicktownMain"),sullyAction("Start over",restart,"flicktownChip"));
  area.append(el("p","flicktownPlanNote","Choices stay in this browser tab. No account, and your choices are never sent to Flicktown."));
  function sync(){for(const [v,b] of moodChips)b.setAttribute("aria-pressed",String(draft.moods.includes(v)));for(const [v,b] of avoidChips){b.setAttribute("aria-pressed",String(draft.avoid===v));b.toggleAttribute("data-off",v!==null&&draft.moods.includes(v))}for(const [v,b] of limitChips)b.setAttribute("aria-pressed",String(draft.limit===v));save()}
  sync();
 }
 function cover(focus){
  heading("Pass the remote",focus);const c=el("div","flicktownCover");c.append(el("span","","🤝"),el("p","","The first choices are saved and hidden. Hand this device to the other person."));c.firstChild.setAttribute("aria-hidden","true");
  c.append(sullyAction("I'm the other person",()=>go("second"),"flicktownChip flicktownMain"),sullyAction("Start over",restart,"flicktownChip"));area.append(c);
 }
 function codeBox(title,button,use){
  const form=el("form","flicktownCodeBox"),label=el("label","",title),input=el("input"),error=el("p","flicktownTogetherNote");input.type="text";input.maxLength=12;input.autocomplete="off";input.autocapitalize="characters";input.spellcheck=false;input.placeholder="ABC-1234";error.setAttribute("role","status");
  label.append(input);const b=el("button","flicktownChip",button);b.type="submit";const row=el("div","flicktownPlannerRow");row.append(label,b);form.append(row,error);area.append(form);
  form.onsubmit=e=>{e.preventDefault();const r=decode(input.value);if(r.error){error.textContent=WHY[r.error];input.focus();return}use(r.picks,r.code,error)};return form;
 }
 function sharePanel(link,code,label){
  const panel=el("div","flicktownShare"),side=el("div"),status=el("p","flicktownTogetherNote");status.setAttribute("role","status");
  if(code){side.append(el("p","flicktownPlanNote","Code"),el("p","flicktownCode",pretty(code)))}
  const field=el("input");field.type="text";field.readOnly=true;field.value=link;field.setAttribute("aria-label",label);field.onfocus=()=>field.select();side.append(field);
  const row=el("div","flicktownPlannerRow");row.append(sullyAction("Copy link",async()=>{try{await navigator.clipboard.writeText(link);status.textContent="Link copied."}catch(e){field.focus();field.select();status.textContent="Press and hold, or Ctrl+C, to copy the selected link."}},"flicktownChip flicktownMain"));
  if(navigator.share)row.append(sullyAction("Share…",()=>{navigator.share({title:"Pass the Remote on Flicktown",url:link}).catch(()=>{})},"flicktownChip"));side.append(row,status);panel.append(side);
  try{const q=FlicktownQR.svg(link,"QR code for "+label.toLowerCase());q.classList.add("flicktownQR");panel.append(q)}catch(e){}
  area.append(panel);
 }
 const address=query=>location.origin+location.pathname+"#/together?"+query;
 function share(focus){
  heading("Send it to the other person",focus);area.append(el("p","muted","They scan the QR code, open the link, or type the code under Pass the Remote on their own device."));note();
  const code=encode(state.first);sharePanel(address("code="+code),code,"Link to your choices");
  area.append(el("p","flicktownPlanNote","The code holds only your moods, your one “not tonight”, your time and today's date. It hides them but does not encrypt them. It lasts "+DAYS+" days, and it does not update: if you change your mind, send a new one."));
  codeBox("When they finish, enter the code they send back","See our matches",(picks,given,error)=>{
   if(given===code&&!error.dataset.same){error.dataset.same="1";error.textContent="That is the same as your own code. If they really chose exactly the same, press the button again.";return}
   go("results",{second:picks})});
  const row=el("div","flicktownTogetherActions");row.append(sullyAction("Change my choices",()=>go("first",{draft:{...state.first}}),"flicktownChip"),sullyAction("Start over",restart,"flicktownChip"));area.append(row);
 }
 function results(focus){
  const a=state.first,b=state.second;heading("What suits you both",focus);note();
  const who=el("ul","flicktownWho");[a,b].forEach((p,i)=>who.append(el("li","",(i?"Second":"First")+" person: "+names(p.moods)+(p.avoid!==null?" · not "+MOODS[p.avoid][2].toLowerCase():"")+(p.limit?" · up to "+minutes(p.limit):""))));
  const status=el("p","flicktownPlanStatus","Loading titles…");status.setAttribute("role","status");
  const label=el("label","flicktownTogetherLang","Language"),language=el("select");for(const [v,t] of [["all","Any language"],["en","English"],["es","Español"],["silent","No dialogue"]])language.add(new Option(t,v));language.dataset.arrows="move";label.append(language);
  const grid=el("div"),fix=el("div","flicktownTogetherActions"),more=sullyAction("Show more",()=>{limit+=24;paint(true)},"sullyCleanButton"),rest=el("p","flicktownPlanNote");more.hidden=true;area.append(who,label,status,fix,grid,more,rest);
  let pool=null,limit=12,signature="";language.onchange=()=>{limit=12;paint()};
  const entries=()=>flicktownFreeEntries(...pool).filter(i=>language.value==="all"||sullyTitleLanguageMatches(i,language.value));
  function paint(force){
   if(!pool||!grid.isConnected)return;const all=entries(),r=rank(all,a,b),compromise=!r.both.length,list=compromise?r.one:r.both,next=JSON.stringify([limit,language.value,compromise,r.unknown,list.map(x=>x.item.id)]);if(!force&&next===signature)return;signature=next;
   grid.replaceChildren();fix.replaceChildren();grid.className=list.length?"sullyCleanProgramGrid":"";
   if(!compromise)status.textContent=list.length+" title"+(list.length===1?" suits":"s suit")+" you both, best shared match first.";
   else{
    status.textContent="Nothing free right now suits you both."+(list.length?" These are compromises: each suits one of you, taking turns.":"");
    // Say which single change would open up real matches, with the number each one gives.
    const tries=[];if(limitOf(a,b)!==Infinity)tries.push(["Ignore the time limit",{...a,limit:0},{...b,limit:0}]);
    if(a.avoid!==null)tries.push(["Allow "+MOODS[a.avoid][2].toLowerCase()+" (first person)",{...a,avoid:null},b]);if(b.avoid!==null)tries.push(["Allow "+MOODS[b.avoid][2].toLowerCase()+" (second person)",a,{...b,avoid:null}]);
    for(const [text,x,y] of tries){const n=rank(all,x,y).both.length;if(n)fix.append(sullyAction(text+" · "+n+" match"+(n===1?"":"es"),()=>go("results",{first:x,second:y}),"flicktownChip"))}
    if(language.value!=="all")fix.append(sullyAction("Any language",()=>{language.value="all";paint()},"flicktownChip"));
   }
   for(const x of list.slice(0,limit)){
    const card=sullyProgramCard(x.item,!x.item._direct),why=el("ul","flicktownWhy");x.hits.forEach((h,i)=>why.append(el("li","",(i?"Second":"First")+": "+(h.length?names(h):"not their pick"))));if(length(x.item)===null)why.append(el("li","","Length not confirmed"));card.append(why);grid.append(card);
   }
   more.hidden=list.length<=limit;rest.textContent=r.unknown?r.unknown+" more could suit you, but "+(r.unknown===1?"its length is":"their lengths are")+" not confirmed, so "+(r.unknown===1?"it is":"they are")+" left out while a time limit is set.":"";
  }
  const send=el("details","flicktownSend"),summary=el("summary","",state.received?"Send your answer back to the first person":"Send these matches to the other person");send.open=state.received;send.append(summary);area.append(send);
  const code=encode(b),before=area.children.length;area.append(el("p","flicktownPlanNote","The link opens this same pair of choices on another device for "+DAYS+" days. Each device ranks its own copy of the list, and nothing updates live."));sharePanel(address("code="+code+"&with="+encode(a)),code,"Link to your shared matches");send.append(...[...area.children].slice(before));
  const row=el("div","flicktownTogetherActions");row.append(sullyAction("Start over",restart,"flicktownChip"));area.append(row);
  refresh=()=>paint();
  Promise.all([sullyGetPlayable().catch(()=>[]),sullyGetProviderTitles(),flicktownGetPopularity()]).then(d=>{if(!grid.isConnected)return;if(!d[0].length&&!d[1].length){status.textContent="The title list is unavailable right now. Please try again.";return}pool=d;paint();timer=setInterval(()=>{if(!document.hidden)paint()},60000)});
 }
 draw();
}
flicktownRegisterFeature(ROOM,show);
})();
