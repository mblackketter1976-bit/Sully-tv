const assert=require('assert/strict'),{run,api}=require('./regress-lib.cjs');
const start=async(open,hash='#/home',o={})=>{const page=await open({api:api(),width:1920,height:1080,...o});await page.goto(page.origin+'/'+hash);await page.ready();await page.locator('#content h1').first().waitFor();if(hash==='#/home')await page.getByRole('region',{name:'Free movies — scroll horizontally',exact:true}).waitFor();return page};
const active=page=>page.evaluate(()=>({id:document.activeElement.id,tag:document.activeElement.tagName,label:document.activeElement.getAttribute('aria-label')||document.activeElement.textContent.trim().slice(0,60),dialog:!!document.activeElement.closest('.sullyInfoOverlay'),dock:!!document.activeElement.closest('#sullyNavigationDock'),content:!!document.activeElement.closest('#content')}));
const keys=async(page,list)=>{for(const k of list)await page.keyboard.press(k)};
run('keyboard',[
 ['arrow keys can enter and leave the search box without Tab or Escape',async open=>{
  const page=await start(open);if(!await page.locator('#search').isVisible())await page.locator('#sullySearchToggle').click();await page.locator('#search').focus();await keys(page,['ArrowDown']);assert((await active(page)).content);
  if(!await page.locator('#search').isVisible())await page.locator('#sullySearchToggle').click();await page.locator('#search').focus();await page.keyboard.type('abc');await page.locator('#sullySuggestions .sullySuggestion').first().waitFor();await keys(page,['ArrowDown']);
  assert(await page.evaluate(()=>!!document.activeElement.closest('#sullySuggestions')),'Down reaches suggestions');
  if(!await page.locator('#search').isVisible())await page.locator('#sullySearchToggle').click();await page.locator('#search').focus();await page.locator('#search').evaluate(e=>e.setSelectionRange(3,3));await keys(page,['ArrowLeft']);assert.equal((await active(page)).id,'search','Cursor movement still works inside text');
  await keys(page,['ArrowRight','ArrowRight']);assert.equal((await active(page)).id,'sullySearchGo');
 }],
 ['a remote reaches the main menu from anywhere, and Down never gets stuck on it',async open=>{
  for(const [width,height] of [[1920,1080],[1280,720]]){
   const page=await start(open,'#/home',{width,height});await page.locator('.sullyHeroWatch').focus();
   for(let i=0;i<14;i++){await keys(page,['ArrowDown']);assert(!(await active(page)).dock,'Down moves through the page, not into the floating bar')}
   let n=0;do{await keys(page,['ArrowLeft']);n++}while(!(await active(page)).dock&&n<12);assert((await active(page)).dock,width+': '+n);
   assert.equal((await active(page)).id,'sullyHome');await keys(page,['ArrowRight','Enter']);await page.waitForFunction(()=>location.hash==='#/live');
  }
 }],
 ['every dialog keeps focus inside, closes on Escape and returns focus',async open=>{
  const page=await start(open),check=async name=>{
   const dialog=page.getByRole('dialog',{name});await dialog.waitFor();
   for(const k of ['Tab','Tab','Tab','Tab','Tab','Tab','Shift+Tab','Shift+Tab','ArrowDown','ArrowDown','ArrowDown','ArrowRight','ArrowUp','ArrowLeft']){await page.keyboard.press(k);assert((await active(page)).dialog,name+' lost focus on '+k)}
   await page.keyboard.press('Escape');await dialog.waitFor({state:'detached'});
  };
  const details=page.locator('.sullyProgramDetails').first();await details.focus();const label=await details.getAttribute('aria-label');await page.keyboard.press('Enter');await check('Title details');assert.equal((await active(page)).label,label);
  await page.evaluate(()=>{location.hash='#/live'});const info=page.locator('.sullyRoomChannelRail .sullyInfoBtn').first();await info.focus();const infoLabel=await info.getAttribute('aria-label');await page.keyboard.press('Enter');await check('Channel information');assert.equal((await active(page)).label,infoLabel);
  await page.evaluate(()=>sullyGuideProgramDetails(guideChannels[0],{title:'Fixture',start:new Date().toISOString(),end:new Date(Date.now()+6e5).toISOString()}));await check('Program details');
  await page.evaluate(()=>sullyProgramInfo({name:'Fixture'}));await page.locator('.sullyInfoOverlay').waitFor();await page.keyboard.press('Escape');assert.equal(await page.locator('.sullyInfoOverlay').count(),0);assert.deepEqual(page.problems,[]);
 }],
 ['TV remote Back keys close a dialog, then go back',async open=>{
  const page=await start(open);await page.locator('#sullyDemand').click();await page.locator('.sullyProgramDetails').first().click();await page.locator('.sullyInfoOverlay').waitFor();
  const back=code=>page.evaluate(c=>document.body.dispatchEvent(Object.defineProperty(new KeyboardEvent('keydown',{key:'Unidentified',bubbles:true,cancelable:true}),'keyCode',{value:c})),code);
  await back(10009);assert.equal(await page.locator('.sullyInfoOverlay').count(),0);assert.equal((await page.where()).hash,'#/on-demand');
  await back(461);await page.waitForFunction(()=>location.hash==='#/home');
 }],
 ['saving a channel or removing a title keeps the keyboard in place',async open=>{
  const page=await start(open,'#/live');const save=page.locator('.sullyRoomChannelRail .save').nth(2);await save.focus();await page.keyboard.press('Enter');assert.match((await active(page)).label,/^Remove from My List/);
  await page.evaluate(()=>{location.hash='#/home'});await page.locator('#content .sullyProgramSave').first().click();await page.locator('#sullySaved').click();
  const heart=page.locator('#content .sullyProgramSave').first();await heart.focus();await page.keyboard.press('Enter');assert.equal((await active(page)).tag,'H1');
 }],
 ['menus keep their native keys, and focus resumes after it is lost',async open=>{
  const page=await start(open,'#/on-demand');const genre=page.getByRole('combobox',{name:'Genre',exact:true});await genre.focus();const before=(await active(page)).label;await keys(page,['ArrowRight']);assert.notEqual((await active(page)).label,before);
  const spot=page.locator('.sullyProgramDetails').nth(3);await spot.focus();const label=(await active(page)).label;await page.evaluate(()=>document.activeElement.blur());await keys(page,['ArrowDown']);assert.equal((await active(page)).label,label);
 }]
]);
