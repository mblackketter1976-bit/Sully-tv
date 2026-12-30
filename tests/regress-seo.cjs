const assert=require('assert/strict'),fs=require('fs'),{run,api,titles,widths}=require('./regress-lib.cjs');
const now=new Date('2026-12-29T20:00:20Z'),URL_='https://mblackketter1976-bit.github.io/Sully-tv/',html=fs.readFileSync('index.html','utf8');
const start=async(open,hash='',o={})=>{const page=await open({now,api:api(),json:titles(),...o});await page.goto(page.origin+'/'+hash);await page.ready();return page};
const attr=(re)=>{const m=[...html.matchAll(re)];assert.equal(m.length,1,String(re));return m[0][1].replaceAll('&amp;','&')};
run('seo',[
 ['address, robots, sitemap and ownership files are unchanged',async()=>{
  assert.equal(attr(/<link rel="canonical" href="([^"]+)"/g),URL_);assert.equal(attr(/<meta property="og:url" content="([^"]+)"/g),URL_);assert.equal(attr(/<meta name="robots" content="([^"]+)"/g),'index, follow');
  assert.deepEqual([...fs.readFileSync('sitemap.xml','utf8').matchAll(/<loc>([^<]+)/g)].map(m=>m[1]),[URL_]);
  assert.match(fs.readFileSync('googlec80c55225886895d.html','utf8'),/^google-site-verification: googlec80c55225886895d\.html/);assert.match(fs.readFileSync('BingSiteAuth.xml','utf8'),/<user>0C9291D66D54A283A143C6504677B95A<\/user>/);assert.equal(fs.readFileSync('790988a439bc3daf406fb2788d5d0096.txt','utf8').trim(),'790988a439bc3daf406fb2788d5d0096');
  assert(!/noindex/i.test(html));
 }],
 ['title and description are short, plain and honest',async()=>{
  const title=attr(/<title>(SofaHead[^<]+)<\/title>/g),d=attr(/<meta name="description" content="([^"]+)"/g);assert(title.length<=60);assert(d.length>=110&&d.length<=160);assert.equal(attr(/<meta property="og:description" content="([^"]+)"/g),d);assert(!html.includes('name="keywords"'));
  const about=/<section id="sofaheadAbout"[\s\S]*?<\/section>/.exec(html)[0].replace(/<[^>]+>/g,' '),words=about.toLowerCase().match(/[a-z’]+/g);for(const w of ['free','movies','sofahead','tv','streaming'])assert(words.filter(x=>x===w).length/words.length<.05,w+' is not repeated to fill space');
  for(const claim of [/watch (?:here|now|instantly) on sofahead/i,/plays? (?:in|inside|on) sofahead/i,/unlimited|every movie|any movie|#1|best /i])assert.doesNotMatch(about+title+d,claim);assert.match(about,/not inside SofaHead/);assert.match(about,/some listed services need a subscription/);
 }],
 ['structured data is valid, matches the page and makes no playback or rating claim',async()=>{
  const blocks=[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];assert.equal(blocks.length,1);const g=JSON.parse(blocks[0][1]),types=g['@graph'].map(x=>x['@type']);assert.deepEqual(types,['WebSite','WebApplication']);
  for(const x of g['@graph']){assert.equal(x.url,URL_);assert.equal(x.name,'SofaHead')}const app=g['@graph'][1];assert.equal(app.isAccessibleForFree,true);assert.equal(app.offers.price,'0');assert(fs.existsSync(app.image.replace(URL_,'')));
  assert.doesNotMatch(blocks[0][1],/VideoObject|WatchAction|SearchAction|aggregateRating|Review|BroadcastService/);assert.match(blocks[0][1],/links to/);assert(fs.existsSync(attr(/<meta property="og:image" content="([^"]+)"/g).replace(URL_,'')));
 }],
 ['a reader without scripts still gets one heading, the description and real links',async open=>{
  const page=await open({now,api:api(),json:titles(),javaScriptEnabled:false});await page.goto(page.origin+'/');assert.equal(await page.locator('h1').count(),1);assert(await page.locator('#sofaheadAbout').isVisible());assert.match(await page.locator('body').innerText(),/official or trusted site/);assert((await page.locator('#sofaheadAbout a').count())>=5);
 }],
 ['Home has one h1 and ordered headings; the description shows only on Home',async open=>{
  const page=await start(open);const levels=()=>page.evaluate(()=>[...document.querySelectorAll('main h1,main h2,main h3,main h4')].filter(e=>e.getClientRects().length).map(e=>+e.tagName[1]));await page.locator('.sullyCinematicProgram').first().waitFor();
  const l=await levels();assert.equal(l[0],1);assert.equal(l.filter(x=>x===1).length,1);l.reduce((a,b)=>{assert(b-a<=1,'no skipped level '+l);return b});
  const place=await page.evaluate(()=>[document.querySelector('#content').getBoundingClientRect().bottom,document.querySelector('#sofaheadAbout').getBoundingClientRect().top]);assert(place[1]>=place[0]-1,'sits below the catalogue');
  for(const [name,hash] of [['live TV guide','#/guide'],['I have 47 minutes','#/time'],['Pass the Remote','#/together'],['Couch Mode','#/couch'],['movies, shows and documentaries','#/on-demand']]){await page.evaluate(()=>{location.hash='#/home'});await page.waitForFunction(()=>tab==='🏠 Home');await page.locator('#sofaheadAbout').getByRole('link',{name,exact:true}).click();await page.waitForFunction(h=>location.hash===h&&tab!=='🏠 Home',hash);assert.equal(await page.locator('#sofaheadAbout').isVisible(),false,hash);assert.equal(await page.locator('main h1').count(),1,hash)}
  await page.evaluate(()=>{location.hash='#/home'});await page.waitForFunction(()=>tab==='🏠 Home');if(!await page.locator('#search').isVisible())await page.locator('#sullySearchToggle').click();await page.locator('#search').fill('Charade');await page.locator('#search').press('Enter');await page.waitForFunction(()=>document.querySelector('#content h1')?.textContent.startsWith('Search'));assert.equal(await page.locator('#sofaheadAbout').isVisible(),false);assert.deepEqual(page.problems,[]);
 }],
 ...widths.map(([width,height])=>['fits and stays readable at '+width+'px',async open=>{
  const page=await start(open,'',{width,height});const r=await page.evaluate(()=>{const s=document.querySelector('#sofaheadAbout'),b=s.getBoundingClientRect(),h=document.querySelector('.flicktownMovieHero h2').getBoundingClientRect();return [document.documentElement.scrollWidth-innerWidth<=0,b.left>=0&&b.right<=innerWidth,Math.min(...[...s.querySelectorAll('p')].map(e=>parseFloat(getComputedStyle(e).fontSize)))>=15,[...s.querySelectorAll('a')].every(a=>a.getBoundingClientRect().height>=24),h.width>0&&h.right<=innerWidth]});assert.deepEqual(r,[true,true,true,true,true]);
 }])
]);
