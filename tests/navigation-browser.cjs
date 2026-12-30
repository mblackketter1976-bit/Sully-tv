const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const root=process.cwd();
 const manifest=JSON.parse(fs.readFileSync(path.join(root,'manifest.webmanifest'),'utf8'));
 assert.equal(manifest.name,'SofaHead');assert(manifest.icons.every(i=>i.src.includes('sully-brand')));
 const server=http.createServer((req,res)=>{
  const name=new URL(req.url,'http://local').pathname;
  const file=path.resolve(root,'.'+(name==='/'?'/index.html':name));
  if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return}
  fs.readFile(file,(error,data)=>{if(error){res.writeHead(404);res.end();return}res.setHeader('Content-Type',file.endsWith('.html')?'text/html':file.endsWith('.css')?'text/css':file.endsWith('.js')?'application/javascript':file.endsWith('.json')?'application/json':'application/octet-stream');res.end(data)});
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,...(process.env.SULLY_TEST_CHROMIUM?{executablePath:process.env.SULLY_TEST_CHROMIUM}:{})});
 try{
  for(const width of [320,390,768,1920]){
   const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'}),errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   const trendNow=new Date().toISOString(),trendOld=new Date(Date.now()-86400000).toISOString();
   let deniedMediaRequests=0;
   await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    if(url.pathname.includes('denied-media')||url.pathname.includes('Denied.us')){deniedMediaRequests++;return route.abort()}
    if(url.origin===origin&&url.pathname==='/data/playback-permissions.json'){
      const common={rightsStatus:'approved',streamingAllowed:true,commercialAllowed:true,territory:'worldwide',musicStatus:'none',licensor:'Fixture owner',attribution:'Fixture test media',licenseUrl:'https://example.test/license',evidenceUrls:['https://example.test/rights'],reviewedAt:'2026-12-23'};
      const live=['CNN.us','Local.us','ABC.us','ABC1.us','ABC2.us','Spanish.us','BBC.uk','Mexico.mx'].map(id=>({...common,kind:'live',id,sourceUrl:'https://fixture.invalid/'+id+'.m3u8'}));
      const titles=['fixture-movie','fixture-spanish','fixture-french','fixture-silent','fixture-unknown'].map(id=>({...common,kind:'on-demand',id,sourceUrl:origin+'/fixture.webm'}));
      return route.fulfill({json:{version:1,mode:'default-deny',direct:[...live,...titles],externalChannels:[{id:'OfficialFixture.us',linkType:'official-watch-page',watchUrl:'https://fixture.invalid/official-watch',evidenceUrls:['https://fixture.invalid/official-watch'],reviewedAt:'2026-12-23'}]}});
    }
    // No provider media is fetched; deterministic archived rank and fresh metadata.
    const trendIds=Array.from({length:100},(_,i)=>'xtest'+String(i).padStart(3,'0'));
    if((url.hostname==='raw.githubusercontent.com'||url.origin===origin)&&url.pathname.endsWith('/trending-links.json'))return route.fulfill({json:{source:'Dailymotion',ids:trendIds,generatedAt:trendNow}});
    if((url.hostname==='raw.githubusercontent.com'||url.origin===origin)&&url.pathname.endsWith('/trending-archive.json'))return route.fulfill({json:{source:'Dailymotion',snapshots:[{generatedAt:trendOld,ids:[trendIds[2],trendIds[0]]},{generatedAt:trendNow,ids:trendIds}]}});
    if(url.origin===origin&&url.pathname==='/data/free-source-titles.json')return route.fulfill({json:{items:[
      {id:'free-show-a',title:'Fixture Free Show',kind:'show',year:2024,language:'en',genres:['Drama'],provider:'Official provider',access:'Free episodes · official provider',url:'https://www.pbs.org/show/fixture-a'},
      {id:'free-show-b',title:'Fixture Free Show B',kind:'show',year:2023,language:'en',provider:'Official provider',access:'Free · official provider',url:'https://www.pbs.org/show/fixture-b'},
      {id:'paid-show',title:'Fixture Paid Show',kind:'show',year:2026,provider:'Official provider',access:'Subscription',url:'https://www.pbs.org/show/fixture-paid'},
      {id:'silent-source',title:'Fixture Silent Source',kind:'movie',year:1922,language:'silent',provider:'Fixture source',access:'Free · source player',url:'https://www.pbs.org/show/fixture-silent-source'},
      {id:'spanish-source',title:'Fixture Spanish Source',kind:'movie',language:'es',provider:'Fixture source',access:'Free · source player',url:'https://www.pbs.org/show/fixture-spanish-source'},
      {id:'unsafe-show',title:'Fixture Unsafe Show',kind:'show',year:2026,provider:'Official provider',access:'Free · official provider',url:'javascript:alert(1)'}
    ]}});
    // Real catalogue; re-date only the positive checks so the suite does not expire with the evidence.
    if(url.origin===origin&&url.pathname==='/data/provider-titles.json'){const titles=JSON.parse(fs.readFileSync(path.join(root,'data/provider-titles.json'),'utf8'));for(const i of titles.items)if(i.availability?.status==='available')i.availability.checkedAt=trendNow.slice(0,10);return route.fulfill({json:titles})}
    if(url.origin===origin&&url.pathname==='/data/free-popularity.json')return route.fulfill({json:{source:'Wikimedia PageViewInfo',start:'2026-11-25',end:'2026-12-22',scores:{
      'tubi-hunger-games-2012':{article:'The Hunger Games (film)',views:600},'tubi-magnificent-seven-2016':{article:'The Magnificent Seven (2016 film)',views:500},'tubi-charade-1963':{article:'Charade (1963 film)',views:400},'fixture-movie':{article:'Fixture Movie (1932 film)',views:300},'tubi-his-girl-friday-1940':{article:'His Girl Friday',views:200},'free-show-a':{article:'Fixture Free Show',views:99},'free-show-b':{article:'Fixture Free Show B',views:88},'paid-show':{article:'Fixture Paid Show',views:999},'unsafe-show':{article:'Fixture Unsafe Show',views:999}
    }}});
    if((url.hostname==='raw.githubusercontent.com'||url.origin===origin)&&url.pathname.endsWith('/trending-pulse.json'))return route.fulfill({json:{source:'W2TCH Pulse',source_url:'https://w2tch.com/press/',license:'CC BY 4.0',license_url:'https://creativecommons.org/licenses/by/4.0/',dataset_url:'https://huggingface.co/datasets/w2tch/daily-pulse',note:'Includes upcoming titles. Adapted to the first 100 titles.',metric:'W2TCH Pulse popularity score (not streaming views)',date:trendNow.slice(0,10),updated_at:trendNow,movies:[{rank:1,title:'Upcoming Fixture',year:2027,score:110,url:'https://w2tch.com/movies/upcoming-fixture/'},{rank:2,title:'Fixture Movie',year:1932,score:99,url:'https://w2tch.com/movies/fixture-movie/'},{rank:3,title:'Fixture Movie',year:2010,score:88,url:'javascript:alert(1)'},{rank:4,title:'His Girl Friday',year:1940,score:77,url:'https://w2tch.com/movies/his-girl-friday/'},{rank:5,title:'Avengers: Doomsday',year:2026,imdb_id:'tt21357150',score:75,url:'https://w2tch.com/movies/avengers-doomsday/'},{rank:6,title:"It's a Wonderful Life",year:1946,imdb_id:'tt0038650',score:72,url:'https://w2tch.com/movies/its-a-wonderful-life/'},...Array.from({length:94},(_,i)=>({rank:i+7,title:'Fixture chart '+(i+7),year:2026,score:20,url:'https://w2tch.com/movies/fixture-chart-'+(i+7)+'/'}))],shows:[{rank:1,title:'Fixture Show',year:2026,imdb_id:'tt0000001',score:77,url:'https://w2tch.com/shows/fixture-show/'},{rank:2,title:'Fixture Show 2',year:2024,imdb_id:'tt0000002',score:44}]}});
    if((url.hostname==='raw.githubusercontent.com'||url.origin===origin)&&url.pathname.endsWith('/trending-tvmaze-artwork.json'))return route.fulfill({json:{source:'TVmaze',artwork:{tt0000001:{imdb_id:'tt0000001',title:'Fixture Show',year:2026,url:'https://static.tvmaze.com/uploads/images/medium_portrait/1/1.jpg',source_url:'https://www.tvmaze.com/shows/1234/fixture-show',source_id:1234},tt0000002:{imdb_id:'tt0000002',title:'Fixture Show 2',year:1990,url:'https://static.tvmaze.com/uploads/images/medium_portrait/2/2.jpg',source_url:'https://www.tvmaze.com/shows/4321/wrong-show',source_id:4321}}}});
    if(url.hostname==='static.tvmaze.com'||url.hostname==='thumb.wikimedia.org')return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="200" height="300"><rect width="200" height="300" fill="#36557d"/></svg>'});
    if(url.hostname==='api.dailymotion.com'&&url.pathname==='/videos'){
     const ids=(url.searchParams.get('ids')||'').split(',');
     return route.fulfill({json:{list:ids.slice().reverse().map(id=>({id,title:'Trend video '+id,explicit:false,verified:true,language:'en',duration:42,channel:id.endsWith('0')?'sport':'fun','owner.screenname':'Fixture creator',thumbnail_480_url:'https://s1.dmcdn.net/v/fixture/x480'}))}});
    }
    if(url.origin===origin&&url.pathname==='/data/legal-library.json')return route.fulfill({json:{items:[{id:'fixture-movie',title:'Fixture Movie',kind:'movie',year:1932,language:'en',genres:['Comedy'],durationSeconds:20,status:'verified',playback:{url:origin+'/fixture.webm'},rights:{source:origin+'/fixture-info',basis:'fixture test media'}},{id:'fixture-spanish',title:'Fixture Spanish Movie',kind:'movie',year:2001,language:'es',genres:['Drama','Family'],rating:'PG-13',ratingSource:'https://example.test/ratings/spanish',durationSeconds:7200,status:'verified',playback:{url:origin+'/fixture.webm'},rights:{source:origin+'/fixture-info',basis:'fixture test media'}},{id:'fixture-french',title:'Fixture French Movie',kind:'movie',language:'fr',genres:['Family'],rating:'TV-Y7',ratingSource:'https://example.test/ratings/french',durationSeconds:20,status:'verified',playback:{url:origin+'/fixture.webm'},rights:{source:origin+'/fixture-info',basis:'fixture test media'}},{id:'fixture-silent',title:'Fixture Silent Movie',kind:'movie',language:'zxx',description:'No dialogue',durationSeconds:20,status:'verified',playback:{url:origin+'/fixture.webm'},rights:{source:origin+'/fixture-info',basis:'fixture test media'}},{id:'fixture-unknown',title:'Fixture Unknown Movie',kind:'movie',genres:['Family'],durationSeconds:20,status:'verified',playback:{url:origin+'/fixture.webm'},rights:{source:origin+'/fixture-info',basis:'fixture test media'}}]}});
    if(url.origin===origin&&url.pathname==='/fixture.webm'){
      const data=Buffer.from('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','base64'),range=route.request().headers()['range'];
      if(range){const m=range.match(/^bytes=(\d+)-(\d*)$/);if(m){const start=Number(m[1]),end=m[2]?Math.min(data.length-1,Number(m[2])):data.length-1;return route.fulfill({status:206,headers:{'Content-Type':'video/webm','Accept-Ranges':'bytes','Content-Range':'bytes '+start+'-'+end+'/'+data.length,'Content-Length':String(end-start+1)},body:data.subarray(start,end+1)})}}
      return route.fulfill({status:200,headers:{'Content-Type':'video/webm','Accept-Ranges':'bytes','Content-Length':String(data.length)},body:data})
    }
    if(url.origin===origin&&url.pathname==='/data/tv-guide.json'){
     const now=Date.now(),p={title:'Fixture News Now',start:new Date(now-60*60*1000).toISOString(),end:new Date(now+60*60*1000).toISOString()},next={title:'Fixture News Next',start:p.end,end:new Date(now+120*60*1000).toISOString()};
     return route.fulfill({json:{updated:new Date(now).toISOString(),channels:{'CNN.us':[p,next],'ABC.us':[p,next]}}});
    }
    if(url.origin===origin)return route.continue();
    if(url.hostname==='upload.wikimedia.org'&&url.pathname.includes('Charade_1963'))return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="100" height="150"><rect width="100" height="150" fill="#283446"/></svg>'});
    if(url.hostname==='iptv-org.github.io'){
     const file=url.pathname.split('/').pop();let data=[];
     if(file==='channels.json')data=[
       {id:'CNN.us',name:'CNN',country:'US',categories:['news'],is_nsfw:false,closed:null},
       {id:'Local.us',name:'Local News',country:'US',categories:['news']},
       {id:'ABC.us',name:'ABC News Live',country:'US',categories:['news']},
       {id:'ABC1.us',name:'ABC News Live 1',country:'US',categories:['news']},
       {id:'ABC2.us',name:'ABC News Live 2',country:'US',categories:['news']},
       {id:'Spanish.us',name:'Noticias Español',country:'US',categories:['news']},
       {id:'BBC.uk',name:'BBC',country:'GB',categories:['news']},
       {id:'Mexico.mx',name:'Mexico TV',country:'MX',categories:['news']},{id:'Denied.us',name:'Denied channel fixture',country:'US',categories:['news']}];
     if(file==='streams.json')data=['CNN.us','Local.us','ABC.us','ABC1.us','ABC2.us','Spanish.us','BBC.uk','Mexico.mx','Denied.us'].map(channel=>({channel,url:'https://fixture.invalid/'+channel+'.m3u8'}));
     if(file==='countries.json')data=[{code:'US',name:'United States'},{code:'GB',name:'United Kingdom'},{code:'MX',name:'Mexico'}];
     if(file==='feeds.json')data=[{channel:'CNN.us',languages:['eng']},{channel:'Spanish.us',languages:['spa']},{channel:'BBC.uk',languages:['eng']},{channel:'Mexico.mx',languages:['spa']}];
     return route.fulfill({json:data});
    }
    return route.abort();
   });
   await page.addInitScript(()=>{if(!localStorage.getItem('flicktown-display-v2'))localStorage.setItem('sully-appearance-theme','halloween')});
   await page.goto(origin,{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>typeof sullyRightsData!=='undefined'&&sullyRightsData.direct.length>0&&channels.length>0);
   assert.deepEqual(await page.evaluate(()=>['2016','fun','Nosferatu','Apollo 17','El niño','The  Amazing   Spider-Man'].map(sullySearchNormalize)),['2016','fun','nosferatu','apollo 17','el nino','amazing spider man'],'Search normalization preserves letters, numbers, and accents correctly');
   assert(!await page.evaluate(()=>channels.some(c=>c.id==='Denied.us')),'Unapproved live stream excluded');
   await page.evaluate(async()=>{watchChannel({id:'Denied.us',name:'Denied channel fixture'});sullyOpenProgram({id:'fixture-denied',title:'Denied title',status:'verified',rights:{source:'https://example.test/rights'},playback:{url:location.origin+'/denied-media.webm'}});await sullyProbeStream('https://fixture.invalid/Denied.us.m3u8');await sullyKidsTestPlayback({url:'https://fixture.invalid/Denied.us.m3u8'});});
   assert.equal(deniedMediaRequests,0,'Unapproved source was never requested, including hidden preflight/decoder');
   assert.deepEqual(await page.evaluate(()=>[!!sullySourceGrant('live','CNN.us','https://fixture.invalid/CNN.us.m3u8'),!!sullySourceGrant('live','CNN.us','https://fixture.invalid/CNN.us.m3u8','record'),!!sullySourceGrant('live','CNN.us','https://fixture.invalid/CNN.us.m3u8','midroll'),!!sullySourceGrant('live','CNN.us','https://fixture.invalid/Denied.us.m3u8'),!!sullyExternalChannel('OfficialFixture.us')]),[true,false,false,false,true],'Separate explicit scoped playback/record/ad permissions and exact URL');
   await page.evaluate(()=>sullyGuideProgramDetails({id:'Denied.us',name:'Denied channel fixture'},{title:'Guide-only fixture',start:new Date(Date.now()-1000).toISOString(),end:new Date(Date.now()+60000).toISOString()}));
   const pendingGuide=page.getByRole('dialog',{name:'Program details'});assert(await pendingGuide.getByRole('button',{name:'Guide only / watch link pending'}).isDisabled());await pendingGuide.getByRole('button',{name:/Close/}).click();
   await page.evaluate(async()=>{await database("readwrite",s=>s.put({id:123,title:"Legacy local fixture",date:"test",blob:new Blob(["synthetic inventory bytes"],{type:"application/octet-stream"})}));sullyCategory("🔴 My Recordings")});
   const legacy=page.locator('.recording').filter({hasText:'Legacy local fixture'});await legacy.waitFor();assert(await legacy.getByText('Held for rights review · saved file untouched.').isVisible());assert.equal(await legacy.getByRole('button',{name:/Play|Download|Delete/}).count(),0,'Prior recording inventory retained without playback/export/delete controls');
   assert.equal(await page.evaluate(async()=> (await database("readonly",s=>s.get(123))).blob.size),25,'Original fixture bytes retained');await page.locator('#sullyHome').click();
   assert.equal(await page.evaluate(()=>document.body.dataset.sullyTheme),'classic','Existing wallpaper users should enter cinema mode by default');
   assert.match(await page.evaluate(()=>getComputedStyle(document.body).backgroundImage),/flicktown-midnight\.webp/,'Cinema mode loads the original atmospheric background');
   assert.equal(await page.evaluate(()=>localStorage.getItem('flicktown-previous-wallpaper')),'halloween','Preserve previous wallpaper preference');
   await page.waitForFunction(()=>typeof channels!=='undefined'&&channels.length===8);
   assert(await page.getByRole('heading',{name:'His Girl Friday'}).isVisible(),'Home must feature a real movie on first visit');
   const movieShelf=page.getByRole('region',{name:'Free movies — scroll horizontally',exact:true});await movieShelf.waitFor();
   assert.match(await movieShelf.locator('.sullyCinematicProgram').first().innerText(),/The Magnificent Seven \(2016\)/,'Home sorts measured popularity first, skipping The Hunger Games because Tubi is not offering it on demand');
   const comedyShelf=page.getByRole('region',{name:'Comedy — scroll horizontally',exact:true});await comedyShelf.waitFor();
   assert.match(await comedyShelf.locator('.sullyCinematicProgram').first().innerText(),/Charade/,'Genre shelf uses the same popularity order');
   const illustrated=movieShelf.getByRole('link',{name:/Open The Magnificent Seven \(2016\) on Tubi/});await illustrated.waitFor();
   assert.equal(await illustrated.getAttribute('data-cover-kind'),'illustration','Recent films without verified poster rights use original editorial art');
   assert.match(await illustrated.evaluate(el=>getComputedStyle(el,'::before').backgroundImage),/flicktown-illustrations-20261223\.webp/,'Actual editorial image asset is used');
   assert.match(await illustrated.innerText(),/Illustrative art/i,'Original cover is visibly distinguished from official poster');
   const classic=movieShelf.getByRole('button',{name:'Details about Charade',exact:true});await classic.click();const artworkDialog=page.getByRole('dialog',{name:'Title details'});assert(await artworkDialog.getByRole('link',{name:'Image provenance'}).isVisible());assert.match(await artworkDialog.getByRole('link',{name:'Image provenance'}).getAttribute('href'),/commons\.wikimedia\.org\/wiki\/File/);await artworkDialog.getByRole('button',{name:/Close/i}).click();
   assert(await page.locator('#sullyLive').isVisible(),'Live TV must stay visible in the primary navigation');
   assert.equal(await page.locator('#content .sullyShelf-live').count(),0,'Live stations belong on dedicated Live TV page, not movie home');
   assert(await page.locator('.flicktownLiveBonus').evaluate(e=>document.querySelector('.sullyHomePrograms').compareDocumentPosition(e)&Node.DOCUMENT_POSITION_FOLLOWING),'Live bonus follows movie shelves');
   assert.equal(await page.locator('header .logo').getByText(/Luna on the Streets/i).count(),0,'Keep Luna out of the main service brand');
   const promo=page.getByRole('region',{name:'Promotions from SofaHead'});await promo.waitFor();
   assert.equal(await promo.getByRole('link').count(),3);
   assert.equal(await promo.getByRole('link',{name:'Watch the full Good Day Sacramento interview on CBS'}).getAttribute('href'),'https://www.cbsnews.com/gooddaysacramento/video/we-meet-luna-the-frenchie-the-inspiration-behind-the-book-luna-on-the-streets/');
   assert.equal(await promo.getByRole('link',{name:/Luna on the Streets/}).getAttribute('href'),'https://www.youtube.com/@mblackketter');
   assert.equal(await promo.getByRole('link',{name:/Old Sac Shirts/}).getAttribute('href'),'https://linktr.ee/oldsacshirtsandgifts');
   assert.equal(await promo.locator('iframe,video').count(),0,'No forced or hidden YouTube playback');
   assert.equal(await page.locator('header .logo').getAttribute('aria-label'),'SofaHead','New brand on header');
   const lunaHeader=page.getByRole('link',{name:'YouTube · Luna on the Streets',exact:true});await lunaHeader.waitFor();assert.equal((await lunaHeader.innerText()).replace(/\s+/g,' ').trim(),'YouTube · Luna on the Streets');assert.equal(await lunaHeader.getAttribute('href'),'https://www.youtube.com/@mblackketter');assert.equal(await lunaHeader.getAttribute('target'),'_blank');assert.match(await lunaHeader.getAttribute('rel'),/noopener noreferrer/);
   async function assertHeaderLuna(){const layout=await page.evaluate(()=>{const selectors=['header .logo','#flicktownGuideLaunch','#flicktownLunaLink','#sullySearchToggle','#sullyNavigationDock'],nodes=selectors.map(s=>document.querySelector(s)),rs=nodes.map(el=>el.getBoundingClientRect()),a=rs[2];return {viewport:innerWidth,boxes:rs.map(r=>[r.x,r.y,r.width,r.height]),overlap:rs.some((r,i)=>rs.some((q,j)=>i<j&&r.left<q.right-1&&r.right>q.left+1&&r.top<q.bottom-1&&r.bottom>q.top+1)),within:a.left>=0&&a.right<=innerWidth&&a.height>=44&&nodes[2].scrollWidth<=nodes[2].clientWidth+1&&[...nodes[2].querySelectorAll('span')].every(e=>{const r=e.getBoundingClientRect();return r.left>=a.left&&r.right<=a.right&&r.top>=a.top&&r.bottom<=a.bottom}),hit:document.elementFromPoint(a.x+a.width/2,a.y+a.height/2)?.closest('a')===nodes[2],overflow:document.documentElement.scrollWidth>innerWidth}});assert(!layout.overlap&&layout.within&&layout.hit&&!layout.overflow,'Luna link/header must remain accessible: '+JSON.stringify(layout))}
   await assertHeaderLuna();
   const lunaColor=await lunaHeader.evaluate(e=>{const rgb=x=>x.match(/[\d.]+/g).map(Number).slice(0,3);const lum=c=>rgb(c).map(v=>{const a=v/255;return a<=.04045?a/12.92:((a+.055)/1.055)**2.4}).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);const platform=getComputedStyle(e.querySelector('.flicktownLunaPlatform')).color,name=getComputedStyle(e.querySelector('.flicktownLunaName')).color,bg=getComputedStyle(e).backgroundColor;return {platform,name,contrast:(Math.max(lum(platform),lum(bg))+.05)/(Math.min(lum(platform),lum(bg))+.05)}});
   assert.equal(lunaColor.platform,'rgb(255, 92, 92)');assert.equal(lunaColor.name,'rgb(255, 241, 237)');assert(lunaColor.contrast>=4.5,'YouTube red must meet normal text contrast: '+JSON.stringify(lunaColor));
   await page.context().route('https://www.youtube.com/@mblackketter',r=>r.fulfill({contentType:'text/html',body:'<title>Fixture Luna channel</title>'}));const lunaPopupPromise=page.waitForEvent('popup');await lunaHeader.click();const lunaPopup=await lunaPopupPromise;await lunaPopup.waitForURL('https://www.youtube.com/@mblackketter');await lunaPopup.close();
   if(width===1920){for(const w of [1440,1900]){await page.setViewportSize({width:w,height:900});await page.waitForTimeout(80);await assertHeaderLuna()}await page.setViewportSize({width:1920,height:900});await page.waitForTimeout(80)}
   const marquee=page.locator('header .logo .sofaheadWordmark');await marquee.waitFor();assert.equal(await marquee.getAttribute('alt'),'SofaHead');assert(await marquee.evaluate(e=>e.complete&&e.naturalWidth>0&&e.getBoundingClientRect().width>=80),'Approved wordmark is actually loaded and legible');const mascot=page.locator('header .logo .sofaheadMascot');assert(await mascot.evaluate(e=>e.complete&&e.naturalWidth>0&&e.getBoundingClientRect().width>=28),'Approved mascot is actually loaded');
   assert.match(await page.locator('.sullySectionTitle h2').first().evaluate(e=>getComputedStyle(e).fontFamily),/Georgia/,'Movie shelf typography uses the cinema display face');
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Marquee typography fits the home viewport');
   const chartPaint=await page.locator('.flicktownHomeChartStrip .flicktownChartChoice').evaluateAll(all=>all.map(e=>getComputedStyle(e).backgroundImage));
   assert.equal(chartPaint.length,3);assert.equal(new Set(chartPaint).size,3,'Each chart has distinct cinematic color treatment');assert(chartPaint.every(p=>p.includes('radial-gradient')));
   const badges=await page.locator('.flicktownHomeChartStrip .flicktownChartChoice').evaluateAll(all=>all.map(e=>{const label=e.querySelector('strong'),badge=e.querySelector('.flicktownChartRankBadge'),num=badge.querySelector('b'),a=label.getBoundingClientRect(),b=badge.getBoundingClientRect(),r=e.getBoundingClientRect();return {name:e.getAttribute('aria-label'),rank:num.textContent,side:b.left>=a.right-1,inside:b.right<=r.right+1&&a.left>=r.left-1,big:parseFloat(getComputedStyle(num).fontSize)>parseFloat(getComputedStyle(label).fontSize),watermark:getComputedStyle(e,'::after').display,hidden:badge.getAttribute('aria-hidden')}}));
   assert.deepEqual(badges.map(x=>[x.name,x.rank]),[['Top 100 videos','100'],['Top 50 movies','50'],['Top 50 shows','50']]);assert(badges.every(x=>x.side&&x.inside&&x.big&&x.watermark==='none'&&x.hidden==='true'),JSON.stringify(badges));
   await page.screenshot({path:'navigation-marquee-'+width+'.png'});
   await page.locator('.flicktownHomeChartStrip').screenshot({path:'navigation-cinematic-charts-'+width+'.png'});
   assert(await page.locator('#sullyTop100').isVisible(),'Top 100 is always visible in primary navigation');
   const spotlight=await page.locator('#sullyTop100').evaluate(el=>({width:el.getBoundingClientRect().width,neighbor:el.previousElementSibling.getBoundingClientRect().width,shadow:getComputedStyle(el).boxShadow,background:getComputedStyle(el).backgroundImage,animation:getComputedStyle(el).animationName}));
   assert(spotlight.width>spotlight.neighbor*1.16&&spotlight.shadow!=='none'&&spotlight.background.includes('gradient')&&spotlight.animation==='none','Top 100 has wider static glow, no flashing: '+JSON.stringify(spotlight));
   assert.equal(await page.locator('.sullyFeaturedHero .sullyCleanActions').evaluate(e=>e.firstElementChild.textContent),'🔥 Top 100 Today','Top 100 is the first hero action');
   await page.locator('#sullyTop100').click();
   assert.equal(await page.locator('#sullyTop100').getAttribute('aria-current'),'page');
   const trending=page.getByRole('region',{name:'Trending video library',exact:true});
   await page.getByRole('heading',{name:'Trending now',exact:true}).waitFor();
   await trending.getByRole('link',{name:'Watch Trend video xtest000 on Dailymotion'}).waitFor();
   assert.equal(await trending.locator('.flicktownTrendCard').count(),100,'Top 100 ranked video links populated');
   assert.equal(await trending.locator('.flicktownTrendCard').first().getAttribute('href'),'https://www.dailymotion.com/video/xtest000','Provider metadata response ordering must not change archived ranking');
   assert.equal(await trending.locator('iframe,video,audio').count(),0,'No copied, embedded or autoplaying media');
   await trending.getByRole('combobox',{name:'Trending category'}).selectOption('sport');
   assert.equal(await trending.locator('.flicktownTrendCard').count(),10);
   await trending.getByRole('combobox',{name:'Trending category'}).selectOption('all');
   await trending.getByRole('searchbox',{name:'Search trending videos'}).fill('xtest099');
   assert.equal(await trending.locator('.flicktownTrendCard').count(),1);
   await trending.getByRole('searchbox',{name:'Search trending videos'}).fill('');
   const archived=trending.getByRole('combobox',{name:'On this day — archived ranking'});
   await archived.selectOption(trendOld);
   await page.waitForFunction(()=>document.querySelectorAll('.flicktownTrendCard').length===2&&document.querySelector('.flicktownTrendCard')?.getAttribute('href')?.endsWith('xtest002'));
   assert.equal(await trending.locator('.flicktownTrendCard').count(),2,'Historical chart retrieved by date');
   assert.equal(await trending.locator('.flicktownTrendCard').first().getAttribute('href'),'https://www.dailymotion.com/video/xtest002');
   await archived.selectOption('latest');
   await trending.getByRole('link',{name:'Watch Trend video xtest099 on Dailymotion'}).waitFor();
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Trending grid fits viewport');
   const chartChoices=page.getByRole('group',{name:'Choose Top 100 chart'});
   await chartChoices.getByRole('button',{name:'Top 50 movies',exact:true}).click();
   const movieChart=page.getByRole('region',{name:'Movies popularity chart'});await movieChart.waitFor();
   await movieChart.getByText('4 of 4 ranked movies',{exact:false}).waitFor();
   assert.equal(await chartChoices.getByRole('button',{name:'Top 50 movies',exact:true}).getAttribute('aria-pressed'),'true');
   const firstRank=movieChart.locator('.flicktownPulseCard').first();assert(await firstRank.getByText('The Magnificent Seven (2016)',{exact:true}).isVisible());
   const topLink=firstRank.getByRole('link',{name:'Watch The Magnificent Seven (2016) on Tubi',exact:true});const expectedHref=await topLink.getAttribute('href');assert.match(expectedHref,/tubitv.com/);
   // Native targets on full-card controls open only stubbed pages in this test.
   await page.context().route('https://tubitv.com/**',r=>r.fulfill({contentType:'text/html',body:'<title>Fixture official provider</title>'}));
   await page.context().route('https://www.pbs.org/show/fixture-*',r=>r.fulfill({contentType:'text/html',body:'<title>Fixture show provider</title>'}));
   await page.context().route('https://commons.wikimedia.org/**',r=>r.fulfill({contentType:'text/html',body:'<title>Fixture artwork provenance</title>'}));
   async function tapCardArea(locator){await locator.scrollIntoViewIfNeeded();const r=await locator.boundingBox();assert(r);await page.mouse.click(r.x+r.width/2,r.y+r.height/2)}
   const cover=firstRank.locator('.flicktownPulseCover');const providerPopupPromise=page.waitForEvent('popup');await tapCardArea(cover);const providerPopup=await providerPopupPromise;await providerPopup.waitForURL(expectedHref);await providerPopup.close();
   const chartDetail=firstRank.getByRole('button',{name:'Catalog details for The Magnificent Seven (2016)'});await chartDetail.click();const chartDetails=page.getByRole('dialog',{name:'Title details'});await chartDetails.waitFor();assert.equal(await page.getByRole('dialog',{name:'Video player'}).count(),0);assert.equal(page.context().pages().length,1);await chartDetails.getByRole('button',{name:/Close/}).click();
   assert.equal(await movieChart.locator('.flicktownPulseCard').filter({hasText:'Upcoming Fixture'}).count(),0,'No unavailable upcoming title from old W2TCH chart');
   const direct=movieChart.locator('.flicktownPulseCard').filter({has:page.getByText('Fixture Movie',{exact:true})});const directPrimary=direct.getByRole('button',{name:'Play Fixture Movie here'});assert(await directPrimary.isVisible());
   assert.equal(await movieChart.locator('iframe,video,audio').count(),0,'No chart media before explicit click');
   await tapCardArea(direct.locator('.flicktownPulseCover'));
   const chartPlayer=page.getByRole('dialog',{name:'Video player'});await chartPlayer.waitFor();assert.equal(await chartPlayer.count(),1,'One click opens one player');await chartPlayer.getByRole('button',{name:/Close/}).click();
   await tapCardArea(direct.locator('.flicktownPulseBody>strong'));await chartPlayer.waitFor();assert.equal(await chartPlayer.count(),1);await chartPlayer.getByRole('button',{name:/Close/}).click();
   await directPrimary.focus();await directPrimary.press('Enter');await chartPlayer.waitFor();await chartPlayer.getByRole('button',{name:/Close/}).click();
   const provenance=movieChart.getByRole('link',{name:'Historic poster provenance for Charade'});
   await provenance.waitFor();const provenanceHref=await provenance.getAttribute('href');const artPopupPromise=page.waitForEvent('popup');await provenance.click();const artPopup=await artPopupPromise;await artPopup.waitForURL(provenanceHref);await artPopup.close();assert.equal(await chartPlayer.count(),0);assert.equal(page.context().pages().length,1);
   assert.equal(await movieChart.locator('.flicktownPulsePrimary a,.flicktownPulsePrimary button,a .flicktownPulsePrimary,button .flicktownPulsePrimary').count(),0,'No nested interactive controls');
   assert.equal(await movieChart.locator('.flicktownPulseCard').filter({hasText:'Murder Mystery'}).count(),0,'Paid title never enters chart');
   assert.equal(await movieChart.locator('.flicktownPulseCover[data-art-kind="catalog-illustration"]').count()>=1,true,'Reuse editorial cover art for free titles');
   assert(await movieChart.getByText(/This is not audience or streaming data/).isVisible());assert.equal(await movieChart.locator('iframe,video,audio').count(),0);
   await movieChart.getByRole('searchbox',{name:'Search popular movies'}).fill('Upcoming');assert.equal(await movieChart.locator('.flicktownPulseCard').count(),0);
   await chartChoices.getByRole('button',{name:'Top 50 shows',exact:true}).click();
   const showChart=page.getByRole('region',{name:'TV shows popularity chart'});await showChart.getByText('2 of 2 ranked tv shows',{exact:false}).waitFor();
   const showCard=showChart.locator('.flicktownPulseCard').first();assert(await showCard.getByText('Fixture Free Show',{exact:true}).isVisible());
   const showPopupPromise=page.waitForEvent('popup');await tapCardArea(showCard.locator('.flicktownPulseBody>strong'));const showPopup=await showPopupPromise;await showPopup.waitForURL('https://www.pbs.org/show/fixture-a');await showPopup.close();assert.equal(page.context().pages().length,1);
   assert.equal(await showChart.locator('.flicktownPulseCard').filter({hasText:/Fixture Paid Show|Fixture Unsafe Show/}).count(),0);
   assert.equal(await showChart.locator('iframe,video,audio').count(),0);
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Chart grid fits viewport');
   await page.locator('#sullyHome').click();
   const homeChart=page.getByRole('region',{name:'Top 100 charts'});await homeChart.getByRole('button',{name:'Top 50 movies',exact:true}).click();await movieChart.getByText('4 of 4 ranked movies',{exact:false}).waitFor();
   await chartChoices.getByRole('button',{name:'Top 100 videos',exact:true}).click();await trending.getByRole('link',{name:'Watch Trend video xtest099 on Dailymotion'}).waitFor();
   await page.locator('#sullyHome').click();
   const docShelf=page.getByRole('region',{name:'Documentaries — scroll horizontally',exact:true});await docShelf.waitFor();
   assert.equal(await docShelf.locator('.sullyCinematicProgram').count(),24,'Home includes the full first page of English documentary titles and documentary episodes');
   assert.equal(await docShelf.getByRole('link',{name:/Open Planetary Defenders on NASA/}).getAttribute('href'),'https://plus.nasa.gov/video/planetary-defenders/');
   assert.equal(await docShelf.getByRole('link',{name:/Open In the Age of AI on PBS FRONTLINE/}).getAttribute('href'),'https://www.pbs.org/wgbh/frontline/documentary/in-the-age-of-ai/');
   assert.equal(await docShelf.getByRole('link',{name:/Open Our Alien Earth: Iceland on NASA/}).count(),1);
   const movie=movieShelf.getByRole('button',{name:'Watch Fixture Movie',exact:true});
   await movie.waitFor();await movie.click();
   const player=page.getByRole('dialog',{name:'Video player'});await player.locator('video').waitFor();
   await page.waitForFunction(()=>document.querySelector('[aria-label="Video player"] video')?.readyState>=1);
   await page.waitForFunction(()=>{const v=document.querySelector('[aria-label="Video player"] video');return v?.readyState>=2&&v.seekable.length&&v.seekable.end(v.seekable.length-1)>8});
   await player.locator('video').evaluate(v=>{v.pause();v.currentTime=8});
   await page.waitForFunction(()=>document.querySelector('[aria-label="Video player"] video')?.currentTime>=7.5);
   await player.getByRole('button',{name:/Close/}).click();
   await page.getByRole('heading',{name:'Continue watching',exact:true}).waitFor();
   await page.locator('.sullyHomeShelf').filter({has:page.getByRole('heading',{name:'Continue watching',exact:true})}).getByRole('button',{name:'Resume Fixture Movie'}).click();
   await page.waitForFunction(()=>document.querySelector('[aria-label="Video player"] video')?.currentTime>=7.5);
   await player.getByRole('button',{name:'Save to My List: Fixture Movie'}).click();
   await player.getByRole('button',{name:/Close/}).click();
   await page.locator('#sullySaved').click();
   await page.getByRole('heading',{name:'Saved movies & shows'}).waitFor();
   await page.getByRole('button',{name:'Remove from My List: Fixture Movie'}).click();
   await page.locator('#sullyHome').click();
   if(!await page.locator('#search').isVisible())await page.locator('#sullySearchToggle').click();await page.locator('#search').fill('Fixture News');await page.locator('#sullySearchGo').click();
   await page.getByRole('heading',{name:'On now & coming up'}).waitFor();
   assert(await page.getByText('Fixture News Now',{exact:true}).first().isVisible());
   await page.locator('#sullyHome').click();
   // Global search must not silently hide legal silent and multilingual outbound titles.
   for(const [title,href] of [['Fixture Silent Source','https://www.pbs.org/show/fixture-silent-source'],['Fixture Spanish Source','https://www.pbs.org/show/fixture-spanish-source']]){
     if(!await page.locator('#search').isVisible())await page.locator('#sullySearchToggle').click();await page.locator('#search').fill(title);await page.locator('#sullySearchGo').click();
     const result=page.getByRole('link',{name:'Open '+title+' on Fixture source',exact:true});await result.waitFor();
     assert.equal(await result.getAttribute('href'),href);assert.equal(await result.getAttribute('target'),'_blank');
     assert.equal(await page.locator('#content video,#content iframe').count(),0,'Provider result stays outbound only');
     await page.locator('#sullyHome').click();
   }
   if(!await page.locator('#search').isVisible())await page.locator('#sullySearchToggle').click();await page.locator('#search').fill('2016');await page.locator('#sullySearchGo').click();
   const yearSearch=page.getByRole('link',{name:'Open The Magnificent Seven (2016) on Tubi',exact:true});await yearSearch.waitFor();
   assert.equal(await yearSearch.getAttribute('target'),'_blank');
   await page.locator('#sullyHome').click();
   if(!await page.locator('#search').isVisible())await page.locator('#sullySearchToggle').click();await page.locator('#search').fill('Fixture Unsafe Show');await page.locator('#sullySearchGo').click();
   // Fuzzy matching may legitimately return other safe titles. Wait until the catalog finishes, then test the unsafe title itself.
   await page.locator('#content p.muted').filter({hasText:/^(?:\d+ matching results?|No matching results in this view\.)/}).waitFor();
   assert.equal(await page.getByRole('link',{name:'Open Fixture Unsafe Show on Official provider',exact:true}).count(),0,'Unsafe title excluded');
   assert.equal(await page.locator('#content a[href^="javascript:"]').count(),0,'Unsafe provider URLs excluded');
   await page.locator('#sullyHome').click();

   assert.equal(await page.getByRole('link',{name:'▶ Watch free on Tubi'}).getAttribute('href'),'https://tubitv.com/movies/100024092/his-girl-friday');
   await page.getByRole('button',{name:'ⓘ Details',exact:true}).first().click();
   assert(await page.getByRole('dialog',{name:'Title details'}).isVisible());
   await page.getByRole('dialog',{name:'Title details'}).getByRole('button',{name:/Close/}).click();
   await page.locator('#sullyLive').click();
   const grouped=page.getByRole('region',{name:'Local news — scroll horizontally',exact:true}).locator('.sullyPolishedChannel[data-feed-count="3"]');
   assert.equal(await grouped.count(),1,'ABC variants should occupy only one tile');
   const details=grouped.getByRole('button',{name:'Information about ABC News Live'});
   await details.focus();await details.click();
   const groupDialog=page.getByRole('dialog',{name:'Channel information'});
   assert.equal(await groupDialog.getByRole('button',{name:/Watch feed ABC News Live/}).count(),3,'Every original feed remains available');
   await groupDialog.getByRole('button',{name:/Close/}).click();

   assert.match(await page.title(),/^SofaHead/);
   const firstChannel=page.locator('.sullyRoomChannelRail .sullyPolishedChannel').first();
   await firstChannel.waitFor();
   const channelPaint=await page.locator('.sullyRoomChannelRail .sullyPolishedChannel .sullyChannelArtwork').evaluateAll(all=>all.slice(0,12).map(e=>getComputedStyle(e).backgroundImage));
   assert(channelPaint.length>=2&&new Set(channelPaint).size>=2,'Live channels use colored cinema gradients rather than identical grey tiles');
   assert(channelPaint.every(p=>p.includes('radial-gradient')),'All sampled channel tiles have a spotlight');
   assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Cinema live tiles fit viewport');
   await page.screenshot({path:'navigation-cinematic-live-'+width+'.png'});
   assert.equal(await firstChannel.locator('.info small').count(),0,'Redundant channel metadata belongs in details');
   assert.equal(await firstChannel.locator('.sullyChannelBrand').evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)','Logo sits on one artwork surface rather than a nested box');
   assert(await firstChannel.evaluate(el=>{const before=getComputedStyle(el,'::before'),style=getComputedStyle(el);return (before.content==='none'||before.display==='none')&&style.borderTopWidth==='0px'}),'No old decorative frame or perimeter border around channel card');
   assert.equal(await firstChannel.locator('.watch.sullyChannelPlay').count(),1,'Artwork is the main play control');
   const detail=firstChannel.getByRole('button',{name:/Information about/});
   await detail.focus();
   await detail.click();
   const dialog=page.getByRole('dialog',{name:'Channel information'});
   assert(await dialog.isVisible());
   await dialog.getByRole('button',{name:/Close/}).click();
   const favorite=firstChannel.getByRole('button',{name:/Add to My List/});
   await favorite.focus();await favorite.click();
   const remove=firstChannel.getByRole('button',{name:/Remove from My List/});
   await remove.focus();await remove.click();

   assert.equal(await page.locator('header').evaluate(el=>getComputedStyle(el,'::before').display),'none','No oversized header artwork');
   assert((await page.locator('link[rel=apple-touch-icon]').getAttribute('href')).includes('sully-brand'));

   // Regression: personal room IDs stay internal; curated titles are relevant, free and visual.
   await page.evaluate(()=>sullyCategory(tabs.find(t=>t.includes("Nicol's Station"))));
   await page.getByRole('heading',{name:'Lifestyle & Reality',exact:true}).waitFor();
   const roomTitles=page.locator('.flicktownRoomTitles');
   await roomTitles.getByRole('heading',{name:'Watch on demand',exact:true}).waitFor();
   await roomTitles.getByRole('region',{name:'Movies — scroll horizontally',exact:true}).waitFor();
   assert.equal(await page.locator('#content').getByText(/Nicol's/).count(),0,'No personal names in public category');
   assert.equal(await page.locator('#content .sullyMovieDiscovery,#content .sullyLegalLibrary,#content .sullyProgramButton').count(),0,'No duplicate legacy button catalog');
   assert.equal(await roomTitles.getByText(/Our Alien Earth|Cosmic Dawn|Sweet Magnolias|Dutton Ranch|Fixture Movie/).count(),0,'Unrelated and paid titles never enter Lifestyle recommendations');
   assert(await roomTitles.getByRole('link',{name:/Open His Girl Friday on Tubi/}).count()===1);
   assert(await roomTitles.getByRole('link',{name:/Open The Magnificent Seven/}).count()>=1);
   await roomTitles.getByRole('button',{name:'See all',exact:true}).first().click();
   assert.equal(await roomTitles.locator('.flicktownRoomExpanded').count(),1);
   // Finishing a background live-channel preflight must not collapse this browse shelf.
   await page.evaluate(()=>sullyPreflightVisible());assert.equal(await roomTitles.locator('.flicktownRoomExpanded').count(),1);
   await roomTitles.getByRole('button',{name:'Show less',exact:true}).first().click();
   assert.equal(await roomTitles.locator('.flicktownRoomExpanded').count(),0);
   await page.getByRole('button',{name:'Ranch & Western',exact:true}).click();
   await roomTitles.getByRole('heading',{name:'Ranch & Western to watch',exact:true}).waitFor();
   assert.equal(await roomTitles.getByRole('link',{name:/Open His Girl Friday/}).count(),0);
   assert(await roomTitles.getByRole('link',{name:/Open The Magnificent Seven/}).count()>=1);
   await page.locator('#sullyHome').click();
   for(const theme of ['classic','space','christmas']){
    await page.evaluate(theme=>sullyApplyTheme(theme),theme);
    for(const position of ['top','bottom']){
     await page.evaluate(position=>scrollTo(0,position==='top'?0:document.documentElement.scrollHeight),position);
     await page.waitForTimeout(80);
     const layout=await page.locator('#sullyNavigationDock').evaluate(dock=>{
      const rect=dock.getBoundingClientRect(),buttons=[...dock.querySelectorAll('button')],boxes=buttons.map(b=>b.getBoundingClientRect());
      const logo=document.querySelector('header .logo').getBoundingClientRect(),search=document.getElementById('sullySearchToggle').getBoundingClientRect();
      return {fixed:getComputedStyle(dock).position,top:rect.top,bottom:rect.bottom,height:rect.height,viewport:innerHeight,desktopClear:rect.left>=logo.right&&rect.right<=search.left,
       hits:buttons.every((b,i)=>{const r=boxes[i];return r.height>=44&&document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')===b}),
       overlap:boxes.some((a,i)=>boxes.some((b,j)=>i<j&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top)),
       overflow:document.documentElement.scrollWidth>innerWidth,
       reserved:parseFloat(getComputedStyle(document.body).paddingBottom)>=rect.height};
     });
     assert.equal(layout.fixed,'fixed');if(width>=1440){assert(layout.top>=0&&layout.top<20&&layout.desktopClear,JSON.stringify(layout))}else assert(Math.abs(layout.bottom-layout.viewport)<1,JSON.stringify(layout));
     if(layout.overflow){console.log('OVERFLOW',width,theme,await page.evaluate(()=>[...document.querySelectorAll('body *')].filter(el=>{const r=el.getBoundingClientRect();return r.width&&r.right>innerWidth+1}).map(el=>({tag:el.tagName,id:el.id,cls:el.className,left:el.getBoundingClientRect().left,right:el.getBoundingClientRect().right})).slice(0,20)));await page.screenshot({path:'navigation-'+width+'.png',fullPage:true})}
     assert(layout.hits,JSON.stringify(layout));assert(!layout.overlap);assert(!layout.overflow);assert(layout.reserved);
    }
    const categoryTrigger=page.getByRole('button',{name:'Categories',exact:true});await categoryTrigger.click();
    assert.equal(await categoryTrigger.getAttribute('aria-expanded'),'true');
    const dropdown=page.getByRole('region',{name:'Categories and tools'});await dropdown.waitFor();
    assert(await dropdown.getByRole('button',{name:'All movies',exact:true}).evaluate(el=>el===document.activeElement),'First category receives focus');
    const menu=await dropdown.boundingBox(),dock=await page.locator('#sullyNavigationDock').boundingBox(),triggerBox=await categoryTrigger.boundingBox();
    if(width>=1440){assert(menu.y>=dock.y+dock.height&&menu.y+menu.height<=900,'Desktop Categories menu must stay below top navigation');assert(Math.abs(menu.x+menu.width-triggerBox.x-triggerBox.width)<=3,'Desktop dropdown is anchored to Categories, not right edge')}else assert(menu.y>=0&&menu.y+menu.height<=dock.y,'Mobile category menu must stay above navigation');
    await page.keyboard.press('Escape');assert.equal(await dropdown.isVisible(),false);assert.equal(await categoryTrigger.getAttribute('aria-expanded'),'false');assert(await categoryTrigger.evaluate(el=>el===document.activeElement),'Escape restores trigger focus');
    await categoryTrigger.click();await page.locator('#sullySearchToggle').click();await page.locator('#search').waitFor({state:'visible'});await page.locator('#search').click();assert.equal(await dropdown.isVisible(),false,'Opening search closes category dropdown');
    assert.equal(await page.locator('#search').evaluate(el=>el===document.activeElement),true);
    if(theme==='classic'){
     // Explicit dropdown navigation clears unrelated filters and opens actual catalog slices.
     await page.evaluate(()=>{sullyDemandGenre='comedy';sullyDemandYear='1932';sullyDemandRuntime='short';sullyDemandAccess='direct';sullyDemandLanguage='es';sullyFamilyAge='0-3';sullyDemandLimit=72});
     await categoryTrigger.click();assert(await dropdown.getByRole('button',{name:'Westerns',exact:true}).isVisible());
     await dropdown.getByRole('button',{name:'Westerns',exact:true}).click();assert.equal(await dropdown.isVisible(),false);assert.equal(await categoryTrigger.getAttribute('aria-expanded'),'false');
     await page.getByRole('link',{name:/Open The Magnificent Seven \(2016\) on Tubi/}).waitFor();assert.match(await page.locator('#content > p.muted').first().innerText(),/Westerns/);
     assert.equal(await page.getByRole('link',{name:'Open The Hunger Games on Tubi',exact:true}).count(),0);
     assert.deepEqual(await page.evaluate(()=>[sullyDemandKind,sullyDemandCollection,sullyDemandGenre,sullyDemandYear,sullyDemandRuntime,sullyDemandAccess,sullyDemandLanguage,sullyFamilyAge,sullyDemandLimit]),['movie','western','all','all','all','all','all','all',36]);
     await categoryTrigger.click();await dropdown.getByRole('button',{name:'Sci-fi & fantasy',exact:true}).click();
     await page.getByRole('button',{name:/^The Hunger Games\. Not on demand at Tubi/}).waitFor();assert.equal(await page.getByRole('link',{name:/Open The Magnificent Seven \(2016\) on Tubi/}).count(),0);assert.equal(await page.evaluate(()=>sullyDemandCollection),'scifi');
     await categoryTrigger.click();assert(await dropdown.getByRole('button',{name:'Settings',exact:true}).count()===1);assert(await dropdown.getByRole('button',{name:'🧸 Kids & Family',exact:true}).count()===1);await dropdown.getByRole('button',{name:'Close categories'}).click();
     await page.locator('#sullyHome').click();
    }
    // Use the exact registered category to preserve spelling and existing routing.
    await page.evaluate(()=>sullyCategory(tabs.find(t=>t.includes('Murder Mystery'))));
    assert.equal(await page.locator('#sullyBack').isEnabled(),true);
    await page.locator('#sullyBack').click();
    await page.locator('#sullyHome').click();
    assert.equal(await page.evaluate(()=>tab),'🏠 Home');
    await page.getByRole('button',{name:/TV Guide/}).first().click();
    assert.equal(await page.evaluate(()=>tab),'📋 TV Guide');
    await page.getByRole('heading',{name:'On now',exact:true}).waitFor();
    assert.equal(await page.locator('#status').innerText(),'','Guide should not repeat its heading');
    assert.equal(await page.locator('.sullyGuideScope').innerText(),'US & English');
    assert.equal(await page.locator('.sullyGuideMessage').isVisible(),false,'Healthy guide should not expose technical status');
    assert.equal(await page.locator('.sullyGuideResultCount').isVisible(),false,'No raw pagination counts in unfiltered guide');
    const guideSearch=page.getByRole('searchbox',{name:'Search stations'});
    assert.equal(await guideSearch.getAttribute('placeholder'),'Search channels');
    await guideSearch.fill('CNN');
    assert(await page.getByRole('button',{name:'Watch channel CNN',exact:true}).isVisible());
    assert.equal(await page.getByRole('button',{name:'Watch channel ABC',exact:true}).count(),0);
    assert.match(await page.locator('.sullyGuideResultCount').innerText(),/matching channel/);
    await guideSearch.fill('');
    await page.getByRole('button',{name:'Later',exact:true}).click();
    assert.equal(await page.getByRole('button',{name:'Now',exact:true}).getAttribute('aria-pressed'),'false');
    await page.getByRole('button',{name:'Now',exact:true}).click();
    assert.equal(await page.getByRole('button',{name:'Now',exact:true}).getAttribute('aria-pressed'),'true');
    assert(await page.locator('.sullyGuideToolbar').evaluate(e=>{const panel=e.getBoundingClientRect();return panel.right<=innerWidth&&panel.left>=0}));

    assert(await page.getByRole('button',{name:'Watch Fixture News Now on CNN'}).isVisible());
    assert.equal(await page.evaluate(()=>sullyGuideNowNext(channels.find(c=>c.id==='CNN.us')).next.title),'Fixture News Next');
    await page.locator('.sullyGuideAiring').first().click();
    assert(await page.getByRole('dialog',{name:'Program details'}).isVisible());
    await page.getByRole('dialog',{name:'Program details'}).getByRole('button',{name:/Close/}).click();
    await page.evaluate(()=>{sullySetGuideHidden('CNN.us',true);render()});
    await page.getByRole('button',{name:'Hidden',exact:true}).click();
    await page.getByRole('button',{name:'Show CNN',exact:true}).click();
    assert.equal(await page.evaluate(()=>sullyGuideHidden.has('CNN.us')),false);
    await page.getByRole('button',{name:'All channels',exact:true}).click();

    await page.getByText('Sports & local schedules',{exact:true}).click();
    await page.evaluate(()=>render());
    assert(await page.locator('details.sullySportsDetails').evaluate(e=>e.open),'Sports panel remains open through a background redraw');
    const region=page.getByLabel('Sports region',{exact:true}),team=page.getByLabel('Sports team',{exact:true});
    const cards=page.locator('.sullySportsResult');
    await region.selectOption('sacramento');await team.selectOption('all');
    assert.equal(await cards.count(),4,'All Sacramento teams must be visible');
    await team.selectOption('kings');assert.equal(await cards.count(),1);
    assert.match(await cards.innerText(),/Sacramento Kings/);
    await region.selectOption('bay');assert.equal(await team.inputValue(),'all','Region switch must clear incompatible team');
    assert.equal(await cards.count(),4);
    await team.selectOption('sharks');assert.equal(await cards.count(),1);
    assert.equal(await cards.getByRole('link',{name:/Where to watch/}).getAttribute('href'),'https://www.nhl.com/sharks/team/broadcast');
    for(const a of await page.locator('.sullySportsActions a').all()){
     assert.equal(new URL(await a.getAttribute('href')).protocol,'https:');
     assert.equal(await a.getAttribute('target'),'_blank');
     assert.match(await a.getAttribute('rel'),/noopener/);
     assert.match(await a.getAttribute('aria-label'),/San Jose Sharks/);
    }
    await region.press('Tab');assert.equal(await team.evaluate(el=>el===document.activeElement),true);
    await page.locator('#sullyHome').click();await page.getByRole('button',{name:/TV Guide/}).first().click();
    await page.getByText('Sports & local schedules',{exact:true}).click();
    assert.equal(await region.inputValue(),'bay');assert.equal(await team.inputValue(),'sharks');
    assert.equal(await cards.count(),1,'Saved selection must survive room navigation');
    const sportsLayout=await page.locator('.sullySportsDiscovery').evaluate(panel=>{
     const boxes=[...panel.querySelectorAll('select,a')].map(el=>el.getBoundingClientRect());
     return {overflow:document.documentElement.scrollWidth>innerWidth,targets:boxes.every(r=>r.height>=44&&r.left>=0&&r.right<=innerWidth)};
    });
    assert(!sportsLayout.overflow&&sportsLayout.targets,JSON.stringify(sportsLayout));

    await page.locator('#sullyHome').click();
    await page.evaluate(()=>{scrollTo(0,document.documentElement.scrollHeight)});
    if(theme==='space')await page.screenshot({path:'navigation-'+width+'.png',fullPage:true});
   }
   await page.evaluate(()=>sullyCategory("💖 Nicol's Station"));
   assert(await page.getByRole('heading',{name:'Lifestyle & Reality',exact:true}).isVisible());
   assert(await page.getByRole('button',{name:'All Lifestyle',exact:true}).isVisible());
   assert.equal(await page.getByText(/Filters match channel names and categories/).count(),0);
   assert.deepEqual(await page.evaluate(()=>[categoryMatch({name:'24 Hour Free Movies',categories:['movies']},"💖 Nicol's Station"),categoryMatch({name:'Hallmark Movies',categories:['movies']},"💖 Nicol's Station"),categoryMatch({name:'Reality TV',categories:['reality']},"💖 Nicol's Station")]),[false,true,true]);
   await page.locator('#sullyHome').click();
   const names=await page.locator('#sullyNavigationDock button').allTextContents();
   assert.equal(names.length,6);assert.match(names[2],/Top 100/,'Top 100 occupies a central primary navigation slot');
   await page.locator('#sullyLive').click();
   const us=await page.evaluate(()=>filtered().map(c=>c.id).sort());
   assert.deepEqual(us,['ABC.us','ABC1.us','ABC2.us','CNN.us','Local.us'],'Default Live must exclude non-US and Spanish channels');
   await page.getByRole('button',{name:'Foreign',exact:true}).click();
   const foreign=await page.evaluate(()=>filtered().map(c=>c.id).sort());
   assert.deepEqual(foreign,['BBC.uk','Mexico.mx','Spanish.us'],'Foreign category preserves international and non-English channels');
   assert.equal(await page.locator('#content .card').count(),3);
   await page.getByRole('button',{name:'Spanish TV',exact:true}).click();assert.equal(await page.locator('#content .card').count(),2);assert.deepEqual(await page.evaluate(()=>filtered().map(c=>c.id).sort()),['Mexico.mx','Spanish.us']);
   await page.getByRole('combobox',{name:'Choose content language'}).selectOption('all');assert.equal(await page.locator('#content .card').count(),3);
   await page.locator('#sullyDemand').click();
   await page.getByRole('button',{name:'Movies',exact:true}).waitFor();
   await page.getByRole('button',{name:'Movies',exact:true}).click();
   const languages=page.getByRole('group',{name:'On-demand library language'});
   await languages.getByRole('button',{name:'English',exact:true}).click();await page.getByRole('button',{name:/^(Watch|Resume) Fixture Movie$/}).waitFor({timeout:5000});assert.equal(await page.getByRole('button',{name:'Watch Fixture Spanish Movie',exact:true}).count(),0);
   await languages.getByRole('button',{name:'Español',exact:true}).click();assert(await page.getByRole('button',{name:'Watch Fixture Spanish Movie',exact:true}).isVisible());assert.equal(await page.getByRole('button',{name:/^(Watch|Resume) Fixture Movie$/}).count(),0);
   await languages.getByRole('button',{name:'Other languages',exact:true}).click();assert(await page.getByRole('button',{name:'Watch Fixture French Movie',exact:true}).isVisible());
   await languages.getByRole('button',{name:'No dialogue',exact:true}).click();assert(await page.getByRole('button',{name:'Watch Fixture Silent Movie',exact:true}).isVisible());
   await languages.getByRole('button',{name:'Language pending',exact:true}).click();assert(await page.getByRole('button',{name:'Watch Fixture Unknown Movie',exact:true}).isVisible());
   await languages.getByRole('button',{name:'All languages',exact:true}).click();
   const filters=page.getByRole('group',{name:'Browse All filters'});await filters.waitFor();
   await filters.getByRole('combobox',{name:'Genre',exact:true}).selectOption('comedy');
   await filters.getByRole('combobox',{name:'Year / decade',exact:true}).selectOption('decade:1930');
   await filters.getByRole('combobox',{name:'Runtime',exact:true}).selectOption('short');
   await filters.getByRole('combobox',{name:'Availability',exact:true}).selectOption('direct');
   const fixtureCard=page.locator('.sullyCinematicProgram').filter({has:page.getByRole('button',{name:/^(Watch|Resume) Fixture Movie$/})});
   assert.equal(await fixtureCard.count(),1);assert.equal(await page.getByRole('button',{name:'Watch Fixture Spanish Movie',exact:true}).count(),0);
   await filters.getByRole('combobox',{name:'Year / decade',exact:true}).selectOption('1932');assert.equal(await fixtureCard.count(),1);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,'Filters must fit mobile');
   await fixtureCard.getByRole('button',{name:'Details about Fixture Movie'}).click();
   const detailsDialog=page.getByRole('dialog',{name:'Title details'});await detailsDialog.waitFor();
   await detailsDialog.getByRole('button',{name:'Mark as watched: Fixture Movie'}).click();
   await detailsDialog.getByRole('button',{name:/Close/}).click();
   assert(await fixtureCard.getByText('✓ Watched',{exact:true}).isVisible());
   await filters.getByRole('checkbox',{name:'Hide watched'}).check();assert.equal(await fixtureCard.count(),0);
   await filters.getByRole('checkbox',{name:'Hide watched'}).uncheck();assert(await fixtureCard.getByText('✓ Watched',{exact:true}).isVisible());
   await fixtureCard.getByRole('button',{name:'Details about Fixture Movie'}).click();
   await detailsDialog.getByRole('button',{name:'Mark unwatched: Fixture Movie'}).click();
   await page.keyboard.press('Escape');assert.equal(await detailsDialog.isVisible(),false);
   assert.equal(await fixtureCard.getByText('✓ Watched',{exact:true}).isVisible(),false);
   await fixtureCard.getByRole('button',{name:/^(Watch|Resume) Fixture Movie$/}).click();
   await page.waitForFunction(()=>{const v=document.querySelector('[aria-label="Video player"] video');return v?.readyState>=2&&v.seekable.length&&v.seekable.end(v.seekable.length-1)>19});
   await player.locator('video').evaluate(async v=>{v.currentTime=19.5;await v.play()});
   await page.waitForFunction(()=>document.querySelector('[aria-label="Video player"] video')?.ended,{},{timeout:5000});
   await player.getByRole('button',{name:/Close/}).click();assert(await fixtureCard.getByText('✓ Watched',{exact:true}).isVisible());
   assert(await page.evaluate(()=>JSON.parse(localStorage.getItem('flicktown-watched-v1')).includes('fixture-movie')));
   await filters.getByRole('button',{name:'Clear filters'}).click();
   await filters.getByRole('combobox',{name:'Year / decade',exact:true}).selectOption('unknown');
   assert(await page.getByRole('button',{name:'Watch Fixture Unknown Movie',exact:true}).isVisible());
   await filters.getByRole('button',{name:'Clear filters'}).click();
   await filters.getByRole('combobox',{name:'Availability'}).selectOption('provider');
   assert.equal(await fixtureCard.count(),0);
   const providerDetails=page.locator('.sullyCinematicProgram').filter({has:page.locator('a.sullyProgramArt')}).locator('.sullyProgramDetails').first();
   await providerDetails.waitFor();const providerTitle=(await providerDetails.getAttribute('aria-label')).replace('Details about ','');
   await providerDetails.click();const providerToggle=detailsDialog.getByRole('button',{name:'Mark as watched: '+providerTitle,exact:true});assert(await providerToggle.isVisible());
   await providerToggle.click();assert(await detailsDialog.getByRole('button',{name:'Mark unwatched: '+providerTitle,exact:true}).isVisible());await detailsDialog.getByRole('button',{name:'Mark unwatched: '+providerTitle,exact:true}).click();await detailsDialog.getByRole('button',{name:/Close/}).click()
   await filters.getByRole('button',{name:'Clear filters'}).click();
   await page.getByRole('button',{name:'Shows',exact:true}).click();
   assert.equal(await page.getByRole('button',{name:'Shows',exact:true}).getAttribute('aria-pressed'),'true');
   await page.locator('#sullyHome').click();
   const familyShelf=page.locator('.sullyHomeShelf').filter({has:page.getByRole('heading',{name:'Family movies',exact:true})});await familyShelf.getByRole('button',{name:'See all',exact:true}).click();
   const familyAge=page.getByRole('combobox',{name:'Family age'});await familyAge.waitFor();
   await familyAge.selectOption('0-3');
   assert.equal(await page.getByRole('button',{name:'Watch Fixture Unknown Movie',exact:true}).count(),0,'Unrated family title excluded from age-specific picks');
   assert.equal(await page.getByRole('button',{name:'Watch Fixture French Movie',exact:true}).count(),0,'TV-Y7 excluded from toddler band');
   await familyAge.selectOption('8-12');assert(await page.getByRole('button',{name:'Watch Fixture French Movie',exact:true}).isVisible());assert.equal(await page.getByRole('button',{name:'Watch Fixture Spanish Movie',exact:true}).count(),0,'PG-13 excluded from 8–12');
   await familyAge.selectOption('13+');assert(await page.getByRole('button',{name:'Watch Fixture Spanish Movie',exact:true}).isVisible());
   await familyAge.selectOption('unknown');assert(await page.getByRole('button',{name:'Watch Fixture Unknown Movie',exact:true}).isVisible());assert.equal(await page.getByRole('button',{name:'Watch Fixture French Movie',exact:true}).count(),0);
   await familyAge.selectOption('all');
   await page.locator('#sullyCategories').click();
   await page.getByRole('button',{name:'🧸 Kids & Family',exact:true}).click();
   const ageGroup=page.getByRole('group',{name:'Kids age filter'});
   await ageGroup.getByRole('button',{name:'0–3',exact:true}).click();
   assert(await page.getByRole('link',{name:'Watch Ms. Rachel on its official video page'}).isVisible());assert.equal(await page.getByRole('link',{name:'Watch SpongeBob SquarePants on its official video page'}).count(),0);
   assert.equal(await page.getByRole('region',{name:'Live TV — age not verified'}).isVisible(),false);
   await ageGroup.getByRole('button',{name:'4–7',exact:true}).click();assert(await page.getByRole('link',{name:'Watch Wild Kratts on its official video page'}).isVisible());assert.equal(await page.getByRole('link',{name:'Watch Ms. Rachel on its official video page'}).count(),0);
   await ageGroup.getByRole('button',{name:'8–12',exact:true}).click();assert(await page.getByRole('link',{name:'Watch SpongeBob SquarePants on its official video page'}).isVisible());assert.equal(await page.getByRole('link',{name:'Watch Daniel Tiger’s Neighborhood on its official video page'}).count(),0);
   await ageGroup.getByRole('button',{name:'13+',exact:true}).click();assert(await ageGroup.getByRole('button',{name:'13+',exact:true}).getAttribute('aria-pressed')==='true');
   const kidsOverflow=await page.evaluate(()=>({ok:document.documentElement.scrollWidth<=innerWidth+2,items:[...document.querySelectorAll('body *')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.right>innerWidth+2}).slice(0,10).map(e=>({id:e.id,tag:e.tagName,cls:typeof e.className==='string'?e.className:'svg',right:e.getBoundingClientRect().right}))}));assert(kidsOverflow.ok,'Age filters fit mobile without overflow: '+JSON.stringify(kidsOverflow));
   await ageGroup.getByRole('button',{name:'Age not verified',exact:true}).click();assert(await page.getByRole('region',{name:'Live TV — age not verified'}).isVisible());
   await ageGroup.getByRole('button',{name:'All ages',exact:true}).click();assert(await page.getByRole('link',{name:'Watch Daniel Tiger\'s Neighborhood on its official video page'}).isVisible());
   await page.locator('#sullyHome').click();
   // Guide is reached from the real Home entry and works with local catalog fixtures.
   const guideLaunch=page.getByRole('button',{name:'Ask SofaHead Guide',exact:true});await guideLaunch.waitFor();await guideLaunch.click();
   const guide=page.getByRole('dialog',{name:'SofaHead Guide'}),guideInput=guide.getByRole('searchbox',{name:'Ask SofaHead Guide'}),guideLog=guide.getByRole('log');
   await guide.waitFor();assert(await guideInput.evaluate(e=>e===document.activeElement));
   assert(await guide.getByText(/Catalog-powered smart search/).isVisible());
   const guideLayout=await page.evaluate(()=>{const p=document.getElementById('flicktownGuidePanel').getBoundingClientRect(),b=document.getElementById('flicktownGuideLaunch').getBoundingClientRect(),n=document.getElementById('sullyNavigationDock').getBoundingClientRect();return {panel:p.left>=0&&p.right<=innerWidth&&p.top>=0&&p.bottom<=innerHeight,launcher:b.left>=0&&b.right<=innerWidth&&b.top>=0&&(innerWidth>=1440||b.bottom<=n.top),overflow:document.documentElement.scrollWidth>innerWidth}});
   assert(guideLayout.panel&&guideLayout.launcher&&!guideLayout.overflow,'Guide fits screen without covering bottom nav '+JSON.stringify(guideLayout));await page.screenshot({path:'navigation-assistant-'+width+'.png'});
   async function askGuide(q){await guideInput.fill(q);await guide.getByRole('button',{name:'Ask',exact:true}).click();return guideLog.locator('.flicktownGuideBubble.assistant').last()}
   let reply=await askGuide('Where can I watch Charade?');await reply.getByRole('heading',{name:'Free sources listed'}).waitFor();
   assert.match(await reply.getByRole('link',{name:'Open Tubi ↗'}).getAttribute('href'),/tubitv.com\/movies\//);assert(await reply.getByText(/Free source listed · check availability/).isVisible());assert.equal(await page.getByRole('dialog',{name:'Video player'}).count(),0);
   reply=await askGuide('where can I watch Murder Mystery');await reply.getByRole('heading',{name:'Paid or subscription services'}).waitFor();assert.match(await reply.getByRole('link',{name:'Open Netflix ↗'}).getAttribute('href'),/netflix.com\/title/);
   reply=await askGuide('where can I watch Fixture Movie');await reply.getByRole('heading',{name:'Watch here'}).waitFor();assert(await reply.getByRole('button',{name:'▶ Play here',exact:true}).isVisible());
   assert.equal(await page.getByRole('dialog',{name:'Video player'}).count(),0,'Guide does not start the direct player without an explicit click');
   await reply.getByRole('button',{name:'▶ Play here',exact:true}).click();await player.waitFor();assert.equal(await guide.isVisible(),false);await player.getByRole('button',{name:/Close/}).click();
   await guideLaunch.click();
   reply=await askGuide('Fixture Movi');await reply.getByRole('heading',{name:'Similar titles — check the name and year'}).waitFor();
   assert(await reply.getByText(/couldn't find an exact catalog match/).isVisible());
   const uniqueQuery='Unfindable Fixture ZZZQX';let leaked=false;const watchRequest=r=>{if(decodeURIComponent(r.url()).includes(uniqueQuery))leaked=true};page.on('request',watchRequest);
   reply=await askGuide(uniqueQuery);await reply.getByRole('link',{name:'Search JustWatch (US) ↗'}).waitFor();
   assert(await reply.getByText(/not verified availability or free-streaming results/).isVisible());assert.equal(await reply.getByRole('link',{name:'Search JustWatch (US) ↗'}).getAttribute('href'),'https://www.justwatch.com/us/search?q=Unfindable%20Fixture%20ZZZQX');assert(!leaked,'Queries do not leave the tab until a user chooses an external link');page.off('request',watchRequest);
   reply=await askGuide('find comedies');await reply.getByRole('button',{name:'Browse Comedies'}).click();assert.equal(await guide.isVisible(),false);await page.waitForFunction(()=>sullyDemandCollection==='comedy');
   await guideLaunch.click();reply=await askGuide('kids ages 4-7');await reply.getByRole('button',{name:'Open Kids & Family · 4–7'}).click();await ageGroup.getByRole('button',{name:'4–7',exact:true}).waitFor();assert.equal(await ageGroup.getByRole('button',{name:'4–7',exact:true}).getAttribute('aria-pressed'),'true');
   await guideLaunch.click();reply=await askGuide('show my list');await reply.getByRole('button',{name:'Open My List'}).click();assert.equal(await page.locator('#sullySaved').getAttribute('aria-current'),'page');
   await guideLaunch.click();reply=await askGuide('how to get to live TV/guide');await reply.getByRole('button',{name:'Open TV Guide'}).click();await page.getByRole('heading',{name:'TV Guide',exact:true}).first().waitFor();
   await guideLaunch.click();await guide.getByRole('button',{name:'Clear guide conversation'}).click();assert.equal(await guideLog.locator('.flicktownGuideBubble.user').count(),0);await page.keyboard.press('Escape');assert.equal(await guide.isVisible(),false);assert(await guideLaunch.evaluate(e=>e===document.activeElement));
   await page.locator('#sullyHome').click();
   await page.evaluate(()=>openSullyThemes());
   await page.locator('#sullyThemeExitFixed').click();
   assert.equal(await page.locator('#sullyQuickPanel').isVisible(),false,'Theme Done must close panel');
   assert.deepEqual(errors,[]);
   await page.evaluate(()=>watchChannel(channels.find(c=>c.id==='CNN.us')));
   const theater=page.getByRole('dialog',{name:'Live TV player'});await theater.waitFor();assert.equal(await guideLaunch.isVisible(),false,'Guide stays out of the live player');
   const screen=await theater.evaluate(e=>{const r=e.getBoundingClientRect(),v=e.querySelector('video').getBoundingClientRect(),bar=e.querySelector('.sullyPlayerBar').getBoundingClientRect();return {viewerW:r.width,viewerH:r.height,videoW:v.width,videoH:v.height,barH:bar.height,innerW:innerWidth,innerH:innerHeight,legacy:!!e.querySelector('.welcome')}});
   assert(screen.videoH>screen.viewerH*.7&&screen.videoW>=screen.viewerW*.95&&screen.barH<screen.viewerH*.2&&!screen.legacy,JSON.stringify(screen));
   await page.screenshot({path:'navigation-player-'+width+'.png'});
   await theater.getByRole('button',{name:'Close live player'}).click();
   assert.equal(await theater.isVisible(),false);
   const adPolicy=await page.evaluate(async()=>{const api=window.FlicktownHouseAds;const permissions=await fetch('./data/house-ad-permissions.json').then(r=>r.json());const demo=[{channelId:'test',sourceUrl:'https://example.test/stream.m3u8',midroll:true,evidence:'https://example.test/rights',verifiedDate:'2026-12-23'}];const c=api.clock({intervalMs:3000});const no=c.tick(1000,false);c.tick(1000,true);c.tick(1000,true);let first=c.tick(1000,true);const blocked=c.tick(1000,true);c.done();c.tick(1000,true);c.tick(1000,true);let second=c.tick(1000,true);return {duration:api.durationMs,denied:!api.eligible(permissions.channels,'CNN.us','https://example.test/stream.m3u8'),allowed:api.eligible(demo,'test','https://example.test/stream.m3u8'),fallbackDenied:!api.eligible(demo,'test','https://example.test/other.m3u8'),no,blocked,first:first?.id,second:second?.id}});
   assert.deepEqual(adPolicy,{duration:30000,denied:true,allowed:true,fallbackDenied:true,no:null,blocked:null,first:'luna',second:'old-sac'});
   await page.goto(origin+'/house-commercials.html');await page.getByRole('heading',{name:'House commercial studio'}).waitFor();
   assert.equal(await page.getByRole('button',{name:'▶ Preview'}).count(),3);
   await page.getByRole('button',{name:'▶ Preview'}).first().click();const ad=page.getByRole('dialog',{name:'Luna on the Streets commercial'});await ad.waitFor();
   assert.equal(await ad.getByRole('link',{name:'Meet Luna on YouTube ↗'}).getAttribute('href'),'https://www.youtube.com/@mblackketter');
   assert.equal(await ad.locator('iframe,video').count(),0);
   assert.equal(await ad.getByRole('link',{name:'Watch Good Day Sacramento · 4:49 ↗'}).getAttribute('href'),'https://www.cbsnews.com/gooddaysacramento/video/we-meet-luna-the-frenchie-the-inspiration-behind-the-book-luna-on-the-streets/');
   assert(await ad.evaluate(e=>{let r=e.getBoundingClientRect();return r.width<=innerWidth&&r.height<=innerHeight&&r.width>=innerWidth*.98&&r.height>=innerHeight*.98}));
   await page.screenshot({path:'commercial-preview-'+width+'.png'});
   if(width===320){await page.getByText('Luna on the Streets — 30-second preview completed.').waitFor({timeout:35000});assert.equal(await ad.isVisible(),false)}else{await ad.getByRole('button',{name:'End preview'}).click()}
   await page.getByRole('button',{name:'▶ Preview'}).nth(1).click();const shop=page.getByRole('dialog',{name:'Old Sac Shirts & Gifts commercial'});await shop.waitFor();
   assert.equal(await shop.getByRole('link',{name:'Discover the shop ↗'}).getAttribute('href'),'https://linktr.ee/oldsacshirtsandgifts');await shop.getByRole('button',{name:'End preview'}).click();
   console.log('PASS navigation, themes, category menu, search, back/home, guide and quick-control layout at '+width+'px');
   await page.close();
  }
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve))}
})().catch(error=>{console.error(error);process.exit(1)});
