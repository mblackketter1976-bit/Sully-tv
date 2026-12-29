const assert=require('assert/strict'),{run,api}=require('./regress-lib.cjs');
run('labels',[
 ['visible labels match what assistive technology announces',async open=>{
  const page=await open({api:api()});await page.goto(page.origin);await page.ready();
  for(const b of await page.locator('#sullyNavigationDock button,#flicktownGuideLaunch').all()){
   const [seen,named]=await b.evaluate(e=>{const c=e.cloneNode(true);c.querySelectorAll('[aria-hidden]').forEach(x=>x.remove());return [c.textContent.trim(),e.getAttribute('aria-label')]});
   assert(named.toLowerCase().includes(seen.toLowerCase()),seen+' / '+named);
  }
  await page.locator('#sullyDemand').click();assert((await page.locator('#sullyDemand').getAttribute('aria-label')).includes((await page.where()).h1),'The tab names the page it opens');
 }],
 ['a language filter says how many titles it left out and why',async open=>{
  const page=await open({api:api()});await page.goto(page.origin+'/#/on-demand/movie?lang=en');const note=page.locator('.flicktownLanguageNote');await note.waitFor();
  assert.match(await note.innerText(),/^\d+ more titles have no confirmed audio language/);await note.getByRole('button',{name:'Show them'}).click();
  await page.getByRole('link',{name:'Open Charade on Tubi'}).waitFor();assert.equal(await note.isVisible(),false);
 }],
 ['navigation labels fit on small phones',async open=>{
  for(const width of [320,360,390]){const page=await open({api:api(),width});await page.goto(page.origin);await page.ready();
   assert(await page.evaluate(()=>[...document.querySelectorAll('#sullyNavigationDock button')].every(b=>b.scrollWidth<=b.clientWidth+1)&&(()=>{const r=document.createRange();r.selectNodeContents(document.querySelector('#sullyDemand').lastChild);return r.getClientRects().length===1})()&&document.documentElement.scrollWidth<=innerWidth),String(width));}
 }]
]);
