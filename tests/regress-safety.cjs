const assert=require('assert/strict'),{run,api,titles,read}=require('./regress-lib.cjs');
const now=new Date('2026-12-29T20:00:20Z'),policy=read('data/content-policy.json');
run('safety',[
 ['unlisted sites and adult titles never reach the lists, search or features',async open=>{
  const json=titles(),list=json['/data/provider-titles.json'].items,good=list.find(i=>i.id==='sky')||list[0];
  const extra=[{id:'bad-site',title:'Bad Site Film',url:'https://example.com/film'},{id:'bad-word',title:'Zed Erotic Film'},{id:'bad-tube',title:'Any Upload Film',url:'https://www.youtube.com/watch?v=aaaaaaaaaaa'},{id:'bad-scheme',title:'Script Film',url:'javascript:alert(1)'}].map(x=>({...good,...x}));list.push(...extra);
  const page=await open({now,api:api(),json});await page.goto(page.origin+'/#/couch');await page.locator('.couchTile').first().waitFor();
  const seen=await page.evaluate(()=>sullyGetProviderTitles().then(l=>l.map(i=>i.id)));assert(seen.includes(good.id));for(const x of extra)assert(!seen.includes(x.id),x.id);
  assert.doesNotMatch(await page.locator('#content').innerText(),/Bad Site|Erotic|Any Upload|Script Film/);
  await page.goto(page.origin+'/#/home');await page.ready();if(!await page.locator('#search').isVisible())await page.locator('#sullySearchToggle').click();await page.locator('#search').fill('Bad Site Film');await page.locator('#search').press('Enter');await page.waitForTimeout(500);assert.equal(await page.locator('#content a[href*="example.com"]').count(),0);
 }],
 ['real lists lose nothing to the filter',async open=>{
  const page=await open({now,api:api()});await page.goto(page.origin+'/#/home');await page.ready();const total=['provider','free-source'].reduce((n,f)=>n+read('data/'+f+'-titles.json').items.length,0);assert.equal(await page.evaluate(()=>sullyGetProviderTitles().then(l=>l.length)),total);
 }],
 ['viral videos also drop adult titles and channels',async open=>{
  const page=await open({now,api:api(),json:titles()}),ids=['xaaa111','xbbb222','xccc333'];
  await page.route('https://raw.githubusercontent.com/**',r=>r.fulfill({json:r.request().url().includes('archive')?{snapshots:[]}:{source:'Dailymotion',generatedAt:now.toISOString(),ids}}));
  await page.route('https://api.dailymotion.com/**',r=>r.fulfill({json:{list:ids.map((id,i)=>({id,title:['Calm News','XXX Clip','Fun Clip'][i],explicit:false,verified:true,language:'en',channel:'news','owner.screenname':i===2?'Porn Hub Clips':'News Desk'}))}}));
  await page.goto(page.origin+'/#/top100');await page.locator('.flicktownTrendCard').first().waitFor();assert.deepEqual(await page.locator('.flicktownTrendCard strong').allTextContents(),['Calm News']);
 }],
 ['the browser itself refuses other embedded pages, and nothing on the page can upload',async open=>{
  const page=await open({now,api:api(),json:titles()});await page.goto(page.origin+'/#/home');await page.ready();
  const r=await page.evaluate(()=>new Promise(done=>{const hits=[];document.addEventListener('securitypolicyviolation',e=>{hits.push(e.effectiveDirective+' '+new URL(e.blockedURI,location.href).host);done(hits)});const f=document.createElement('iframe');f.src='https://example.com/';document.body.append(f);setTimeout(()=>done(hits),3000)}));assert.deepEqual(r,['frame-src example.com']);
  assert.equal(await page.locator('input[type=file]').count(),0);assert.equal(policy.withheld.length,6);assert(policy.withheld.every(x=>/^[0-9a-f]{64}$/.test(x.id)&&!x.title));
 }]
]);
