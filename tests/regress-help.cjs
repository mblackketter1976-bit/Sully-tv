const assert=require('assert/strict'),{run,api,titles,widths,fits}=require('./regress-lib.cjs');
const now=new Date('2026-12-29T20:00:20Z');
const start=async(open,hash='#/home',o={})=>{const page=await open({now,api:api(),json:titles(),...o});await page.goto(page.origin+'/'+hash);await page.ready();return page};
const press=(page,name)=>page.getByRole('button',{name,exact:true}).click();
const flags=page=>page.evaluate(()=>Object.fromEntries(Object.entries(localStorage).filter(([k])=>k.startsWith('sofaheadTip'))));
const focus=page=>page.evaluate(()=>document.activeElement.id||document.activeElement.textContent.trim());
const tools=[['time','⏱️ I Have Time',/finish before it runs out/],['together','🤝 Pass the Remote',/in private/],['couch','🛋️ Couch Mode',/D-pad/]];
const back=(page,code)=>page.evaluate(code=>{const e=Object.defineProperty(new KeyboardEvent('keydown',{key:'Unidentified',bubbles:true,cancelable:true}),'keyCode',{value:code});document.activeElement.dispatchEvent(e)},code);
run('help',[
 ['the button is in every room and opens one named dialog that keeps and returns focus',async open=>{
  const page=await start(open);const button=page.getByRole('banner').getByRole('button',{name:'How It Works',exact:true});
  for(const room of ['#/home','#/live','#/top100','#/on-demand','#/guide','#/time','#/together']){await page.evaluate(h=>{location.hash=h},room);await page.waitForTimeout(80);assert(await button.isVisible(),room)}
  await button.focus();await page.keyboard.press('Enter');const dialog=page.getByRole('dialog',{name:'How It Works'});await dialog.waitFor();assert.equal(await dialog.getAttribute('aria-modal'),'true');
  const text=await dialog.innerText();for(const t of [/known length/,/End times are estimates/,/not connected, so nothing updates live/,/do not encrypt/,/on-screen keyboard/,/Exit Couch Mode/,/cannot upload/,/not a parental control/,/provider's own site/])assert.match(text,t);
  for(let i=0;i<12;i++){await page.keyboard.press('Tab');assert(await page.evaluate(()=>!!document.activeElement.closest('.sofaheadHelpPanel')),'Tab stays inside')}
  await page.keyboard.press('Escape');assert.equal(await dialog.count(),0);assert.equal(await focus(page),'sofaheadHelp');assert.deepEqual(await flags(page),{'sofaheadTip.time':'1'},'only the tool that was visited and left');
  for(const code of [461,10009]){await button.click();await dialog.waitFor();const at=await page.evaluate(()=>location.hash);await back(page,code);assert.equal(await dialog.count(),0);assert.equal(await page.evaluate(()=>location.hash),at)}
  await button.click();await page.goBack();await dialog.waitFor({state:'detached'});assert.deepEqual(page.problems,[]);
 }],
 ['also in the menu and footer, and each tool opens from it',async open=>{
  const page=await start(open);await page.locator('#sullyCategories').click();await page.locator('#sullyMenu').getByRole('button',{name:'How It Works'}).click();await page.locator('.sofaheadHelpPanel').waitFor();await press(page,'Open Pass the Remote');await page.waitForFunction(()=>location.hash==='#/together');assert.equal(await page.locator('.sullyInfoOverlay').count(),0);
  await page.locator('#sofaheadHelpFooter').click();await page.locator('.sofaheadHelpPanel').waitFor();await press(page,'Done');assert.equal(await page.locator('.sullyInfoOverlay').count(),0);
 }],
 ...tools.map(([key,room,text])=>['first use of '+key+': tip, dismiss, reopen, and only its own flag is stored',async open=>{
  const page=await start(open,'#/'+key),tip=page.locator('.sofaheadTip');await tip.waitFor();assert.match(await tip.innerText(),text);assert.deepEqual(await flags(page),{});
  assert.equal(await page.evaluate(()=>!!document.activeElement.closest('.sofaheadTip')),false,'does not take focus');assert.equal(await page.locator('[aria-modal]').filter({visible:true}).count(),0,'does not block');
  await press(page,'Got it');assert.deepEqual(await flags(page),{['sofaheadTip.'+key]:'1'});assert.equal(await focus(page),'ⓘ Show tip');assert.doesNotMatch(await tip.innerText(),text);
  await page.reload();await tip.waitFor();assert.equal(await tip.innerText(),'ⓘ Show tip');await page.locator('.sofaheadTip button').press('Enter');assert.match(await tip.innerText(),text);assert.equal(await focus(page),'Got it');
  await press(page,'More help');await page.locator('.sofaheadHelpPanel').waitFor();assert.match(await focus(page),/^Open /);await page.keyboard.press('Escape');assert.equal(await page.locator('.sullyInfoOverlay').count(),0);
  const other=await page.evaluate(()=>Object.keys(localStorage).concat(Object.keys(sessionStorage)).filter(k=>/sofahead/i.test(k)&&k!=='sofaheadOpeningSeen'));assert.deepEqual(other,['sofaheadTip.'+key]);
 }]),
 ['leaving a tool counts as seen, and the tips can be shown again',async open=>{
  const page=await start(open,'#/time');await page.locator('.sofaheadTipOpen').waitFor();await page.locator('#sullyHome').click();assert.deepEqual(await flags(page),{'sofaheadTip.time':'1'});await page.goBack();await page.locator('.sofaheadTip').waitFor();assert.equal(await page.locator('.sofaheadTipOpen').count(),0);
  await page.locator('#sofaheadHelp').click();await press(page,'Show the tips again');assert.match(await page.locator('.sofaheadTipStatus').innerText(),/^Done/);assert.deepEqual(await flags(page),{});await press(page,'Open Couch Mode');await page.locator('.couch .sofaheadTipOpen').waitFor();
 }],
 ['nothing chosen in Pass the Remote appears in help, and nothing is sent',async open=>{
  const page=await start(open,'#/together'),before=page.requests.length;await page.locator('.flicktownMoods button').filter({hasText:'A mystery'}).click();await press(page,'Pass this device');assert.doesNotMatch(await page.locator('#content').innerText(),/mystery/i);
  await press(page,'Got it');await page.locator('#sofaheadHelp').click();assert.doesNotMatch(await page.locator('.sofaheadHelpPanel').innerText(),/A mystery/);await page.keyboard.press('Escape');assert.deepEqual(page.requests.slice(before).filter(u=>!u.startsWith(page.origin)&&!/image|wikimedia|tvmaze/.test(u)),[]);
 }],
 ['works when the browser refuses storage',async open=>{
  const page=await open({now,api:api(),json:titles()});await page.addInitScript(()=>{const set=Storage.prototype.setItem,get=Storage.prototype.getItem;Storage.prototype.setItem=function(k,v){if(k.startsWith('sofaheadTip'))throw new Error('blocked');return set.call(this,k,v)};Storage.prototype.getItem=function(k){if(k.startsWith('sofaheadTip'))throw new Error('blocked');return get.call(this,k)}});
  await page.goto(page.origin+'/#/time');await page.locator('.sofaheadTipOpen').waitFor();await press(page,'Got it');await page.locator('#sullyHome').click();await page.goBack();await page.locator('.sofaheadTip').waitFor();assert.equal(await page.locator('.sofaheadTipOpen').count(),0);assert.deepEqual(page.problems,[]);
 }],
 ...widths.map(([width,height])=>['fits, reachable by remote and still at '+width+'px',async open=>{
  const page=await start(open,'#/home',{width,height});const clash=()=>page.evaluate(()=>{const v=[...document.querySelectorAll('header button,header a,header input,#sullyNavigationDock button')].filter(e=>e.getClientRects().length).map(e=>e.getBoundingClientRect()),h=document.querySelector('#sofaheadHelp').getBoundingClientRect();return [v.filter(r=>r.left!==h.left&&Math.min(r.right,h.right)-Math.max(r.left,h.left)>1&&Math.min(r.bottom,h.bottom)-Math.max(r.top,h.top)>1).length,h.width>=44&&h.height>=44,h.left>=0&&h.right<=innerWidth]});
  assert.deepEqual(await clash(),[0,true,true]);await page.locator('#sofaheadHelp').click();const panel=page.locator('.sofaheadHelpPanel');await panel.waitFor();const box=await panel.boundingBox();assert(box.x>=0&&box.x+box.width<=width&&box.y>=0&&box.y+box.height<=height);
  assert(await panel.evaluate(p=>[...p.querySelectorAll('button')].every(b=>b.getBoundingClientRect().height>=44)&&p.scrollWidth<=p.clientWidth+1));
  for(let i=0;i<8&&await focus(page)!=='Done';i++)await page.keyboard.press('ArrowDown');for(let i=0;i<3&&await focus(page)!=='Done';i++)await page.keyboard.press('ArrowRight');assert.equal(await focus(page),'Done');await page.keyboard.press('Enter');assert.equal(await panel.count(),0);
  for(const [key] of tools){await page.goto(page.origin+'/#/'+key);await page.locator('.sofaheadTipOpen').waitFor();const f=await page.evaluate(()=>{const t=document.querySelector('.sofaheadTip'),r=t.getBoundingClientRect();return [document.documentElement.scrollWidth-innerWidth<=0,r.left>=0&&r.right<=innerWidth,[...t.querySelectorAll('button')].every(b=>b.getBoundingClientRect().height>=44),getComputedStyle(t).animationName]});assert.deepEqual(f,[true,true,true,'none'],key)}
  await page.locator('.couchTile').first().waitFor();await page.waitForFunction(()=>document.activeElement.classList.contains('couchTile'));await page.keyboard.press('ArrowUp');assert.match(await focus(page),/Got it|More help/);assert(await page.evaluate(()=>parseFloat(getComputedStyle(document.activeElement).fontSize)>=20));
  await page.locator('.couchBar').getByRole('button',{name:'? Help'}).click();await panel.waitFor();const look=await panel.evaluate(p=>[getComputedStyle(p).backgroundColor,Math.min(...[...p.querySelectorAll('li,button,h3')].map(e=>parseFloat(getComputedStyle(e).fontSize)))]);assert.equal(look[0],'rgb(0, 0, 0)');assert(look[1]>=(width>=1920?28:20),String(look));await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>location.hash),'#/couch');assert.deepEqual(page.problems,[]);
 }])
]);
