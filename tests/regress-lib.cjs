// Shared harness for targeted regressions. All third-party requests are blocked or stubbed; no provider or media is contacted.
const fs=require('fs'),path=require('path'),http=require('http');
const {chromium}=require('playwright');
const root=process.cwd(),read=name=>JSON.parse(fs.readFileSync(path.join(root,name),'utf8'));
const types={'.html':'text/html','.css':'text/css','.js':'application/javascript','.json':'application/json','.webp':'image/webp','.png':'image/png'};
exports.read=read;
// Real catalogue, with positive evidence re-dated so time passing never breaks the suite.
exports.freshTitles=(now=new Date())=>{const d=read('data/provider-titles.json');for(const i of d.items)if(i.availability?.status==='available')i.availability.checkedAt=now.toISOString().slice(0,10);return d};
exports.run=async(name,tests)=>{
 const server=http.createServer((req,res)=>{
  const p=new URL(req.url,'http://local').pathname,file=path.resolve(root,'.'+decodeURIComponent(p==='/'?'/index.html':p));
  if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return}
  fs.readFile(file,(e,data)=>{if(e){res.writeHead(404);res.end();return}res.setHeader('Content-Type',types[path.extname(file)]||'application/octet-stream');res.end(data)});
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,...(process.env.SULLY_TEST_CHROMIUM?{executablePath:process.env.SULLY_TEST_CHROMIUM}:{})});
 let failed=0;
 // open({json:{'/data/x.json':value}, hold:regex, now:Date, width, height})
 const open=async(o={})=>{
  const context=await browser.newContext({viewport:{width:o.width||1280,height:o.height||900},serviceWorkers:'block',javaScriptEnabled:o.javaScriptEnabled!==false,reducedMotion:o.reducedMotion||null,timezoneId:'America/Los_Angeles'}),page=await context.newPage();
  page.setDefaultTimeout(Number(process.env.REGRESS_TIMEOUT)||30000);page.problems=[];page.requests=[];page.held=[];page.on('pageerror',e=>page.problems.push(e.message));
  if(o.now)await page.clock.install({time:o.now});
  const json={'/data/provider-titles.json':exports.freshTitles(o.now),...(o.api&&!('index' in o)?{'/data/channel-index.json':{version:2,guideUpdated:new Date().toISOString(),excluded:[],countries:o.api['countries.json'],channels:o.api['channels.json']}}:{}),...(o.json||{})};
  const answer=async(route,released)=>{
   const url=new URL(route.request().url());if(!released)page.requests.push(url.href);
   if(url.protocol==='data:'||url.protocol==='blob:')return route.continue();
   if(!released&&o.hold&&o.hold.test(url.href)){page.held.push(()=>answer(route,true));return}
   if(o.index===null&&url.pathname==='/data/channel-index.json')return route.fulfill({status:404});
   if(url.origin===origin)return url.pathname in json?route.fulfill({json:json[url.pathname]}):route.continue();
   if(o.api&&url.hostname==='iptv-org.github.io')return route.fulfill({json:o.api[url.pathname.split('/').pop()]||[]});
   if(o.beaconProbe&&url.hostname==='static.cloudflareinsights.com')return route.fulfill({contentType:'application/javascript',headers:{'Access-Control-Allow-Origin':'*'},body:`window.__flicktownBeaconProbe=[{url:location.href,spa:document.querySelector('script[data-cf-beacon]')?.getAttribute('data-cf-beacon')}];document.addEventListener('visibilitychange',()=>window.__flicktownBeaconProbe.push({url:location.href}));`});
   if(route.request().isNavigationRequest())return route.fulfill({contentType:'text/html',body:'<title>Stubbed external page</title>'});
   return route.abort();
  };
  await context.route('**/*',route=>answer(route));
  // The opening has its own suite; everywhere else this visit has already seen it.
  if(!o.opening)await page.addInitScript(()=>{try{sessionStorage.setItem('sofaheadOpeningSeen','1')}catch(e){}});
  page.origin=origin;page.ready=()=>page.waitForFunction(()=>typeof channels!=='undefined'&&channels.length>0);
  page.where=()=>page.evaluate(()=>({tab,hash:location.hash,h1:document.querySelector('#content h1')?.textContent||''}));
  return page;
 };
 try{
  for(const [label,fn] of tests){try{await fn(open);console.log('PASS '+name+': '+label)}catch(e){failed++;console.error('FAIL '+name+': '+label+'\n'+(e.stack||e))}
   for(const c of browser.contexts())await c.close()}
 }finally{await browser.close();await new Promise(r=>server.close(r))}
 process.exitCode=failed?1:0;
};
// Synthetic channel API: the real official watch-page IDs plus two guide-only channels. No streams.
exports.api=()=>({
 'channels.json':[...exports.read('data/playback-permissions.json').externalChannels.map(c=>({id:c.id,name:c.id.replace(/\.us$/,'').replace(/([a-z])([A-Z0-9])/g,'$1 $2').replace(/^(ABC|CBS)/,'$1 '),country:'US',categories:['news']})),
  {id:'FixtureSports.us',name:'Fixture Sports',country:'US',categories:['sports']},{id:'FixtureMovies.us',name:'Fixture Movies',country:'US',categories:['movies']}],
 'countries.json':[{code:'US',name:'United States'}]
});
// A small deterministic catalogue for feature tests. "unlisted" stands for a title that a rotating provider stopped confirming.
exports.titles=(now='2026-12-29')=>({
 '/data/provider-titles.json':{items:[
  {id:'fresh',title:'Fresh Tubi Film',kind:'movie',year:1950,genres:['Comedy'],provider:'Tubi',access:'Free · official provider',url:'https://tubitv.com/movies/1/fresh',durationSeconds:46*60,availability:{status:'available',checkedAt:now,region:'US',detail:'x'}},
  {id:'gone',title:'Unconfirmed Tubi Film',kind:'movie',year:1951,genres:['Comedy'],provider:'Tubi',access:'Free · official provider',url:'https://tubitv.com/movies/2/gone',durationSeconds:47*60,availability:{status:'available',checkedAt:'2026-12-01',region:'US',detail:'x'}},
  {id:'paid',title:'Paid Film',kind:'movie',year:2020,genres:['Comedy'],provider:'Netflix',access:'Subscription',url:'https://www.netflix.com/title/1',durationSeconds:40*60}]},
 '/data/free-source-titles.json':{items:[
  ['laugh30','Half Hour Laughs','short',1920,['Comedy'],30,'en'],['laugh20','Quick Laughs','short',1921,['Comedy'],20,'en'],['west70','Long Trail','movie',1935,['Western','Adventure'],70,'en'],
  ['west70es','Long Trail (Doblado)','movie',1935,['Western','Adventure'],71,'es'],['scare65','Dark House','movie',1932,['Horror','Mystery'],65,'en'],['space50','Night Sky','documentary',2020,['Space','Science'],50,'en'],
  ['love90','Quiet Hearts','movie',1927,['Silent','Romance','Drama'],90,'silent'],['funny2','Funny Mystery','movie',1940,['Comedy','Mystery'],75,'en'],['series','Endless Series','show',2024,['Comedy'],null,'en']
 ].map(([id,title,kind,year,genres,min,language])=>({id,title,kind,year,genres,language,provider:'Wikimedia Commons',access:'Free · source player',url:'https://commons.wikimedia.org/wiki/File:'+id+'.webm',...(min?{durationSeconds:min*60}:{})}))},
 '/data/free-popularity.json':{source:'Wikimedia PageViewInfo',start:'2026-12-01',end:'2026-12-28',scores:{}}
});
exports.widths=[[320,640],[390,844],[768,1024],[1920,1080]];
exports.fits=page=>page.evaluate(()=>({over:document.documentElement.scrollWidth-innerWidth,small:[...document.querySelectorAll('#content :is(button,a[href],select,input)')].filter(e=>e.getClientRects().length&&!e.closest('.sullyCinematicProgram')).map(e=>[e.getBoundingClientRect(),e.textContent||e.type]).filter(([r])=>r.height<43.5||r.left<-1||r.right>innerWidth+1).map(x=>x[1].slice(0,30))}));
