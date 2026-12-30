const assert=require('assert/strict'),fs=require('fs'),{run,api,titles,widths}=require('./regress-lib.cjs');
const CLIP='tests/fixtures/opening-test-pattern.webm'; // A generated test pattern, never the real film.
const start=async(open,hash='',o={},before)=>{
 const page=await open({api:api(),json:titles(),opening:true,...o});
 if(o.film)await page.route(u=>u.pathname==='/'||u.pathname==='/index.html',r=>r.fulfill({contentType:'text/html',body:fs.readFileSync('index.html','utf8').replace('data-video=""','data-video="./assets/test-film.webm"').replace('data-seconds="8.5"','data-seconds="'+(o.seconds||8.5)+'"')}));
 if(o.film)await page.route('**/assets/test-film.webm',r=>o.film==='broken'?r.fulfill({status:404,body:''}):o.film==='slow'?undefined:r.fulfill({contentType:'video/webm',body:fs.readFileSync(CLIP)}));
 if(before)await page.addInitScript(before);await page.goto(page.origin+'/'+hash,{waitUntil:'commit'});return page;
};
const box=page=>page.locator('#sofaheadOpening'),shown=page=>box(page).waitFor({state:'visible'}),gone=(page,timeout)=>box(page).waitFor({state:'hidden',timeout});
const video=page=>page.evaluate(()=>{const v=document.querySelector('#sofaheadOpening video');return v&&{muted:v.muted,time:v.currentTime,paused:v.paused}});
const never=async page=>{await page.ready();await page.waitForTimeout(150);assert.equal(await box(page).isVisible(),false)};
const tests=[
 ['real film slot autoplays once on a fresh Home session and not on reload',async open=>{
  const page=await start(open,'',{film:'ok'});await shown(page);await page.getByRole('button',{name:'Skip'}).click();await gone(page,4000);await page.reload();await never(page);await page.evaluate(()=>location.hash='#/live');await page.evaluate(()=>location.hash='#/home');await never(page);
 }],
 ['without the final film, opening never autoplays; manual preview closes and stays hidden on navigation',async open=>{
  const page=await start(open);await never(page);assert.equal(await box(page).getAttribute('data-video'),'','no unfinished film is wired in');await page.evaluate(()=>SofaHeadOpening.play());await shown(page);await page.waitForFunction(()=>document.querySelector('#sofaheadOpening img').naturalWidth===640);await page.getByRole('button',{name:'Skip'}).click();await gone(page,4000);
  await page.ready();for(const h of ['#/live','#/home','#/time','#/home']){await page.evaluate(h=>{location.hash=h},h);await page.waitForTimeout(60);assert.equal(await box(page).isVisible(),false)}
  await page.reload();await never(page);assert.equal(await page.evaluate(()=>document.querySelector('#sofaheadOpening video')),null);assert.deepEqual(page.problems,[]);
 }],
 ['the page loads underneath at once and the opening does not hide it from screen readers',async open=>{
  const page=await start(open,'',{film:'ok'});await shown(page);await page.waitForFunction(()=>document.querySelectorAll('.flicktownMovieHero').length===1);assert(await box(page).isVisible(),'Home is ready while the opening still shows');
  assert.equal(await page.evaluate(()=>[...document.querySelectorAll('main,header')].some(e=>e.closest('[aria-hidden=true],[inert]'))),false);assert.equal(await page.evaluate(()=>!!document.activeElement.closest('#sofaheadOpening')),false,'does not take focus');assert.equal(await box(page).getAttribute('aria-modal'),null);
 }],
 ['skip button, tap, scroll, Escape and any key all close it',async open=>{
  for(const act of [p=>p.getByRole('button',{name:'Skip'}).click(),p=>box(p).click({position:{x:5,y:5}}),p=>p.mouse.wheel(0,200),p=>p.keyboard.press('Escape'),p=>p.keyboard.press('a')]){const page=await start(open,'',{film:'ok'});await shown(page);await act(page);await gone(page,300)}
  const keys=await start(open,'',{film:'ok'});await shown(keys);await keys.keyboard.press('Shift');assert(await box(keys).isVisible());await keys.keyboard.press('Tab');assert.match(await keys.evaluate(()=>document.activeElement.textContent),/Skip|Sound off/);if(await keys.evaluate(()=>document.activeElement.textContent)!=='Skip')await keys.keyboard.press('Tab');assert.equal(await keys.evaluate(()=>document.activeElement.textContent),'Skip');await keys.keyboard.press('Enter');await gone(keys,300);assert.notEqual(await keys.evaluate(()=>document.activeElement),null);
 }],
 ['a TV remote: Back closes only the opening, an arrow closes it and still moves',async open=>{
  for(const code of [461,10009]){const page=await start(open,'#/home');await page.ready();if(!await box(page).isVisible())await page.evaluate(()=>SofaHeadOpening.play());await page.evaluate(code=>{const e=Object.defineProperty(new KeyboardEvent('keydown',{key:'Unidentified',bubbles:true,cancelable:true}),'keyCode',{value:code});document.body.dispatchEvent(e)},code);await gone(page,300);assert.equal(await page.evaluate(()=>location.hash),'#/home')}
  const page=await start(open,'#/home',{film:'ok'});await page.waitForFunction(()=>document.querySelector('.flicktownMovieHero')&&globalThis.SofaHeadHelp);if(await box(page).isVisible()){await page.keyboard.press('ArrowDown');await gone(page,300);assert(await page.evaluate(()=>document.activeElement!==document.body))}
 }],
 ['links to any room, shared codes, private searches and the last open room go straight there',async open=>{
  for(const h of ['#/time','#/couch','#/together?code=ABCDEFG','#/search?q=Charade','#/live'])await never(await start(open,h,{film:'ok'}));
  await never(await start(open,'',{film:'ok'},()=>localStorage.setItem('sully-last-place',JSON.stringify({tab:'🔥 Trending'}))));
 }],
 ['reduced motion and blocked storage: never by itself',async open=>{
  await never(await start(open,'',{reducedMotion:'reduce',film:'ok'}));await never(await start(open,'',{film:'ok'},()=>{Object.defineProperty(window,'sessionStorage',{get(){throw new Error('blocked')}})}));
 }],
 ['How It Works can replay it or turn it off, stored only on this device',async open=>{
  const page=await start(open);await never(page);await page.locator('#sofaheadHelp').click();await page.getByRole('button',{name:'Show the opening'}).click();await shown(page);assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Skip');await page.keyboard.press('Enter');await gone(page,300);assert.equal(await page.evaluate(()=>document.activeElement.id),'sofaheadHelp');
  await page.locator('#sofaheadHelp').click();await page.getByRole('button',{name:'Show at start: on'}).click();assert.equal(await page.getByRole('button',{name:'Show at start: off'}).getAttribute('aria-pressed'),'false');await page.evaluate(()=>sessionStorage.clear());await page.reload();await never(page);
  await page.locator('#sofaheadHelp').click();await page.getByRole('button',{name:'Show at start: off'}).click();assert.deepEqual(await page.evaluate(()=>Object.keys(localStorage).filter(k=>/opening/i.test(k))),[]);
 }],
 ...widths.map(([width,height])=>['fits, with large controls, at '+width+'px',async open=>{
  const page=await start(open,'',{width,height});await never(page);await page.evaluate(()=>SofaHeadOpening.play());await shown(page);const r=await page.evaluate(()=>{const i=document.querySelector('#sofaheadOpening img').getBoundingClientRect(),b=document.querySelector('[data-skip]').getBoundingClientRect();return [i.left>=0,i.right<=innerWidth,i.top>=0,b.bottom<=innerHeight,b.height>=48,document.documentElement.scrollWidth<=innerWidth]});assert.deepEqual(r,Array(6).fill(true));
 }])
];
tests.push(
 ['film: starts silent, sound is a choice that is remembered, and it ends by itself',async open=>{
  const page=await start(open,'',{film:'ok'});await page.waitForFunction(()=>document.querySelector('#sofaheadOpening video')?.currentTime>.1);assert.equal((await video(page)).muted,true);const sound=page.locator('[data-sound]');assert.equal(await sound.innerText(),'🔇 Sound off');assert(await page.locator('#sofaheadOpening video').evaluate(v=>v.playsInline&&!v.controls));
  await sound.click();assert.equal((await video(page)).muted,false);assert.equal(await sound.getAttribute('aria-pressed'),'true');assert.equal(await page.evaluate(()=>localStorage.getItem('sofaheadOpeningSound')),'on');await gone(page,6000);assert.equal(await video(page),null,'stops and unloads');assert.deepEqual(page.problems,[]);
 }],
 ['film: when the browser refuses sound it plays silently and offers the button',async open=>{
  const page=await start(open,'',{film:'ok'},()=>{localStorage.setItem('sofaheadOpeningSound','on');const play=HTMLMediaElement.prototype.play;window.refused=0;HTMLMediaElement.prototype.play=function(){if(!this.muted){window.refused++;return Promise.reject(new DOMException('gesture','NotAllowedError'))}return play.call(this)}});
  await page.waitForFunction(()=>document.querySelector('#sofaheadOpening video')?.currentTime>.1);assert.equal(await page.evaluate(()=>window.refused),1);assert.equal((await video(page)).muted,true);assert.equal(await page.locator('[data-sound]').innerText(),'🔇 Sound off');assert.equal(await page.evaluate(()=>localStorage.getItem('sofaheadOpeningSound')),'on','the choice is kept');
 }],
 ['film: missing or slow never holds anyone up; a long film is cut off; reduced motion replays the still',async open=>{
  for(const film of ['broken','slow']){const page=await start(open,'',{film});await shown(page);await gone(page,4000);assert.deepEqual(page.problems,[])}
  const long=await start(open,'',{film:'ok',seconds:.2});await shown(long);await long.waitForFunction(()=>document.querySelector('#sofaheadOpening video')?.currentTime>.1);await gone(long,2600);
  const calm=await start(open,'',{film:'ok',reducedMotion:'reduce'});await never(calm);await calm.evaluate(()=>SofaHeadOpening.play());await shown(calm);assert.equal(await video(calm),null);assert(!calm.requests.some(u=>u.includes('test-film')));
 }]
);
run('opening',tests);
