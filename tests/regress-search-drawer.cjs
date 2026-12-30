const assert=require('assert/strict'),{run,api,titles}=require('./regress-lib.cjs');
const check=async page=>{
 const l=await page.evaluate(()=>{
  const rect=e=>{const r=e.getBoundingClientRect();return {x:r.left,y:r.top,r:r.right,b:r.bottom,w:r.width,h:r.height}};
  const els=['.sofaheadMascot','.sofaheadWordmark','#flicktownGuideLaunch','#flicktownLunaLink','#sullySearchToggle','#sofaheadHelp','#sullyBack','#sullySearchForm'].map(s=>document.querySelector(s)).filter(e=>e.getClientRects().length);
  const b=els.map(rect),overlap=b.some((a,i)=>b.some((c,j)=>j>i&&a.x<c.r-1&&a.r>c.x+1&&a.y<c.b-1&&a.b>c.y+1));
  return {width:innerWidth,overlap,overflow:document.documentElement.scrollWidth>innerWidth,boxes:b,images:[...document.querySelectorAll('.sofaheadLogo img')].every(e=>e.complete&&e.naturalWidth>0&&e.getBoundingClientRect().width>=30)};
 });assert(!l.overlap&&!l.overflow&&l.images,JSON.stringify(l));
};
run('search drawer',[
 ['closed logo and magnifier fit on phone, Fold, tablet and desktop; open search never overlaps',async open=>{
  const page=await open({api:api(),json:titles(),width:390,height:900});await page.goto(page.origin+'/#/home');await page.ready();
  const t=page.locator('#sullySearchToggle'),form=page.locator('#sullySearchForm');
  for(const w of [320,344,360,375,390,412,430,540,600,768,820,1024,1280,1440,1920]){
   await page.setViewportSize({width:w,height:900});assert.equal(await form.isVisible(),false);await check(page);
   await t.click();assert(await form.isVisible());assert.equal(await t.getAttribute('aria-expanded'),'true');assert.equal(await page.evaluate(()=>document.activeElement.id),'search');await check(page);
   await page.keyboard.press('Escape');assert.equal(await form.isVisible(),false);assert.equal(await page.evaluate(()=>document.activeElement.id),'sullySearchToggle');
  }
 }],
 ['search opens from icon, submits, preserves results underneath and protects query privacy',async open=>{
  const page=await open({api:api(),json:titles(),width:360,height:800});await page.goto(page.origin+'/#/home');await page.ready();
  const t=page.getByRole('button',{name:'Open search'});await t.click();await page.locator('#search').fill('Fresh Tubi Film');await page.locator('#search').press('Enter');
  await page.getByRole('heading',{name:'Search: Fresh Tubi Film'}).waitFor();
  assert(await page.locator('#sullySearchForm').isVisible());await check(page);assert(!decodeURIComponent(await page.evaluate(()=>location.href)).includes('Fresh Tubi Film'));await page.locator('#sullyHome').click();assert.equal(await page.locator('#sullySearchForm').isVisible(),false);
 }]
]);
