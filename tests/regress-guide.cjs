const assert=require('assert/strict'),{run,api}=require('./regress-lib.cjs');
// 11:50 AM Pacific: deliberately between two half-hour marks.
const now=new Date('2026-12-29T19:50:00Z'),t=(h,m)=>new Date(Date.UTC(2026,11,29,h+8,m)).toISOString();
const p=(title,a,b)=>({title,start:t(...a),end:t(...b)});
const guide={updated:t(9,0),channels:{
 'ABCNewsLive.us':[p('Ended Show',[11,0],[11,45]),p('Current Show',[11,45],[12,10]),p('Tiny Show',[12,10],[12,25]),p('Later Show',[12,25],[13,0])],
 'FixtureSports.us':[p('Fixture Championship 2026',[11,0],[14,0])],'FixtureMovies.us':[p('Fixture Matinee',[11,30],[13,30])]}};
const start=async(open,hash='#/guide',o={})=>{const page=await open({now,api:api(),json:{'/data/tv-guide.json':guide},...o});await page.goto(page.origin+'/'+hash);await page.ready();return page};
const rows=page=>page.locator('.sullyRetroGuideStationButton');
run('guide',[
 ['opens on verified watch links; every other listing is one tap away and labelled',async open=>{
  const page=await start(open);await page.waitForFunction(()=>document.querySelectorAll('.sullyRetroGuideStationButton').length===14);
  assert.equal(await page.getByRole('button',{name:/^Guide only/}).count(),0);assert.equal(await page.getByRole('button',{name:'Watchable now',exact:true}).getAttribute('aria-pressed'),'true');
  await page.getByRole('button',{name:'All channels',exact:true}).click();assert.equal(await page.evaluate(()=>location.hash),'#/guide?view=all');
  await page.getByRole('button',{name:/^Guide only .*Fixture Sports/}).waitFor();assert.match(await rows(page).first().getAttribute('aria-label'),/^Open official provider/,'Openable channels come first');
  await page.reload();await page.getByRole('button',{name:/^Guide only .*Fixture Sports/}).waitFor();assert.deepEqual(page.problems,[]);
 }],
 ['the first column shows what is on this minute, and short programs are not dropped',async open=>{
  const page=await start(open),row=page.locator('.sullyRetroGuideRow[aria-label="ABC News Live"]');await row.getByText('Current Show').waitFor();
  assert.equal(await row.locator('.sullyRetroGuideProgram strong').first().innerText(),'Current Show');assert.equal(await row.getByText('Ended Show').count(),0);
  assert.equal(await page.locator('.sullyRetroGuideHead .sullyRetroGuideTime').first().innerText(),'Now');
  assert.match(await row.locator('.sullyRetroGuideProgram').first().innerText(),/20 min left[\s\S]*then Tiny Show 12:10/);
  await page.getByRole('button',{name:'Later',exact:true}).click();assert.notEqual(await page.locator('.sullyRetroGuideHead .sullyRetroGuideTime').first().innerText(),'Now');
 }],
 ['an open guide moves on by itself and keeps keyboard focus in the row',async open=>{
  const page=await start(open),row=page.locator('.sullyRetroGuideRow[aria-label="ABC News Live"]');await row.getByText('Current Show').waitFor();
  await row.locator('.sullyRetroGuideProgram').first().focus();await page.clock.runFor(36*60000);
  await page.waitForFunction(()=>document.querySelector('.sullyRetroGuideRow[aria-label="ABC News Live"] .sullyRetroGuideProgram strong')?.textContent==='Later Show');
  assert(await page.evaluate(()=>!!document.activeElement.closest('.sullyRetroGuideRow[aria-label="ABC News Live"]')));
 }],
 ['a verified link stays usable when schedules are missing or stale',async open=>{
  const page=await start(open,'#/guide',{json:{'/data/tv-guide.json':{...guide,updated:'2026-12-20T00:00:00Z'}}});
  await page.waitForFunction(()=>document.querySelectorAll('.sullyRetroGuideStationButton').length===14);assert.equal(await page.getByText('Current Show').count(),0);
  assert(await page.getByText('Listings are temporarily unavailable.',{exact:false}).isVisible());
 }],
 ['guide genres and Live TV chips only offer choices that lead somewhere',async open=>{
  const page=await start(open);await page.waitForFunction(()=>document.querySelectorAll('.sullyRetroGuideStationButton').length===14);
  assert.deepEqual(await page.getByLabel('Channel genre').locator('option').allTextContents(),['All Categories','News']);
  await page.getByRole('button',{name:'All channels',exact:true}).click();assert.deepEqual(await page.getByLabel('Channel genre').locator('option').allTextContents(),['All Categories','News','Sports','Movies']);
  await page.locator('#sullyLive').click();const chips=page.locator('.sullyMovieGenreButtons button:visible');await chips.first().waitFor();assert.deepEqual(await chips.allTextContents(),['All USA','News']);
  await page.evaluate(()=>sullyCategory('🎬 Movies'));await page.getByRole('region',{name:'Movies — scroll horizontally',exact:true}).waitFor();
  const genres=await chips.allTextContents();assert(genres.includes('Western')&&genres.includes('Horror'));assert(!genres.some(g=>/Emmy|Oscar|Golden/.test(g)),genres.join());
 }],
 ['a guide search with no watch link offers the listings instead of a dead end',async open=>{
  const page=await start(open);await page.waitForFunction(()=>document.querySelectorAll('.sullyRetroGuideStationButton').length===14);await page.getByLabel('Search stations').fill('Fixture');
  await page.getByRole('button',{name:'See 2 listings without a watch link'}).click();assert.equal(await rows(page).count(),2);
 }],
 ['the main search finds listed programs and says when there is no watch link',async open=>{
  const page=await start(open,'#/home');if(!await page.locator('#search').isVisible())await page.locator('#sullySearchToggle').click();await page.locator('#search').fill('Championship 2026');await page.locator('#sullySearchGo').click();
  const hit=page.locator('.sullySearchGuideCard',{hasText:'Fixture Championship 2026'});await hit.waitFor();assert.match(await hit.innerText(),/Listing only, no watch link yet/);
  await hit.click();assert(await page.getByRole('dialog',{name:'Program details'}).getByRole('button',{name:/Guide only/}).isDisabled());
 }],
 ['an empty sports room points to real sports listings',async open=>{
  const page=await start(open,'#/sports');await page.getByRole('button',{name:'See sports listings in the TV Guide'}).click();
  await page.getByRole('button',{name:/^Guide only .*Fixture Sports/}).waitFor();assert.equal(await rows(page).count(),1);
 }]
]);
