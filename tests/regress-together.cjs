const assert=require('assert/strict'),{run,api,titles,widths,fits}=require('./regress-lib.cjs');
const now=new Date('2026-12-29T20:00:20Z');
const start=async(open,hash='#/together',o={})=>{const page=await open({now,api:api(),json:titles(),...o});await page.goto(page.origin+'/'+hash);await page.locator('.flicktownTogether h2').waitFor();return page};
const press=(page,name)=>page.getByRole('button',{name,exact:true}).click();
const mood=(page,n)=>page.locator('.flicktownMoods button').filter({hasText:n}).click();
const group=(page,legend,name)=>page.locator('fieldset').filter({hasText:legend}).getByRole('button',{name,exact:true}).click();
const h2=page=>page.locator('.flicktownTogether h2').innerText();
const done=page=>page.locator('.flicktownPlanStatus').filter({hasText:/suit|unavailable/}).waitFor();
const status=page=>page.locator('.flicktownPlanStatus').innerText();
const names=page=>page.locator('.flicktownTogether .sullyCinematicProgram a strong').allTextContents();
const both=async(page,a,b)=>{await a();await press(page,'Pass this device');await press(page,"I'm the other person");await b();await press(page,'Show our matches');await done(page)};
const make=(page,p,at)=>page.evaluate(([p,at])=>FlicktownTogether.encode(p,at),[p,at||now.getTime()]);
run('together',[
 ['one device: choices stay hidden until both finish, then every match says why',async open=>{
  const page=await start(open);await mood(page,'A laugh');await mood(page,'A mystery');await press(page,'Pass this device');
  assert.equal(await h2(page),'Pass the remote');assert.doesNotMatch(await page.locator('#content').innerText(),/laugh|mystery/i);
  await press(page,"I'm the other person");assert.equal(await page.locator('.flicktownTogether [aria-pressed=true]').count(),2);assert.equal(await page.locator('.flicktownMoods [aria-pressed=true]').count(),0);assert.match(await page.locator('.flicktownTogether').innerText(),/stay hidden until you finish/);
  await mood(page,'A mystery');await press(page,'Show our matches');await done(page);assert.deepEqual(await names(page),['Funny Mystery','Dark House']);
  assert.match(await page.locator('.flicktownWhy').first().innerText(),/First: a laugh, a mystery\s*Second: a mystery/);assert.equal(await page.evaluate(()=>document.activeElement.textContent),'What suits you both');
  assert.equal(await page.locator('#content video,#content iframe').count(),0);assert.deepEqual(page.problems,[]);
 }],
 ['refresh keeps the step without showing the first choices; Back leaves without revealing them',async open=>{
  const page=await open({now,api:api(),json:titles()});await page.goto(page.origin+'/#/home');await page.getByRole('button',{name:/Pass the Remote/}).first().click();await page.locator('.flicktownTogether h2').waitFor();
  await mood(page,'A laugh');await press(page,'Pass this device');await page.reload();await page.locator('.flicktownCover').waitFor();assert.doesNotMatch(await page.locator('#content').innerText(),/laugh/);
  await press(page,"I'm the other person");await mood(page,'An adventure');await page.reload();await page.locator('.flicktownMoods [aria-pressed=true]').waitFor();assert.equal(await h2(page),'Your turn');assert.equal(await page.locator('.flicktownMoods [aria-pressed=true]').innerText(),'🤠 An adventure');
  await page.goBack();await page.waitForFunction(()=>location.hash==='#/home');await page.goForward();await page.locator('.flicktownTogether h2').waitFor();assert.equal(await h2(page),'Your turn');assert.equal(await page.evaluate(()=>location.hash),'#/together');
 }],
 ['a shared link works on a second device, leaves the address clean, and the answer comes back',async open=>{
  const one=await start(open);await mood(one,'An adventure');await press(one,'Send to their phone');const link=await one.getByLabel('Link to your choices',{exact:true}).inputValue();assert.match(link,/#\/together\?code=[0-9A-Z]{7}$/);assert.equal(await one.locator('.flicktownQR').count(),1);assert(!((await one.where()).hash).includes('code='));
  const two=await start(open,new URL(link).hash);assert.equal(await two.evaluate(()=>location.hash),'#/together');assert.equal(await h2(two),'Your turn');assert.doesNotMatch(await two.locator('.flicktownTogether > p').allInnerTexts().then(x=>x.join()),/adventure/);assert.equal(await two.locator('.flicktownMoods [aria-pressed=true]').count(),0);
  await mood(two,'A laugh');await mood(two,'An adventure');await press(two,'Show our matches');await done(two);assert.deepEqual(await names(two),['Long Trail']);
  const back=(await two.locator('.flicktownCode').innerText()).toLowerCase();await one.getByLabel('When they finish, enter the code they send back').fill(' '+back+' ');await press(one,'See our matches');await done(one);assert.deepEqual(await names(one),await names(two));
  const shared=await two.getByLabel('Link to your shared matches',{exact:true}).inputValue(),three=await start(open,new URL(shared).hash);await done(three);assert.deepEqual(await names(three),['Long Trail']);assert.equal(await three.evaluate(()=>location.hash),'#/together');
  const outside=[...one.requests,...two.requests].filter(u=>/code=|flicktownTogether/.test(u.split('#')[0]));assert.deepEqual(outside,[],'choices are never sent');
 }],
 ['a shared code is gone before any other script can read the address, on arrival and in an open tab',async open=>{
  const page=await open({now,api:api(),json:titles()});await page.addInitScript(()=>{window.seen=[];const add=()=>window.seen.push(location.href);new MutationObserver(r=>{for(const x of r)for(const n of x.addedNodes)if(n.tagName==='TITLE'||n.tagName==='BODY')add()}).observe(document,{childList:true,subtree:true});for(const e of ['DOMContentLoaded','load'])addEventListener(e,add);document.addEventListener('DOMContentLoaded',()=>{for(const e of ['popstate','hashchange'])addEventListener(e,add)})});
  await page.goto(page.origin+'/#/together');await page.locator('.flicktownTogether h2').waitFor();const code=await make(page,{moods:[3],avoid:null,limit:0});await page.goto('about:blank');await page.goto(page.origin+'/#/together?code='+code);await page.locator('.flicktownTogether h2').filter({hasText:'Your turn'}).waitFor();
  await press(page,'Start over');await page.evaluate(c=>{location.hash='#/together?code='+c},code);await page.locator('.flicktownTogether h2').filter({hasText:'Your turn'}).waitFor();const seen=await page.evaluate(()=>seen);assert(seen.length>4);assert(seen.every(u=>!u.includes('code=')),seen.join());
 }],
 ['codes round-trip, catch any one-character mistake, and expire after 7 days',async open=>{
  const page=await start(open);const r=await page.evaluate(at=>{
   const T=FlicktownTogether,D=86400000,A="0123456789ABCDEFGHJKMNPQRSTVWXYZ";let bad=0,tried=0;
   for(let m=0;m<9;m++)for(const avoid of [null,(m+4)%9])for(const limit of T.LIMITS){const p={moods:[m,(m+1)%9].sort((a,b)=>a-b),avoid,limit},c=T.encode(p,at);if(JSON.stringify(T.decode(c,at).picks)!==JSON.stringify(p))bad++;if(limit===60)for(let i=0;i<7;i++)for(const x of A)if(x!==c[i]){tried++;if(!T.decode(c.slice(0,i)+x+c.slice(i+1),at).error)bad++}}
   const c=T.encode({moods:[0],avoid:null,limit:0},at),day=n=>T.decode(c,at+n*D).error||'ok';return {bad,tried,days:[0,7,8,40,400,-1].map(day),junk:['','ABC','<script>','UUUUUUU',null].map(x=>T.decode(x,at).error)};
  },now.getTime());assert.equal(r.bad,0);assert(r.tried>3000);assert.deepEqual(r.days,['ok','ok','expired','expired','expired','future']);assert.deepEqual(r.junk,Array(5).fill('bad'));
  const old=await make(page,{moods:[0],avoid:null,limit:0},now.getTime()-9*86400000);const late=await start(open,'#/together?code='+old);assert.match(await late.locator('.flicktownTogetherNote').first().innerText(),/expired/);assert.equal(await h2(late),'First person');
  const bad=await start(open,'#/together?code=%3Cimg%20src%3Dx%3E');assert.match(await bad.locator('.flicktownTogetherNote').first().innerText(),/does not look right/);assert.deepEqual(bad.problems,[]);
 }],
 ['the QR code matches one that an independent reader (OpenCV) decoded',async open=>{
  const page=await start(open),text=await page.evaluate(()=>FlicktownQR.matrix('https://mblackketter1976-bit.github.io/Sully-tv/#/together?code=607GN11').map(r=>r.map(Number).join('')).join('\n'));
  assert.equal(require('crypto').createHash('sha256').update(text).digest('hex'),'a277794b60d2f111ca67c9095bd44c24599af44d86763e3f9f19f59292e12a8b');assert.equal(await page.evaluate(()=>{try{FlicktownQR.matrix('x'.repeat(107));return 'made'}catch(e){return e.name}}),'RangeError');
 }],
 ['ranking puts the less-pleased person first and repeats exactly',async open=>{
  const page=await start(open);const r=await page.evaluate(()=>{const i=(id,g,p,s=600)=>({id,title:id,genres:g,_popularity:p,durationSeconds:s}),pool=[i('OneSided',['Comedy','Mystery','Romance'],900),i('Fair',['Comedy','Horror'],1),i('FairPopular',['Comedy','Horror'],5),i('Neither',['News'],9999)],a={moods:[0,2,4],avoid:null,limit:0},b={moods:[1],avoid:null,limit:0};
   const go=p=>FlicktownTogether.rank(p,a,b),x=go(pool),y=go([...pool].reverse());return {x:x.both.map(e=>e.item.id),y:y.both.map(e=>e.item.id),one:x.one.map(e=>e.item.id)}});
  assert.deepEqual(r.x,['FairPopular','Fair']);assert.deepEqual(r.y,r.x);assert.deepEqual(r.one,['OneSided']);
 }],
 ['a “not tonight” and the shorter time limit both hold; unknown lengths are never guessed',async open=>{
  const page=await start(open);await both(page,async()=>{await mood(page,'A laugh');await group(page,'Time I have','2 hr')},async()=>{await mood(page,'A laugh');await group(page,'Not tonight','A mystery');await group(page,'Time I have','30 min')});
  assert.deepEqual(await names(page),['Half Hour Laughs','Quick Laughs']);assert.match(await page.locator('.flicktownPlanNote').first().innerText(),/1 more could suit you, but its length is not confirmed/);
  await press(page,'Start over');await both(page,()=>mood(page,'A laugh'),()=>mood(page,'A laugh'));const all=await names(page);assert(all.includes('Endless Series')&&all.includes('Fresh Tubi Film')&&!all.includes('Unconfirmed Tubi Film')&&!all.includes('Paid Film'));
  assert.match(await page.locator('.sullyCinematicProgram').filter({hasText:'Endless Series'}).innerText(),/Length not confirmed/);
 }],
 ['no match says so, labels compromises, and names the change that would help',async open=>{
  const page=await start(open);await both(page,async()=>{await mood(page,'A scare');await group(page,'Time I have','1 hr')},()=>mood(page,'A mystery'));
  assert.match(await status(page),/Nothing free right now suits you both\.$/);await press(page,'Ignore the time limit · 1 match');await done(page);assert.deepEqual(await names(page),['Dark House']);
  await press(page,'Start over');await both(page,()=>mood(page,'A sense of wonder'),()=>mood(page,'Something with heart'));assert.match(await status(page),/compromises: each suits one of you/);assert.deepEqual((await names(page)).slice(0,2),['Night Sky','Quiet Hearts']);assert.match(await page.locator('.flicktownWhy').first().innerText(),/Second: not their pick/);
 }],
 ['limits on choosing: at least one, three at most, no clash with “not tonight”',async open=>{
  const page=await start(open);await press(page,'Pass this device');assert.match(await page.locator('.flicktownTogetherNote').first().innerText(),/at least one/);for(const m of ['A laugh','A mystery','Family fun','A scare'])await mood(page,m);
  assert.equal(await page.locator('.flicktownMoods [aria-pressed=true]').count(),3);assert.match(await page.locator('.flicktownTogetherNote').first().innerText(),/Three is the most/);await group(page,'Not tonight','A laugh');assert.match(await page.locator('.flicktownTogetherNote').first().innerText(),/already picked/);
 }],
 ['a link that expires while the page is open drops out; a failed list says so',async open=>{
  const page=await start(open,'#/together',{now:new Date('2027-01-05T23:55:00Z')});await both(page,()=>mood(page,'A laugh'),()=>mood(page,'A laugh'));assert((await names(page)).includes('Fresh Tubi Film'));await page.clock.runFor(7*60000);assert(!(await names(page)).includes('Fresh Tubi Film'));
  const none=await start(open,'#/together',{json:{...titles(),'/data/provider-titles.json':{items:[]},'/data/free-source-titles.json':{items:[]}}});await both(none,()=>mood(none,'A laugh'),()=>mood(none,'A laugh'));assert.match(await status(none),/unavailable/);
 }],
 ...widths.map(([width,height])=>['works by remote and fits at '+width+'px',async open=>{
  const page=await start(open,'#/together',{width,height}),ok=async where=>{const f=await fits(page);assert(f.over<=0&&!f.small.length,where+JSON.stringify(f))};
  const reach=async text=>{for(let i=0;i<45;i++){if(await page.evaluate(t=>document.activeElement.textContent.includes(t),text))return;await page.keyboard.press('ArrowDown');const side=await page.evaluate(t=>{const a=document.activeElement.getBoundingClientRect(),b=[...document.querySelectorAll('#content button')].find(x=>x.textContent.includes(t))?.getBoundingClientRect();return b&&Math.abs(a.top-b.top)<20&&Math.abs(a.left-b.left)>5?(b.left<a.left?'ArrowLeft':'ArrowRight'):''},text);if(side){await page.keyboard.press(side)}else if(await page.evaluate(t=>{const a=document.activeElement.getBoundingClientRect(),b=[...document.querySelectorAll('#content button')].find(x=>x.textContent.includes(t))?.getBoundingClientRect();return b&&b.top<a.top-20},text))await page.keyboard.press('ArrowUp')}assert.fail('Down never reached '+text+', stopped at '+await page.evaluate(()=>document.activeElement.outerHTML.slice(0,120)))};
  await ok('choose');await page.locator('.flicktownMoods button').first().focus();await page.keyboard.press('Enter');await reach('Pass this device');await page.keyboard.press('Enter');await ok('cover');await reach("I'm the other person");await page.keyboard.press('Enter');assert.equal(await h2(page),'Your turn');
  await reach('A laugh');await page.keyboard.press('Enter');await reach('Show our matches');await page.keyboard.press('Enter');await done(page);await page.locator('.sullyCinematicProgram').first().waitFor();await ok('results');
  await page.keyboard.press('ArrowDown');await page.keyboard.press('ArrowDown');assert(await page.evaluate(()=>!!document.activeElement.closest('.flicktownTogether')));
  await page.locator('.flicktownSend summary').click();await ok('send');await press(page,'Start over');await mood(page,'A laugh');await press(page,'Send to their phone');await ok('share');
  await page.evaluate(()=>{const e=Object.defineProperty(new KeyboardEvent('keydown',{key:'Unidentified',bubbles:true,cancelable:true}),'keyCode',{value:10009});document.body.dispatchEvent(e)});await page.waitForFunction(()=>tab==='🏠 Home');assert.deepEqual(page.problems,[]);
 }])
]);
