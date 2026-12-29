const assert=require('assert/strict'),fs=require('fs'),{run,api}=require('./regress-lib.cjs');
const shelf=page=>page.getByRole('region',{name:'Free movies — scroll horizontally',exact:true}).waitFor();
const fourteen=async page=>{await page.ready();assert.equal(await page.evaluate(()=>channels.length),14)};
run('payload',[
 ['a normal visit uses the small index and loads no player, streams or playable catalogue',async open=>{
  const page=await open();await page.goto(page.origin);await fourteen(page);await shelf(page);await page.waitForTimeout(500);
  assert.deepEqual(page.requests.filter(u=>/iptv-org|hls\.js|legal-library|illustrations-20261223\.png/.test(u)),[]);
  assert(page.requests.some(u=>/illustrations-20261223\.webp/.test(u)));
  const bytes=page.requests.map(u=>new URL(u)).filter(u=>u.origin===page.origin).reduce((n,u)=>n+fs.statSync('.'+(u.pathname==='/'?'/index.html':u.pathname)).size,0);
  console.log('     first visit, own files, uncompressed: '+(bytes/1e6).toFixed(2)+' MB');assert(bytes<1.8e6,String(bytes));
  await page.evaluate(()=>openGuide());await page.waitForFunction(()=>document.querySelectorAll('.sullyRetroGuideStationButton').length===14);assert.deepEqual(page.problems,[]);
 }],
 ['a missing or outdated index falls back to the public lists',async open=>{
  for(const o of [{index:null},{index:0,json:{'/data/channel-index.json':{version:2,guideUpdated:'2026-12-29T00:00:00Z',excluded:[],countries:[],channels:[]}}},{index:0,json:{'/data/channel-index.json':{version:9}}}]){
   const page=await open({api:api(),...o});await page.goto(page.origin);await fourteen(page);assert(page.requests.some(u=>/iptv-org.*channels\.json/.test(u)));
   assert.deepEqual(page.requests.filter(u=>/streams\.json|logos\.json/.test(u)),[],'No stream or logo lists without a valid live grant');
  }
 }],
 ['damaged index data is refused: wrong types, duplicates, bad dates',async open=>{
  const good=()=>({version:2,guideUpdated:'2026-12-29T00:00:00Z',excluded:[],countries:[{code:'US',name:'United States'}],channels:api()['channels.json'].map(c=>({...c}))});
  const page=await open({api:api()});await page.goto(page.origin);await fourteen(page);const ok=d=>page.evaluate(x=>flicktownValidIndex(x),d);assert.equal(await ok(good()),true);
  for(const spoil of [d=>d.version=1,d=>d.guideUpdated='soon',d=>d.channels.push({...d.channels[0]}),d=>d.excluded=[d.channels[0].id],d=>d.channels[0].name=7,d=>d.channels[1].categories='news',d=>d.channels[2].id='',d=>d.countries=[{}],d=>d.channels={}]){const d=good();spoil(d);assert.equal(await ok(d),false,String(spoil))}
 }],
 ['an expired or incomplete live grant does not unlock stream lists',async open=>{
  const grant={kind:'live',id:'ABCNewsLive.us',sourceUrl:'https://fixture.invalid/a.m3u8',rightsStatus:'pending'},links=require('./regress-lib.cjs').read('data/playback-permissions.json');
  const page=await open({api:api(),index:null,json:{'/data/playback-permissions.json':{...links,direct:[grant]}}});await page.goto(page.origin);await fourteen(page);
  assert.deepEqual(page.requests.filter(u=>/streams\.json|logos\.json|hls/.test(u)),[]);
 }],
 ['a schedule newer than the index names its new channel instead of hiding it',async open=>{
  const a=api(),extra={id:'Brand.us',name:'Brand New Channel',country:'US',categories:['news']},now=Date.now(),p=[{title:'Fresh Show',start:new Date(now-6e5).toISOString(),end:new Date(now+36e5).toISOString()}];
  const index={version:2,guideUpdated:'2026-12-01T00:00:00Z',excluded:[],countries:a['countries.json'],channels:a['channels.json'].slice()};a['channels.json']=[...a['channels.json'],extra];
  const page=await open({api:a,index:0,json:{'/data/channel-index.json':index,'/data/tv-guide.json':{updated:new Date(now).toISOString(),channels:{'Brand.us':p}}}});await page.goto(page.origin+'/#/guide?view=all');
  await page.getByRole('button',{name:/^Guide only .*Brand New Channel/}).waitFor();assert.deepEqual(page.requests.filter(u=>/streams\.json|logos\.json/.test(u)),[]);
 }],
 ['total failure is reported without breaking the page',async open=>{
  const page=await open({index:null});await page.goto(page.origin+'/#/live');await page.getByText('Unable to load live channels',{exact:false}).waitFor();
  await page.locator('#sullyHome').click();await shelf(page);assert.deepEqual(page.problems,[]);
 }]
]);
