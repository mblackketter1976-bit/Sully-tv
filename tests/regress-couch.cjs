const assert=require('assert/strict'),{run,api,titles,widths}=require('./regress-lib.cjs');
const now=new Date('2026-12-29T20:00:20Z');
const open1=async(open,hash='#/couch',o={})=>{const page=await open({now,api:api(),json:titles(),...o});await page.goto(page.origin+'/'+hash);return page};
const start=async(open,hash,o)=>{const page=await open1(open,hash,o);await page.locator('.couchTile').first().waitFor();return page};
const row=(page,name)=>page.locator('.couchRows section').filter({has:page.getByRole('heading',{name,exact:true})});
const names=(page,name)=>row(page,name).locator('strong').allTextContents();
const focus=page=>page.evaluate(()=>document.activeElement.querySelector('strong')?.textContent||document.activeElement.textContent||document.activeElement.type);
const keys=async(page,...list)=>{for(const k of list)await page.keyboard.press(k)};
const remote=(page,code)=>page.evaluate(code=>{const e=Object.defineProperty(new KeyboardEvent('keydown',{key:'Unidentified',bubbles:true,cancelable:true}),'keyCode',{value:code});document.activeElement.dispatchEvent(e)},code);
const chrome=page=>page.evaluate(()=>[...document.querySelectorAll('header,footer,#sullyNavigationDock')].filter(e=>e.getClientRects().length).length);
run('couch',[
 ['opens from Home, shows only current free titles and official news links, and exits cleanly',async open=>{
  const page=await open1(open,'#/home');await page.getByRole('button',{name:/Couch Mode/}).click();await page.locator('.couchTile').first().waitFor();assert.equal(await page.evaluate(()=>location.hash),'#/couch');assert.equal(await chrome(page),0);
  const all=await names(page,'Popular and free');assert(all.includes('Fresh Tubi Film')&&all.includes('Endless Series')&&!all.includes('Unconfirmed Tubi Film')&&!all.includes('Paid Film'));
  const hour=await names(page,'Done within an hour');assert(hour.includes('Night Sky')&&!hour.includes('Endless Series')&&!hour.includes('Dark House'));
  await row(page,'Live news').waitFor();const links=await row(page,'Live news').locator('a').evaluateAll(a=>a.map(x=>[x.href,x.target,x.rel])),allowed=new Set(require('./regress-lib.cjs').read('data/playback-permissions.json').externalChannels.map(c=>new URL(c.watchUrl).href));
  assert(links.length>5&&links.every(l=>allowed.has(l[0])&&l[1]==='_blank'&&l[2]==='noopener noreferrer'));assert.equal(await page.locator('#content video,#content iframe').count(),0);
  await page.getByRole('button',{name:'✕ Exit Couch Mode'}).click();await page.waitForFunction(()=>location.hash==='#/home');assert(await chrome(page)>=2);assert.equal(await page.evaluate(()=>document.body.classList.contains('flicktownCouch')),false);assert.deepEqual(page.problems,[]);
 }],
 ['arrows remember the place in each row, Enter opens large details on the provider link, Escape returns',async open=>{
  const page=await start(open);const first=await focus(page);await keys(page,'ArrowRight','ArrowRight');const third=await focus(page);assert.notEqual(third,first);
  await keys(page,'ArrowDown');const below=await focus(page);await keys(page,'ArrowUp');assert.equal(await focus(page),third);await keys(page,'ArrowDown');assert.equal(await focus(page),below);await keys(page,'ArrowUp','Enter');
  await page.locator('.sullyInfoPanel').waitFor();assert.equal(await page.evaluate(()=>document.activeElement.tagName+document.activeElement.target),'A_blank');assert.match(await focus(page),/Open /);
  await keys(page,'ArrowRight');assert(await page.evaluate(()=>!!document.activeElement.closest('.sullyInfoOverlay')));await keys(page,'Escape');assert.equal(await page.locator('.sullyInfoOverlay').count(),0);assert.equal(await focus(page),third);assert.equal(await page.evaluate(()=>location.hash),'#/couch');
  await keys(page,'ArrowLeft','ArrowLeft','ArrowLeft','ArrowLeft');assert.equal(await focus(page),first);await keys(page,'ArrowUp');assert.match(await focus(page),/Got it/);await keys(page,'ArrowUp');assert.match(await focus(page),/Search/);await keys(page,'Escape');await page.waitForFunction(()=>location.hash==='#/home');
 }],
 ['refresh keeps the mode and the place; TV Back closes details, then search, then the mode',async open=>{
  for(const code of [461,10009]){
   const page=await open1(open,'#/home');await page.getByRole('button',{name:/Couch Mode/}).click();await page.locator('.couchTile').first().waitFor();await keys(page,'ArrowDown','ArrowRight');const at=await focus(page);await page.reload();await page.locator('.couchTile').first().waitFor();await page.waitForFunction(()=>document.activeElement.classList.contains('couchTile'));assert.equal(await focus(page),at);
   await keys(page,'Enter');await page.locator('.sullyInfoPanel').waitFor();await remote(page,code);assert.equal(await page.locator('.sullyInfoOverlay').count(),0);assert.equal(await page.evaluate(()=>location.hash),'#/couch');
   await page.getByRole('button',{name:'🔎 Search'}).click();await page.locator('.couchPad').waitFor();assert.match(await page.evaluate(()=>location.hash),/^#\/couch\?find=/);await remote(page,code);await page.waitForFunction(()=>location.hash==='#/couch');await page.locator('.couchTile').first().waitFor();
   await remote(page,code);await page.waitForFunction(()=>location.hash==='#/home');
  }
 }],
 ['search works with the remote alone, survives refresh and explains no match',async open=>{
  const page=await start(open);await page.getByRole('button',{name:'🔎 Search'}).click();assert.equal(await focus(page),'A');
  for(const c of 'dark'){const box=page.locator('.couchKeys button').filter({hasText:new RegExp('^'+c.toUpperCase()+'$')});await box.focus();await keys(page,'Enter')}
  assert.equal(await page.locator('.couch input').inputValue(),'dark');assert.equal(await page.evaluate(()=>location.hash),'#/couch?find=');assert.deepEqual(await names(page,'Titles'),['Dark House']);await keys(page,'ArrowDown','ArrowDown','ArrowDown');for(let i=0;i<3&&await focus(page)!=='Dark House';i++)await keys(page,'ArrowDown');assert.equal(await focus(page),'Dark House');
  await page.reload();await page.locator('.couchTile').first().waitFor();assert.equal(await page.locator('.couch input').inputValue(),'dark');
  await page.locator('.couch input').fill('zzzzqq');assert.match(await page.locator('.couchStatus').innerText(),/Nothing free matches “zzzzqq”/);assert.equal(await page.locator('.couchTile').count(),0);
  await page.locator('.couch input').fill('<img src=x onerror=alert(1)>');assert.equal(await page.locator('.couch img').count(),0);await page.locator('.couch input').press('Escape');await page.waitForFunction(()=>location.hash==='#/couch');assert.deepEqual(page.problems,[]);
  const link=await open1(open,'#/couch?find=night');await link.locator('.couchTile').first().waitFor();await keys(link,'Escape');await link.waitForFunction(()=>location.hash==='#/couch');assert.equal(await link.locator('.couch').count(),1);
 }],
 ['late channels, expiry and a failed list: focus never jumps and nothing stale stays',async open=>{
  const late=await open1(open,'#/couch',{hold:/channel-index\.json/});await late.locator('.couchTile').first().waitFor();await keys(late,'ArrowRight');const at=await focus(late);await late.waitForFunction(()=>true);while(!late.held.length)await late.waitForTimeout(50);late.held.forEach(f=>f());await row(late,'Live news').waitFor();assert.equal(await focus(late),at);
  const edge=await start(open,'#/couch',{now:new Date('2027-01-05T23:55:00Z')});assert((await names(edge,'Popular and free')).includes('Fresh Tubi Film'));await edge.clock.runFor(7*60000);assert(!(await names(edge,'Popular and free')).includes('Fresh Tubi Film'));assert(await edge.evaluate(()=>document.activeElement!==document.body));
  const none=await open1(open,'#/couch',{json:{...titles(),'/data/provider-titles.json':{items:[]},'/data/free-source-titles.json':{items:[]}}});await none.locator('.couchStatus').filter({hasText:'unavailable'}).waitFor();assert(await none.getByRole('button',{name:'✕ Exit Couch Mode'}).isVisible());
 }],
 ['a saved title that is no longer confirmed is shown as such, not as free',async open=>{
  const page=await start(open);await page.evaluate(()=>{const i={id:'gone'};return sullyGetProviderTitles().then(l=>{const x=l.find(t=>t.id===i.id);sullySavedPrograms.add(sullyProgramId(x));render()})});await row(page,'My List').waitFor();const t=await row(page,'My List').innerText();assert.match(t,/Unconfirmed Tubi Film/);assert.doesNotMatch(t,/Free on Tubi/);
  await page.evaluate(()=>sullyGetProviderTitles().then(l=>{sullySavedPrograms.add(sullyProgramId(l.find(t=>t.id==='paid')));render()}));const paid=await row(page,'My List').getByRole('button',{name:/Paid Film/}).innerText();assert.match(paid,/Subscription · Netflix/);assert.doesNotMatch(paid,/Free on Netflix/);
 }],
 ['if its script is missing, the normal controls stay on screen',async open=>{
  const page=await open({now,api:api(),json:titles()});await page.route('**/features/couch-mode.js',r=>r.fulfill({status:404,body:''}));await page.goto(page.origin+'/#/couch');await page.ready();assert(await chrome(page)>=2);
 }],
 ['every appearance theme gives way to high contrast and returns on exit',async open=>{
  const page=await open1(open,'#/home');await page.ready();const list=await page.evaluate(()=>sullyThemeOptions.map(x=>x[0]));assert(list.length>10);
  for(const theme of list){
   const c=await page.evaluate(async theme=>{sullyApplyTheme(theme);flicktownOpenFeature('🛋️ Couch Mode');while(!document.querySelector('.couchTile'))await new Promise(r=>setTimeout(r,20));const s=e=>getComputedStyle(e).color+getComputedStyle(e).backgroundColor,t=document.querySelectorAll('.couchTile');t[0].focus();
    const seen=[getComputedStyle(document.body).backgroundColor+getComputedStyle(document.body).backgroundImage,s(t[0]),s(t[1]),s(document.querySelector('.couchBar button'))].join('|');sullyGoHome();return [seen,document.body.dataset.sullyTheme,localStorage.getItem('sully-appearance-theme')]},theme);
   assert.deepEqual(c,['rgb(0, 0, 0)none|rgb(0, 0, 0)rgb(255, 230, 0)|rgb(255, 255, 255)rgb(0, 0, 0)|rgb(255, 255, 255)rgb(0, 0, 0)',theme,theme]);
  }
 }],
 ...widths.map(([width,height])=>['large, high-contrast and inside the screen at '+width+'px',async open=>{
  const page=await start(open,'#/couch',{width,height});
  const look=()=>page.evaluate(()=>{const lum=c=>{const v=c.match(/[\d.]+/g).slice(0,3).map(x=>{x/=255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4});return .2126*v[0]+.7152*v[1]+.0722*v[2]},bg=e=>{for(;e;e=e.parentElement){const c=getComputedStyle(e).backgroundColor;if(!/^rgba\(.*, 0\)$/.test(c))return c}return 'rgb(0,0,0)'};
   const root=document.querySelector('.sullyInfoOverlay')||document.querySelector('#content'),els=[...root.querySelectorAll('*')].filter(e=>e.getClientRects().length&&[...e.childNodes].some(n=>n.nodeType===3&&n.data.trim()));
   return {over:document.documentElement.scrollWidth-innerWidth,font:Math.min(...els.map(e=>parseFloat(getComputedStyle(e).fontSize))),ratio:Math.min(...els.map(e=>{const a=lum(getComputedStyle(e).color),b=lum(bg(e));return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)})),target:Math.min(...[...root.querySelectorAll('button,a,input')].filter(e=>e.getClientRects().length).map(e=>e.getBoundingClientRect().height)),page:getComputedStyle(document.body).backgroundImage}});
  const check=(l,where,min=56)=>{assert(l.over<=0&&l.font>=(width>=1920?28:20)&&l.ratio>=7&&l.target>=min,where+' '+JSON.stringify(l));assert.equal(l.page,'none')};
  check(await look(),'rows');await keys(page,'Enter');await page.locator('.sullyInfoPanel').waitFor();check(await look(),'details');const panel=await page.locator('.sullyInfoPanel').boundingBox();assert(panel.x>=0&&panel.x+panel.width<=width+1);await keys(page,'Escape');
  for(let i=0;i<14;i++){await keys(page,'ArrowDown');await page.waitForTimeout(10)}await page.waitForTimeout(600);const r=await page.evaluate(()=>{const b=document.activeElement.getBoundingClientRect();return [b.left>=0,b.right<=innerWidth,b.top>=0,b.bottom<=innerHeight]});assert(r.every(Boolean),'focus stays on screen '+r);
  await page.getByRole('button',{name:'🔎 Search'}).click();const pad=await page.locator('.couchPad').isVisible();assert.equal(pad,width>=700);if(!pad){assert.equal(await page.evaluate(()=>document.activeElement.tagName),'INPUT');await page.getByRole('button',{name:'Show on-screen keyboard'}).click()}
  await page.locator('.couch input').fill('laughs');await page.locator('.couchTile').first().waitFor();check(await look(),'search',48);assert.deepEqual(page.problems,[]);
 }])
]);
