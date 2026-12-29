const assert=require('assert/strict'),{run,api,titles,widths,fits}=require('./regress-lib.cjs');
const now=new Date('2026-12-29T20:00:20Z'); // 12:00:20 PM Pacific
const start=async(open,hash='#/time',o={})=>{const page=await open({now,api:api(),json:titles(),...o});await page.goto(page.origin+'/'+hash);await page.locator('.flicktownPlanStatus').filter({hasText:/fit|No |unavailable/}).waitFor();return page};
const names=page=>page.locator('.flicktownPlanResults .sullyCinematicProgram strong').allTextContents();
const status=page=>page.locator('.flicktownPlanStatus').innerText();
const set=async(page,m)=>{await page.getByLabel('Minutes',{exact:true}).fill(String(m))};
run('time',[
 ['shows only confirmed lengths and current free links, closest fit first, with end times',async open=>{
  const page=await start(open);assert.deepEqual(await names(page),['Fresh Tubi Film','Half Hour Laughs','Quick Laughs']);
  const first=page.locator('.flicktownPlanResults .sullyCinematicProgram').first();assert.match(await first.locator('.flicktownEnds').innerText(),/Ends about 12:47 PM\s*1 min to spare/);
  assert.equal(await first.locator('a.sullyProgramArt').getAttribute('href'),'https://tubitv.com/movies/1/fresh');assert.match(await page.locator('.flicktownPlanNote').first().innerText(),/runs out at 12:48 PM.*ads and pauses/);
  assert.match(await page.locator('.flicktownPlanNote').last().innerText(),/1 free title has no confirmed length/);assert.equal(await page.locator('#content video,#content iframe').count(),0);assert.deepEqual(page.problems,[]);
 }],
 ['a title fits at its exact length and not one minute less',async open=>{
  const page=await start(open);await set(page,20);assert.deepEqual(await names(page),['Quick Laughs']);await set(page,19);assert.match(await status(page),/No title fits 19 minutes/);
  await page.getByRole('button',{name:'The shortest is 20 min. Use that'}).click();assert.deepEqual(await names(page),['Quick Laughs']);
 }],
 ['a double feature uses two different films, counts the break and shows every time',async open=>{
  const page=await start(open,'#/time?m=60&mode=double');const pair=page.locator('.flicktownPair').first();
  assert.deepEqual(await pair.locator('strong').allTextContents(),['Quick Laughs','Break','Half Hour Laughs']);assert.deepEqual(await pair.locator('time').allTextContents(),['12:01 PM','12:21 PM','12:31 PM','1:01 PM']);
  assert.match(await pair.innerText(),/0 min to spare · paired because both are comedy/);
  await page.getByLabel('Break between titles').selectOption('15');assert.match(await status(page),/No two different titles fit 1 hr with a 15-minute break/);await page.getByRole('button',{name:'Try 1 hr 5 min'}).click();assert.equal(await page.locator('.flicktownPair').count(),1);
  await set(page,165);for(const p of await page.locator('.flicktownPair').all()){const t=(await p.locator('strong').allTextContents()).filter(x=>x!=='Break').map(x=>x.replace(' (Doblado)',''));assert.notEqual(t[0],t[1])}
  const links=await page.locator('.flicktownPair a').evaluateAll(a=>a.map(x=>[x.target,x.rel,new URL(x.href).protocol]));assert(links.length&&links.every(l=>l.join()==='_blank,noopener noreferrer,https:'));
 }],
 ['refresh, Back and shared addresses keep the plan; bad values are ignored',async open=>{
  const page=await open({now,api:api(),json:titles()});await page.goto(page.origin+'/#/home');
  await page.getByRole('button',{name:/I have 47 minutes/}).click();await page.waitForFunction(()=>location.hash==='#/time');await page.getByRole('button',{name:'2 hr',exact:false}).click();await page.getByRole('button',{name:'Double feature'}).click();
  await page.waitForFunction(()=>location.hash==='#/time?m=120&mode=double');await page.reload();await page.locator('.flicktownPair').first().waitFor();assert.equal(await page.getByLabel('Minutes',{exact:true}).inputValue(),'120');
  await page.goBack();await page.waitForFunction(()=>location.hash==='#/home');
  const odd=await start(open,'#/time?m=99999&gap=7&in=-3&lang=%3Cb%3E&mode=x');assert.equal(await odd.getByLabel('Minutes',{exact:true}).inputValue(),'47');assert.deepEqual(odd.problems,[]);
 }],
 ['times move with the clock, cross midnight, and expired links drop out while open',async open=>{
  const page=await start(open,'#/time');await page.getByLabel('Minutes',{exact:true}).focus();await page.clock.runFor(10*60000);assert.match(await page.locator('.flicktownEnds').first().innerText(),/12:57 PM/);
  assert.equal(await page.evaluate(()=>document.activeElement.type),'number');
  const late=await start(open,'#/time',{now:new Date('2027-01-06T07:30:00Z'),json:titles('2026-12-30')});assert.equal((await names(late))[0],'Fresh Tubi Film');assert.match(await late.locator('.flicktownEnds').first().innerText(),/12:17 AM tomorrow/);
  const edge=await start(open,'#/time',{now:new Date('2027-01-05T23:55:00Z'),json:titles()});assert.equal((await names(edge))[0],'Fresh Tubi Film');await edge.clock.runFor(6*60000);assert.equal((await names(edge))[0],'Half Hour Laughs');
 }],
 ['a language choice applies, and unknown lengths are one tap away',async open=>{
  const page=await start(open,'#/time?m=120');await page.getByLabel('Language').selectOption('es');assert.deepEqual(await names(page),['Long Trail (Doblado)']);await page.getByLabel('Language').selectOption('all');
  await page.getByRole('button',{name:'See them'}).click();await page.waitForFunction(()=>location.hash==='#/on-demand?length=unknown');await page.getByRole('link',{name:/Open Endless Series/}).waitFor();
 }],
 ['a failed title list says so',async open=>{const page=await start(open,'#/time',{json:{...titles(),'/data/provider-titles.json':{items:[]},'/data/free-source-titles.json':{items:[]}}});assert.match(await status(page),/unavailable right now/)}],
 ...widths.map(([width,height])=>['works by remote and fits at '+width+'px',async open=>{
  const page=await start(open,'#/time?m=60&mode=double',{width,height});const f=await fits(page);assert(f.over<=0&&!f.small.length,JSON.stringify(f));
  await page.getByRole('button',{name:'15 minutes',exact:true}).focus();for(let i=0;i<25&&!await page.evaluate(()=>!!document.activeElement.closest('.flicktownPair'));i++)await page.keyboard.press('ArrowDown');
  assert(await page.evaluate(()=>!!document.activeElement.closest('.flicktownPair')),'Down reaches a result past the slider and menus');
  await page.getByRole('button',{name:'One title'}).focus();await page.keyboard.press('Enter');await page.locator('.sullyCinematicProgram').first().waitFor();const g=await fits(page);assert(g.over<=0&&!g.small.length,JSON.stringify(g));
  await page.evaluate(()=>{const e=Object.defineProperty(new KeyboardEvent('keydown',{key:'Unidentified',bubbles:true,cancelable:true}),'keyCode',{value:461});document.body.dispatchEvent(e)});await page.waitForFunction(()=>tab==='🏠 Home');assert.deepEqual(page.problems,[]);
 }])
]);
