const assert=require('assert/strict'),{run,api}=require('./regress-lib.cjs');
const shelf=page=>page.getByRole('region',{name:'Free movies — scroll horizontally',exact:true}).waitFor();
const start=async(open,o={},hash='')=>{const page=await open({api:api(),...o});await page.goto(page.origin+'/'+hash);if(!o.hold)await page.ready();return page};
const search=async(page,q)=>{if(!await page.locator('#search').isVisible())await page.locator('#sullySearchToggle').click();await page.locator('#search').fill(q);await page.locator('#sullySearchGo').click();await page.locator('#content p.muted').filter({hasText:/matching result|No matching/}).waitFor()};
const at=(page,hash)=>page.waitForFunction(h=>location.hash===h,hash);
run('navigation',[
 ['browser Back and Forward walk through rooms, filters and searches',async open=>{
  const page=await start(open);await shelf(page);await page.locator('#sullyTop100').click();await at(page,'#/top100');
  await page.locator('#sullyLive').click();await at(page,'#/live');await search(page,'Charade');await at(page,'#/search?in=live');
  await page.goBack();await at(page,'#/live');assert.equal((await page.where()).h1,'Live TV');assert.equal(await page.locator('#search').inputValue(),'');
  await page.goBack();await at(page,'#/top100');assert.equal((await page.where()).h1,'Top 100');
  await page.goForward();await page.goForward();await at(page,'#/search?in=live');await page.getByRole('link',{name:'Open Charade on Tubi'}).waitFor();
  for(let i=0;i<3;i++)await page.goBack();await at(page,'#/home');assert.equal((await page.where()).tab,'🏠 Home');assert.equal(await page.locator('#sullyBack').isDisabled(),true);
  assert.deepEqual(page.problems,[]);
 }],
 ['the on-screen Back button follows the same history',async open=>{
  const page=await start(open);await shelf(page);await page.locator('#sullyDemand').click();await page.locator('#sullySaved').click();
  await page.locator('#sullyBack').click();await at(page,'#/on-demand');await page.locator('#sullyBack').click();await at(page,'#/home');
 }],
 ['reload keeps a search, and On Demand filters',async open=>{
  const page=await start(open);await shelf(page);await search(page,'Charade');await page.reload();await page.getByRole('link',{name:'Open Charade on Tubi'}).waitFor();
  assert.equal(await page.locator('#search').inputValue(),'Charade');assert(!((await page.where()).hash).includes('Charade'));
  await page.evaluate(()=>sullyBrowseDemand('movie','western'));await page.getByRole('group',{name:'On-demand library language'}).getByRole('button',{name:/^English/}).click();
  await page.getByRole('combobox',{name:'Year / decade'}).selectOption('decade:1930');await at(page,'#/on-demand/movie/western?lang=en&year=decade%3A1930');
  await page.reload();await page.locator('.sullyCinematicProgram').first().waitFor();
  assert.deepEqual(await page.evaluate(()=>[sullyDemandKind,sullyDemandCollection,sullyDemandLanguage,sullyDemandYear]),['movie','western','en','decade:1930']);
 }],
 ['returning from a provider opened in the same tab restores results and scroll',async open=>{
  const page=await start(open,{height:700});await shelf(page);await search(page,'the kid');await page.evaluate(()=>scrollTo(0,260));await page.waitForTimeout(600);
  const y=await page.evaluate(()=>scrollY);assert(y>0);await page.goto('https://provider.invalid/title');await page.goBack();
  await page.getByRole('link',{name:/Open The Kid on/}).waitFor();await page.waitForFunction(v=>Math.abs(scrollY-v)<3,y);assert.equal(await page.locator('#search').inputValue(),'the kid');
 }],
 ['late channel data never replaces a search or moves the visitor',async open=>{
  const page=await start(open,{hold:/iptv-org|channel-index/});await shelf(page);await search(page,'Charade');
  page.held.forEach(f=>f());await page.ready();await page.waitForTimeout(400);
  assert.equal((await page.where()).h1,'Search: Charade');await page.getByRole('link',{name:'Open Charade on Tubi'}).waitFor();assert.equal(await page.locator('#search').inputValue(),'Charade');
 }],
 ['late channel data leaves half-typed text and Home alone',async open=>{
  const page=await start(open,{hold:/iptv-org|channel-index/});await shelf(page);if(!await page.locator('#search').isVisible())await page.locator('#sullySearchToggle').click();await page.locator('#search').waitFor({state:'visible'});await page.evaluate(()=>{scrollTo(0,900);window.marker=document.querySelector('#content .sullyShelfTrack')});
  await page.locator('#search').evaluate(e=>{e.focus({preventScroll:true});e.value='half typ'});assert(await page.evaluate(()=>scrollY)>800,'fixture established the scrolled position before late data');page.held.forEach(f=>f());await page.ready();await page.waitForTimeout(500);
  assert(await page.evaluate(()=>marker.isConnected),'Home was not rebuilt');assert.equal(await page.locator('#search').inputValue(),'half typ');assert(await page.evaluate(()=>scrollY)>800);
 }],
 ['a channel room says it is loading, then fills in',async open=>{
  const page=await start(open,{hold:/iptv-org|channel-index/},'#/live');await page.getByRole('heading',{name:/Live channels/}).waitFor();
  assert.match(await page.locator('.sullyCinemaChannelCount').innerText(),/Loading/);assert.equal(await page.getByText(/No channels matched/).count(),0);
  page.held.forEach(f=>f());await page.locator('.sullyRoomChannelRail .sullyPolishedChannel').first().waitFor();assert.equal((await page.where()).hash,'#/live');
 }],
 ['Back closes an open dialog before leaving the page',async open=>{
  const page=await start(open);await shelf(page);await page.locator('#sullyDemand').click();await page.locator('.sullyProgramDetails').first().click();
  const dialog=page.getByRole('dialog',{name:'Title details'});await dialog.waitFor();await page.goBack();await dialog.waitFor({state:'detached'});await page.waitForTimeout(200);
  assert.equal((await page.where()).hash,'#/on-demand');await page.goBack();await at(page,'#/home');
 }],
 ['saving a channel from search results keeps the results open',async open=>{
  const page=await start(open);await shelf(page);await search(page,'ABC News');const save=page.locator('#content .sullyPolishedChannel .save').first();await save.focus();await save.press('Enter');await page.waitForTimeout(300);
  assert.equal((await page.where()).h1,'Search: ABC News');assert(await page.locator('#content .sullyPolishedChannel .save[aria-pressed="true"]').count()>=1);
 }],
 ['unknown or hostile addresses are harmless and room names stay private',async open=>{
  for(const hash of ['#/nope','#/%E0%A4%A','#/on-demand/constructor/__proto__?age=x&show=999999999&sort=zzz','#/search?q=%3Cimg%20src%3Dx%20onerror%3Dwindow.bad%3D1%3E','#/search?q=']){
   const page=await start(open,{},hash);await page.locator('#content h1').first().waitFor();assert.deepEqual(page.problems,[],hash);
   assert.equal(await page.evaluate(()=>window.bad),undefined);assert.equal(await page.locator('#content img[src="x"]').count(),0);
  }
  const page=await start(open);assert(await page.evaluate(()=>tabs.filter(t=>t!=='🌎 Worldwide').every(t=>flicktownRoomSlugs[t]&&flicktownRoomFromSlug(flicktownRoomSlugs[t])===t)));
  assert(!/nicol|mike|michele|summy|robinson/i.test(await page.evaluate(()=>Object.values(flicktownRoomSlugs).join())));
 }],
 ['search text stays out of addresses even through same-room Back/Forward and reload',async open=>{
  const page=await start(open,{beaconProbe:true});await shelf(page);await page.waitForFunction(()=>window.__flicktownBeaconProbe?.length);
  await search(page,'Charade');await search(page,'The Kid');assert.equal(await page.evaluate(()=>location.hash),'#/search');
  await page.goBack();await page.waitForFunction(()=>document.querySelector('#search').value==='Charade');assert.equal(await page.evaluate(()=>location.hash),'#/search');
  await page.goForward();await page.waitForFunction(()=>document.querySelector('#search').value==='The Kid');await page.reload();await page.waitForFunction(()=>document.querySelector('#search').value==='The Kid');
  const probe=await page.evaluate(()=>{document.dispatchEvent(new Event('visibilitychange'));return window.__flicktownBeaconProbe});assert(probe.every(x=>!/Charade|The%20Kid|code=/.test(x.url)));assert.equal(JSON.parse(probe[0].spa).spa,false);
  const legacy=await start(open,{beaconProbe:true},'#/search?%71=Charade');await legacy.getByRole('link',{name:'Open Charade on Tubi'}).waitFor();assert.equal(await legacy.evaluate(()=>location.hash),'#/search');assert(!legacy.requests.some(x=>x.includes('cloudflareinsights.com')));
 }],
 ['every room opens directly from its address without errors' ,async open=>{
  const page=await start(open);
  for(const slug of await page.evaluate(()=>Object.values(flicktownRoomSlugs))){await page.evaluate(s=>{location.hash='#/'+s},slug);await page.waitForFunction(s=>flicktownRoomSlugs[tab]===s,slug);await page.waitForTimeout(60)}
  assert.deepEqual(page.problems,[]);
 }]
]);
