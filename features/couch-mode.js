"use strict";
/* Couch Mode: the same directory in very large, high-contrast rows for a TV across the room.
   Titles open their details, then the provider's own site. Nothing plays here and no phone or server is paired. */
(function(){
const ROOM="🛋️ Couch Mode",KEY="flicktownCouch",PER_ROW=20;
const ROWS=[["comedy","Comedies",["comedy"]],["western","Westerns",["western"]],["scary","Scary and thrilling",["horror","thriller"]],["mystery","Mystery and crime",["mystery","crime"]],["romance","Romance and drama",["romance","drama"]],["documentary","Documentaries",["documentary"]],["space","Space, science and nature",["space","science","nature"]],["family","Family and animation",["family","children","animation"]]];
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
const visible=e=>e.getClientRects().length>0;
const minutes=i=>typeof i.durationSeconds==="number"&&i.durationSeconds>0?i.durationSeconds/60:null;
const length=i=>{const m=minutes(i);if(m===null)return "";const n=Math.max(1,Math.round(m));return n<60?n+" min":Math.floor(n/60)+" hr"+(n%60?" "+n%60+" min":"")};
// Remembers the last tile in each row, so Up and Down return to where you were.
let place={row:"",at:{}};try{const p=JSON.parse(sessionStorage.getItem(KEY)||"null");if(p&&typeof p.row==="string"&&p.at&&typeof p.at==="object")place={row:p.row,at:p.at}}catch(e){}
const remember=e=>{const row=e.closest("[data-couch-row]");if(!row||!row.dataset.couchRow.startsWith("t:"))return;place.row=row.dataset.couchRow;place.at[place.row]=e.dataset.key||"";try{sessionStorage.setItem(KEY,JSON.stringify(place))}catch(x){}};
let view=null,timer=null;
const active=()=>view?.isConnected&&document.body.classList.contains("flicktownCouch");
const dialog=()=>document.querySelector(".sullyInfoOverlay")||!$("viewer").hidden;
document.addEventListener("flicktownchannels",()=>{if(active())view.repaint()});
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&active())view.repaint()});
const exit=()=>sullyCategory("🏠 Home");
function step(e){e.focus({preventScroll:true});e.scrollIntoView({block:"center",inline:"center",behavior:"instant"})}

// Arrows move by row and column here, ahead of the general handler. Dialogs keep the general rules.
window.addEventListener("keydown",event=>{
 if(!active()||dialog()||event.altKey||event.ctrlKey||event.metaKey)return;
 const stop=()=>{event.preventDefault();event.stopImmediatePropagation()};
 if(event.key==="Escape"){stop();if(view.searching)view.leaveSearch();else exit();return}
 const way=/^Arrow(Up|Down|Left|Right)$/.exec(event.key)?.[1];if(!way)return;
 const rows=[...view.querySelectorAll("[data-couch-row]")].map(r=>({r,items:[...r.querySelectorAll("button,a,input")].filter(visible)})).filter(x=>x.items.length);if(!rows.length)return;
 const now=document.activeElement,at=rows.findIndex(x=>x.items.includes(now));if(at<0){stop();step(rows[Math.min(1,rows.length-1)].items[0]);return}
 const {items}=rows[at],col=items.indexOf(now),sign=way==="Left"||way==="Up"?-1:1;
 if(way==="Left"||way==="Right"){
  if(now.tagName==="INPUT"&&!(now.selectionStart===now.selectionEnd&&now.selectionEnd===(sign<0?0:now.value.length)))return;
  stop();if(items[col+sign])step(items[col+sign]);return;
 }
 stop();const next=rows[at+sign];if(!next)return;
 const key=next.r.dataset.couchRow,saved=key.startsWith("t:")&&next.items.find(i=>i.dataset.key===place.at[key]);
 const box=now.getBoundingClientRect(),x=box.left+box.width/2,near=i=>{const b=i.getBoundingClientRect();return Math.max(0,b.left-x,x-b.right)};
 step(saved||((key.startsWith("t:")||key==="tip"||rows[at].r.dataset.couchRow==="tip"&&key==="bar")?next.items[0]:next.items.reduce((a,b)=>near(b)<near(a)?b:a)));
},true);

function openTitle(item){
 sullyOpenProgramDetails(item,!item._direct);
 // Land on the main choice rather than Close, so one more press opens the provider.
 document.querySelector(".sullyInfoOverlay .sullyServiceActions :is(a,button)")?.focus({preventScroll:true});
}
function show(root,params){
 clearInterval(timer);const body=document.body;
 // The chosen appearance theme rests while Couch Mode is on, and comes back on the way out.
 if(!body.classList.contains("flicktownCouch")){body.dataset.themeBeforeCouch=body.dataset.sullyTheme||"classic";body.dataset.sullyTheme="classic";body.classList.add("flicktownCouch");sullyRefreshScene()}
 const searching=params.has("find"),box=el("div","couch");view=box;box.searching=searching;root.append(box);
 let query=(params.get("find")||"").slice(0,60),data=null,failed=false,signature="",settled=false;
 const bar=el("div","couchBar");bar.dataset.couchRow="bar";
 const button=(text,run,key)=>{const b=el("button","couchButton",text);b.type="button";b.onclick=run;if(key)b.dataset.key=key;return b};
 bar.append(searching?button("← Back to rows",()=>box.leaveSearch()):button("🔎 Search",()=>{flicktownSetFeatureQuery(new URLSearchParams({find:""}),true);render()}),button("✕ Exit Couch Mode",exit),button("? Help",()=>window.SofaHeadHelp?.open()));
 const help=el("p","couchHelp","Arrows move · Enter opens · Back or Esc "+(searching?"returns to the rows":"exits")),status=el("p","couchStatus","Loading titles…"),area=el("div","couchRows");status.setAttribute("role","status");
 const playHere=button(sofaheadPlayHereOnly?"✓ Play here":"Play here",()=>sofaheadSetPlayHere(!sofaheadPlayHereOnly));playHere.id="sofaheadCouchPlayHere";playHere.setAttribute("aria-label","Play here");playHere.setAttribute("aria-pressed",String(sofaheadPlayHereOnly));bar.append(playHere);
 box.append(bar,help);
 box.leaveSearch=()=>{if(window.history.state?.couchStep&&flicktownRouteIndex>0)window.history.back();else{flicktownSetFeatureQuery(new URLSearchParams());render()}};
 box.addEventListener("focusin",e=>remember(e.target));
 let input=null;
 if(searching){
  window.history.replaceState({...window.history.state,couchStep:window.history.state?.couchStep??cameFromRows},"");
  const form=el("form","couchSearch"),label=el("label","",sofaheadPlayHereOnly?"Search titles that play here":"Search free titles and news channels");form.dataset.couchRow="input";form.onsubmit=e=>{e.preventDefault();area.querySelector(".couchTile")?.focus()};
  input=el("input");input.type="search";input.enterKeyHint="search";input.autocomplete="off";input.spellcheck=false;input.maxLength=60;input.value=query;label.append(input);form.append(label);
  const pad=el("div","couchPad"),change=v=>{query=v.slice(0,60);input.value=query;typed()},typed=()=>{flicktownSetFeatureQuery(new URLSearchParams({find:query}));box.repaint()};
  input.oninput=()=>{query=input.value;typed()};pad.setAttribute("role","group");pad.setAttribute("aria-label","On-screen keyboard");
  const wide=innerWidth>=1000;for(const line of wide?["ABCDEFGHIJKLM","NOPQRSTUVWXYZ"]:["ABCDEFGHI","JKLMNOPQR","STUVWXYZ0","123456789"]){const r=el("div","couchKeys");r.dataset.couchRow="keys";for(const c of line)r.append(button(c,()=>change(query+c.toLowerCase())));pad.append(r)}
  const last=el("div","couchKeys couchWide");if(wide)for(const c of "1234567890")last.append(button(c,()=>change(query+c)));last.dataset.couchRow="keys";const space=button("Space",()=>change(query&&!query.endsWith(" ")?query+" ":query)),del=button("Delete",()=>change(query.slice(0,-1))),clear=button("Clear",()=>change(""));last.append(space,del,clear);pad.append(last);
  const toggle=button("",()=>{pad.hidden=!pad.hidden;name()}),name=()=>{toggle.textContent=pad.hidden?"Show on-screen keyboard":"Hide on-screen keyboard";toggle.setAttribute("aria-expanded",String(!pad.hidden))};
  // Phones already have a good keyboard; a TV remote usually does not.
  pad.hidden=innerWidth<700||matchMedia("(pointer: coarse) and (max-width: 1100px)").matches;name();bar.append(toggle);box.append(form,pad);
 }
 box.append(status,area);
 function tile(item){
  const state=item._direct?{watchable:true,label:""}:flicktownAvailability(item),b=button("",()=>openTitle(item),"i:"+item.id);b.className="couchTile";
  const language=sullyTitleLanguageLabel(item),facts=[item.year,length(item),language==="English"?"":language].filter(Boolean).join(" · ");b.append(el("strong","",item.title),el("span","",facts),el("span","couchWhere",state.watchable?(item._direct||/^Free\b/i.test(item.access||"")?"Free on "+(item.provider||"SofaHead"):(item.access||"Check provider")+" · "+(item.provider||"Provider")):state.label));return b;
 }
 function channel(c){
  const a=el("a","couchTile");a.href=c.watchUrl;a.target="_blank";a.rel="noopener noreferrer";a.dataset.key="c:"+c.id;a.append(el("strong","",c.name),el("span","","Live news"),el("span","couchWhere","Opens its official site"));return a;
 }
 const news=()=>sullyRightsData.externalChannels.map(g=>sullyExternalChannel(g.id)).filter(Boolean).map(g=>({id:g.id,watchUrl:g.watchUrl,name:channels.find(c=>c.id===g.id)?.name||""})).filter(c=>c.name);
 function row(key,title,items,make){
  if(!items.length)return;const s=el("section"),r=el("div","couchRow");r.dataset.couchRow="t:"+key;s.append(el("h2","",title),r);s.setAttribute("aria-label",title);items.forEach(i=>r.append(make(i)));area.append(s);
 }
 box.repaint=()=>{
  if(!data||!box.isConnected)return;
  const free=flicktownFreeEntries(data[0].filter(sullyDirectTitleAllowed),sofaheadPlayHereOnly?[]:data[1],data[2]),has=(i,list)=>(i.genres||[]).some(g=>list.includes(String(g).toLowerCase())),live=sofaheadPlayHereOnly?[]:news(),rows=[];
  if(searching){
   const q=query.trim(),score=t=>sullySearchScore(t,q);
   if(q){
    const found=free.map(i=>[i,Math.max(...[i.title,...(i.aliases||[])].map(score))]).filter(x=>x[1]>=55).sort((a,b)=>b[1]-a[1]).slice(0,30).map(x=>x[0]),shows=live.filter(c=>score(c.name)>=55);
    rows.push(["found","Titles",found,tile],["foundnews","Live news",shows,channel]);const n=found.length+shows.length;status.textContent=n?n+" result"+(n===1?"":"s")+" for “"+q+"”":sofaheadPlayHereOnly&&!free.length?"No approved in-site titles are available yet.":"Nothing free matches “"+q+"”. Try fewer letters.";
   }else status.textContent="Type a title or a channel name.";
  }else{
   const saved=data[0].map(i=>({...i,_direct:true})).concat(sofaheadPlayHereOnly?[]:data[1].filter(i=>i.kind!=="archive")).filter(i=>sullySavedPrograms.has(sullyProgramId(i)));
   rows.push(["saved","My List",saved,tile],["popular","Popular and free",free.slice(0,PER_ROW),tile],["hour","Done within an hour",free.filter(i=>minutes(i)!==null&&minutes(i)>=15&&minutes(i)<=60).slice(0,PER_ROW),tile],["news","Live news",live,channel]);
   for(const [key,title,list] of ROWS)rows.push([key,title,free.filter(i=>has(i,list)).slice(0,PER_ROW),tile]);
   status.textContent=sofaheadPlayHereOnly&&!free.length?"No approved in-site titles are available yet. Turn off Play here to restore official provider links.":failed||!free.length?"The title list is unavailable right now. Please try again.":"";
  }
  const next=JSON.stringify(rows.map(r=>[r[0],r[2].map(i=>i.id)]));if(next!==signature){
   signature=next;const now=document.activeElement,held=area.contains(now)?[now.closest("[data-couch-row]")?.dataset.couchRow,now.dataset.key]:null,scroll=new Map([...area.querySelectorAll("[data-couch-row]")].map(r=>[r.dataset.couchRow,r.scrollLeft]));
   area.replaceChildren();for(const r of rows)row(...r);for(const r of area.querySelectorAll("[data-couch-row]"))r.scrollLeft=scroll.get(r.dataset.couchRow)||0;
   if(held){const r=[...area.querySelectorAll("[data-couch-row]")].find(x=>x.dataset.couchRow===held[0]);([...r?.children||[]].find(x=>x.dataset.key===held[1])||r?.firstElementChild||bar.firstElementChild).focus({preventScroll:true})}
  }
  if(!settled&&!searching&&area.firstElementChild&&(document.activeElement===document.body||bar.contains(document.activeElement))&&!dialog()){
   settled=true;const r=[...area.querySelectorAll("[data-couch-row]")].find(x=>x.dataset.couchRow===place.row),t=r&&[...r.children].find(x=>x.dataset.key===place.at[place.row]);
   if(t){t.focus({preventScroll:true});t.scrollIntoView({block:"center",inline:"center",behavior:"instant"})}else area.querySelector(".couchTile").focus({preventScroll:true});
  }
 };
 if(searching){const pad=box.querySelector(".couchPad");if(pad.hidden)input.focus({preventScroll:true});else pad.querySelector("button").focus({preventScroll:true});box.scrollIntoView({block:"start",behavior:"instant"})}else bar.firstElementChild.focus({preventScroll:true});
 cameFromRows=!searching;
 Promise.all([sullyGetPlayable().catch(()=>[]),sullyGetProviderTitles(),flicktownGetPopularity()]).then(d=>{if(!box.isConnected)return;failed=!d[0].length&&!d[1].length;data=d;box.repaint();timer=setInterval(()=>{if(!document.hidden&&active())box.repaint()},60000)});
}
let cameFromRows=false;
flicktownRegisterFeature(ROOM,show);
})();
