"use strict";
/* How It Works: one page of help that is always a button away, and a short tip the first time each tool is opened.
   No tour and nothing blocks the page. Only "this tip was seen" is stored, on this device, one flag per tool. */
(function(){
const PREFIX="sofaheadTip.";
const TOOLS=[
 {key:"time",room:"⏱️ I Have Time",name:"I have 47 minutes",tip:["Set the time you have. You see only titles that finish before it runs out.","End times are estimates. Provider ads and pauses add to them."],
  help:["Pick the minutes you have, and SofaHead lists free titles that fit, with the time each one should end.","Only titles with a known length appear. You are told how many were left out.","Choose a double feature to pair two different films, with a break between them.","End times are estimates: ads, pauses and slow starts on the provider's site add to them."]},
 {key:"together",room:"🤝 Pass the Remote",name:"Pass the Remote",tip:["Each person picks moods in private: pass this device, or send a code.","Nothing updates live. If someone changes their mind, make a new code."],
  help:["Two people each choose what they feel like, one thing to avoid and a time limit. The first person's picks stay hidden until the second person finishes.","Use one device and pass it over, or share a code, link or QR code to use two.","The code itself carries the picks. There is no account, nothing is sent to SofaHead, and the two devices are not connected, so nothing updates live. Codes hide picks but do not encrypt them, and last 7 days.","Every match says why it suits you both."]},
 {key:"couch",room:"🛋️ Couch Mode",name:"Couch Mode",tip:["Move with the arrows or D-pad. Enter or OK opens. Back or Esc goes back.","Search has an on-screen keyboard. Exit Couch Mode is always at the top."],
  help:["Very large, high-contrast rows for a TV across the room.","The remote's D-pad or the arrow keys move. Enter or OK opens. Back or Esc closes what is open, then leaves Couch Mode.","Search shows an on-screen keyboard for remotes. On a phone it uses the phone's own keyboard.","Exit Couch Mode is always at the top of the screen."]}
];
const memory=new Set();
const seen=key=>{if(memory.has(key))return true;try{return localStorage.getItem(PREFIX+key)==="1"}catch(e){return false}};
const mark=key=>{memory.add(key);try{localStorage.setItem(PREFIX+key,"1")}catch(e){}};
const forget=()=>{memory.clear();for(const t of TOOLS)try{localStorage.removeItem(PREFIX+t.key)}catch(e){}};
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;return e};
const button=(text,run,cls)=>{const b=el("button",cls,text);b.type="button";b.onclick=run;return b};
let showing=null;

function tip(room,root){
 const tool=TOOLS.find(t=>t.room===room);if(!tool)return;
 const couch=root.querySelector(".couch");if(couch?.searching)return;
 const box=el("aside","sofaheadTip");box.setAttribute("aria-label","Tip: "+tool.name);if(couch)box.dataset.couchRow="tip";
 const cls=couch?"couchButton":"flicktownChip";
 function draw(open,focus){
  box.replaceChildren();box.classList.toggle("sofaheadTipOpen",open);
  if(open){
   showing=tool.key;const list=el("ul");for(const t of tool.tip)list.append(el("li","",t));
   const row=el("div","sofaheadTipActions"),ok=button("Got it",()=>{mark(tool.key);showing=null;draw(false,true)},cls);row.append(ok,button("More help",()=>openHelp(tool.key),cls));box.append(list,row);if(focus)ok.focus({preventScroll:true});
  }else{const again=button("ⓘ Show tip",()=>draw(true,true),cls);box.append(again);if(focus)again.focus({preventScroll:true})}
 }
 draw(!seen(tool.key),false);
 if(couch)couch.querySelector(".couchBar").after(box);else (root.querySelector(".sullyRoomHeading")||root.firstElementChild)?.after(box);
}
// Leaving a tool counts as having seen its tip, so it never nags on the next visit.
function leave(room){if(showing&&TOOLS.find(t=>t.key===showing).room!==room){mark(showing);showing=null}}

const extras=[];
function openHelp(key){
 if(document.querySelector(".sofaheadHelpPanel"))return;
 const overlay=el("div","sullyInfoOverlay"),panel=el("div","sullyInfoPanel sofaheadHelpPanel"),title=el("h2","","How It Works");title.id="sofaheadHelpTitle";overlay.setAttribute("role","dialog");overlay.setAttribute("aria-modal","true");overlay.setAttribute("aria-labelledby",title.id);
 const shut=()=>overlay.remove(),close=button("✕ Close",shut,"sullyInfoClose");close.setAttribute("aria-label","Close How It Works");overlay.onclick=e=>{if(e.target===overlay)shut()};
 const section=(name,lines,id)=>{const s=el("section"),list=el("ul");s.append(el("h3","",name));if(id)s.dataset.tool=id;for(const t of lines)list.append(el("li","",t));s.append(list);panel.append(s);return s};
 panel.append(close,title);
 section("What SofaHead is",["A free guide to legal movies, TV shows and live TV. Search or browse, then open the title.","Programs open on the provider's own site, apart from a few official stand-up specials in YouTube's player. SofaHead does not host them, and what is available can change by day and place."]);
 for(const t of TOOLS){const s=section(t.name,t.help,t.key),go=el("div","sofaheadTipActions");go.append(button("Open "+t.name,()=>{shut();flicktownOpenFeature(t.room)},"flicktownChip"));s.append(go)}
 section("Links and safety",["Links go only to a reviewed list of official and trusted sites, and adult titles are blocked.","Visitors cannot upload or post anything here.","SofaHead is not a parental control. Provider sites set their own ratings and rules."]);
 for(const add of extras)add(section,panel,shut);
 const status=el("p","sofaheadTipStatus");status.setAttribute("role","status");const last=el("div","sofaheadTipActions");
 last.append(button("Show the tips again",()=>{forget();status.textContent="Done. Each tip shows the next time you open its tool."},"flicktownChip"),button("Done",shut,"flicktownChip"));panel.append(status,last);
 overlay.append(panel);document.body.append(overlay);
 const target=key&&panel.querySelector('[data-tool="'+key+'"]');if(target){target.querySelector("button").focus({preventScroll:true});target.scrollIntoView({block:"start",behavior:"instant"})}else close.focus();
}
globalThis.SofaHeadHelp={open:openHelp,tip,leave,add:fn=>extras.push(fn)};
for(const id of ["sofaheadHelp","sofaheadHelpFooter"])document.getElementById(id).onclick=()=>openHelp();
})();
