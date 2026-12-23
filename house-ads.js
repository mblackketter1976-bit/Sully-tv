(() => {
 "use strict";
 const spots=[
  {id:"luna",brand:"Luna on the Streets",mark:"🐾",theme:"luna",href:"https://www.youtube.com/@mblackketter",cta:"Meet Luna on YouTube ↗",secondary:{href:"https://www.cbsnews.com/gooddaysacramento/video/we-meet-luna-the-frenchie-the-inspiration-behind-the-book-luna-on-the-streets/",label:"Watch Good Day Sacramento · 4:49 ↗"},frames:[
   ["One little dog.","A whole world of adventure."],
   ["Discover Old Sacramento","through the eyes of a very curious French bulldog."],
   ["Luna on the Streets","Children’s books and adventures. As seen on Good Day Sacramento."]]},
  {id:"old-sac",brand:"Old Sac Shirts & Gifts",mark:"✦",theme:"shop",href:"https://linktr.ee/oldsacshirtsandgifts",cta:"Discover the shop ↗",frames:[
   ["Take a little Old Sac home.","Discover something memorable on the historic waterfront."],
   ["Made to remember.","Custom shirts, hats and unique souvenirs."],
   ["Old Sac Shirts & Gifts","1104 2nd Street · Old Sacramento"]]},
  {id:"flicktown",brand:"Flicktown",mark:"▶",theme:"flicktown",href:"./",cta:"Explore Flicktown",frames:[
   ["What are we watching?","A mystery? A comedy? Something completely unexpected?"],
   ["Find your next favorite.","Explore live channels, free movies and more."],
   ["Good stories. Good company.","Flicktown · Settle in and enjoy the show."]]}
 ];
 const durationMs=30000;
 function nextSpot(index){return spots[((index%spots.length)+spots.length)%spots.length]}
 function eligible(permissions,channelId,sourceUrl){return Array.isArray(permissions)&&permissions.some(p=>p&&p.channelId===channelId&&p.sourceUrl===sourceUrl&&p.midroll===true&&typeof p.evidence==="string"&&/^https:\/\//.test(p.evidence)&&typeof p.verifiedDate==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(p.verifiedDate))}
 function clock({intervalMs=20*60*1000}={}){
  let elapsed=0,index=0,active=false;
  return {tick(delta,canCount){if(active||!canCount)return null;elapsed+=Math.max(0,Math.min(delta,2000));if(elapsed<intervalMs)return null;active=true;elapsed=0;return nextSpot(index++)},done(){active=false},snapshot(){return {elapsed,index,active}}};
 }
 function show(spot,{preview=false,onFinish=()=>{},host=document.body}={}){
  const overlay=document.createElement("section");overlay.className="ftHouseAd ftAd-"+spot.theme;overlay.setAttribute("role","dialog");overlay.setAttribute("aria-label",spot.brand+" commercial");overlay.setAttribute("aria-modal","true");
  let lastFocus=document.activeElement,done=false,timer;
  const top=document.createElement("div");top.className="ftAdTop";
  const label=document.createElement("span");label.textContent=preview?"COMMERCIAL PREVIEW":"FLICKTOWN · HOUSE AD";
  const count=document.createElement("span");count.className="ftAdCount";count.textContent="0:30";top.append(label,count);
  const art=document.createElement("div");art.className="ftAdArt";
  const mark=document.createElement("div");mark.className="ftAdMark";mark.setAttribute("aria-hidden","true");mark.textContent=spot.mark;
  const message=document.createElement("div");message.className="ftAdMessage";
  const tag=document.createElement("div");tag.className="ftAdBrand";tag.textContent=spot.brand;
  const head=document.createElement("h2"),sub=document.createElement("p");message.append(tag,head,sub);art.append(mark,message);
  const bottom=document.createElement("div");bottom.className="ftAdBottom";
  const call=document.createElement("a");call.className="ftAdCta";call.textContent=spot.cta;call.setAttribute("href",spot.href);call.target="_blank";call.rel="noopener noreferrer";
  const close=document.createElement("button");close.className="ftAdClose";close.type="button";close.textContent=preview?"End preview":"Exit player";close.addEventListener("click",()=>finish("closed"));
  const progress=document.createElement("div");progress.className="ftAdProgress";const fill=document.createElement("span");progress.append(fill);
  const links=document.createElement("div");links.className="ftAdLinks";links.append(call);if(spot.secondary){const second=document.createElement("a");second.className="ftAdCta ftAdSecondary";second.href=spot.secondary.href;second.textContent=spot.secondary.label;second.target="_blank";second.rel="noopener noreferrer";links.append(second)}bottom.append(links,close);overlay.append(top,art,bottom,progress);host.append(overlay);
  const started=performance.now();let frame=-1;
  function draw(){let elapsed=performance.now()-started;let v=Math.min(2,Math.floor(elapsed/10000));if(v!==frame){frame=v;head.textContent=spot.frames[v][0];sub.textContent=spot.frames[v][1];message.classList.remove("ftAdEnter");void message.offsetWidth;message.classList.add("ftAdEnter")}count.textContent="0:"+String(Math.max(0,Math.ceil((durationMs-elapsed)/1000))).padStart(2,"0");fill.style.width=Math.min(100,100*elapsed/durationMs)+"%";if(elapsed>=durationMs)finish("completed")}
  function key(e){if(e.key==="Escape"){e.preventDefault();e.stopImmediatePropagation();finish("closed")}}
  function finish(reason="cancelled"){if(done)return;done=true;clearInterval(timer);document.removeEventListener("keydown",key,true);overlay.remove();if(lastFocus?.isConnected)lastFocus.focus();onFinish(reason)}
  document.addEventListener("keydown",key,true);draw();timer=setInterval(draw,100);close.focus();return {finish,element:overlay};
 }
 window.FlicktownHouseAds=Object.freeze({spots,durationMs,nextSpot,eligible,clock,show});
})();