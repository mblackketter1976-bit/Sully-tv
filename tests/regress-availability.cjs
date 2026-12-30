const assert=require('assert/strict'),{run,freshTitles}=require('./regress-lib.cjs');
const gone=['The Hunger Games','The Hunger Games: Mockingjay – Part 1','The Magnificent Seven (1960)','The Stranger'];
const home=async page=>{await page.goto(page.origin);await page.getByRole('region',{name:'Free movies — scroll horizontally',exact:true}).waitFor()};
const search=async(page,q)=>{if(!await page.locator('#search').isVisible())await page.locator('#sullySearchToggle').click();await page.locator('#search').fill(q);await page.locator('#sullySearchGo').click();await page.locator('#content p.muted').filter({hasText:/matching result|No matching/}).waitFor()};
run('availability',[
 ['titles the provider is not offering stay off Home and the Top 50',async open=>{
  const page=await open();await home(page);
  for(const t of gone)assert.equal(await page.locator('#content .sullyCinematicProgram strong',{hasText:new RegExp('^'+t.replace(/[()]/g,'\\$&')+'$')}).count(),0,t);
  await page.evaluate(()=>sullyOpenChart('movies'));await page.locator('.flicktownPulseCard').first().waitFor();
  const ranked=await page.locator('.flicktownPulseCard .flicktownPulseBody>strong').allTextContents();
  for(const t of gone)assert(!ranked.includes(t),t);assert(ranked.includes('Charade'));assert.deepEqual(page.problems,[]);
 }],
 ['records are kept, labelled and open dated details instead of the provider',async open=>{
  const page=await open({now:new Date('2026-12-29T20:00:00Z')});await home(page);
  for(const [t,label] of [[gone[0],'Not on demand at Tubi'],[gone[1],'Not available at Tubi'],[gone[2],'Coming to Tubi Jan 1, 2027'],[gone[3],'Not available at Tubi']]){
   await search(page,t);assert.equal(await page.getByRole('link',{name:'Open '+t+' on Tubi',exact:true}).count(),0,t);
   const card=page.getByRole('button',{name:t+'. '+label+'. Open details',exact:true});await card.click();
   const dialog=page.getByRole('dialog',{name:'Title details'});assert.match(await dialog.innerText(),/Checked Dec 29, 2026 in the US\./);
   assert.doesNotMatch(await dialog.innerText(),/Free · official provider/);assert(await dialog.getByRole('link',{name:'Check Tubi ↗'}).isVisible());
   assert.equal(await dialog.getByRole('link',{name:/▶ Open/}).count(),0);await dialog.getByRole('button',{name:/Close/}).click();
  }
 }],
 ['On Demand lists unconfirmed titles last and counts them separately',async open=>{
  const page=await open();await home(page);await page.evaluate(()=>sullyBrowseDemand('movie','western'));
  await page.getByRole('link',{name:/Open The Magnificent Seven \(2016\)/}).waitFor();
  while(await page.getByRole('button',{name:'Show more',exact:true}).isVisible())await page.getByRole('button',{name:'Show more',exact:true}).click();
  const names=await page.locator('.sullyCinematicProgram strong').allTextContents();assert.equal(names.at(-1),gone[2]);
  assert.match(await page.locator('#content > p.muted').first().innerText(),/1 not confirmed right now/);
 }],
 ['evidence older than a week stops counting, including the hero button',async open=>{
  const page=await open({now:new Date('2027-01-20T20:00:00Z'),json:{'/data/provider-titles.json':freshTitles(new Date('2026-12-29T00:00:00Z'))}});await home(page);
  assert.equal(await page.locator('#content .sullyShelfTrack a[href*="tubitv.com"],#content .sullyShelfTrack a[href*="plex.tv"]').count(),0);
  assert.equal((await page.locator('.sullyHeroWatch').innerText()).trim(),'Check on Tubi ↗');
  await search(page,'Charade');await page.getByRole('button',{name:'Charade. Check Tubi. Open details'}).waitFor();
  // A promised return date passing is not proof that the title came back.
  await search(page,gone[2]);await page.getByRole('button',{name:gone[2]+'. Check Tubi. Open details'}).waitFor();
 }],
 ['missing, malformed or future-dated evidence fails closed',async open=>{
  const page=await open();await home(page);
  const states=await page.evaluate(()=>[undefined,{},{status:'available'},{status:'available',checkedAt:'soon'},{status:'available',checkedAt:'2999-01-01'},{status:'toString',checkedAt:'2026-12-29',region:'US'}].map(availability=>flicktownAvailability({provider:'Tubi',availability}).watchable));
  assert.deepEqual(states,[false,false,false,false,false,false]);
  // Whole UTC calendar days: today to seven days ago counts. Tomorrow, day eight and impossible dates do not.
  const at=(checkedAt,now,region='US')=>page.evaluate(([checkedAt,now,region])=>flicktownWatchable.call(null,{provider:'Tubi'})||flicktownAvailability({provider:'Tubi',availability:{status:'available',checkedAt,region}},Date.parse(now)).watchable,[checkedAt,now,region]);
  for(const [day,now,want] of [['2026-12-29','2026-12-29T00:00:00Z',true],['2026-12-29','2026-12-29T23:59:59Z',true],['2026-12-22','2026-12-29T23:59:59Z',true],['2026-12-21','2026-12-29T00:00:00Z',false],['2026-12-30','2026-12-29T23:59:59Z',false],['2026-02-31','2026-03-03T12:00:00Z',false],['2026-02-29','2026-03-01T12:00:00Z',false],['2028-02-29','2028-03-01T12:00:00Z',true],['2026-13-01','2026-12-29T12:00:00Z',false],['2026-1-1','2026-01-02T00:00:00Z',false]])assert.equal(await at(day,now),want,day+' at '+now);
  for(const region of ['unspecified','','us','USA',null])assert.equal(await at('2026-12-29','2026-12-29T12:00:00Z',region),false,'region '+region);
  assert.equal(await page.evaluate(async()=>flicktownWatchable((await sullyGetProviderTitles()).find(i=>i.provider==='Plex'))),false,'Plex is page-only');
  assert.equal(await page.evaluate(()=>flicktownWatchable({provider:'Wikimedia Commons'})),true);
  assert.equal(await page.evaluate(()=>sullyRightsData.direct.length),0,'No inline grants');
 }],
 ['the hero does not claim "watch free" before its evidence loads',async open=>{
  const page=await open({hold:/provider-titles/});await page.goto(page.origin);await page.locator('.sullyHeroWatch').waitFor();
  assert.equal((await page.locator('.sullyHeroWatch').innerText()).trim(),'Open on Tubi ↗');page.held.forEach(f=>f());
  await page.getByRole('link',{name:'▶ Watch free on Tubi'}).waitFor();
 }],
 ['the helper never presents an unconfirmed title as a free source',async open=>{
  const page=await open();await home(page);await page.locator('#flicktownGuideLaunch').click();
  await page.locator('#flicktownGuideInput').fill('Where can I watch The Hunger Games?');await page.locator('#flicktownGuideSend').click();
  const reply=page.locator('.flicktownGuideBubble.assistant').last();await reply.getByText(/Not on demand at Tubi/).waitFor();
  assert.equal(await reply.getByRole('heading',{name:'Free sources listed'}).count(),0);assert.equal(await reply.getByRole('link',{name:'Open Tubi ↗'}).count(),0);
 }]
]);
