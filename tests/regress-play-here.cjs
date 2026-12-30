const assert=require('assert/strict');
const {run,titles,api,read}=require('./regress-lib.cjs');
const permissions=read('data/playback-permissions.json');
function fixture(approved){
 const json=titles(new Date().toISOString().slice(0,10));
 const source='https://example.test/approved-license',media='https://example.test/approved.mp4';
 const item={id:'direct-fixture',title:'Approved Local Film',kind:'movie',year:2021,genres:['Comedy'],language:'en',status:'verified',rights:{source,basis:'test fixture only'},playback:{url:media},durationSeconds:1800};
 json['/data/legal-library.json']={items:[item,{...item,id:'not-approved',title:'Unapproved Local Film'},{...item,id:'pending-fixture',title:'Pending Local Film',status:'pending'}]};
 json['/data/playback-permissions.json']={...permissions,direct:approved?[{kind:'on-demand',id:item.id,sourceUrl:media,reviewedAt:'2026-01-01',rightsStatus:'approved',streamingAllowed:true,commercialAllowed:true,territory:'worldwide',musicStatus:'none',licensor:'Test fixture',attribution:'Test only',evidenceUrls:[source],licenseUrl:source},{kind:'on-demand',id:'pending-fixture',sourceUrl:media,reviewedAt:'2026-01-01',rightsStatus:'approved',streamingAllowed:true,commercialAllowed:true,territory:'worldwide',musicStatus:'none',licensor:'Test fixture',attribution:'Test only',evidenceUrls:[source],licenseUrl:source}]:[]};
 return json;
}
async function search(page,q){
 if(!await page.locator('#search').isVisible())await page.locator('#sullySearchToggle').click();
 const input=page.locator('#search');await input.fill(q);await input.press('Enter');
 await page.getByRole('heading',{name:'Search: '+q,exact:true}).waitFor();
 assert(!(await page.evaluate(()=>decodeURIComponent(location.href))).includes(q),'private search not in URL');
}
async function layout(page){
 const slots=await page.evaluate(()=>{
 const nodes=['header .logo','#sullySearchToggle','#sofaheadPlayHere'].map(s=>document.querySelector(s));
 const rects=nodes.map(e=>e.getBoundingClientRect());
 return {overflow:document.documentElement.scrollWidth>innerWidth,inside:rects.every(r=>r.left>=0&&r.right<=innerWidth+1&&r.width>0),overlap:rects.some((a,i)=>rects.some((b,j)=>i<j&&a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top)),adjacent:Math.abs(rects[1].top-rects[2].top)<4,hit:rects[2].height>=44};
 });
 assert(!slots.overflow&&slots.inside&&!slots.overlap&&slots.adjacent&&slots.hit,JSON.stringify(slots));
}
async function noViewingLinks(page){
 assert.equal(await page.locator('#content a[href^="https://"]:visible').count(),0,'no external viewing links in filtered view');
 assert.equal(await page.locator('#content .sullyProgramPlay[href]:visible').count(),0);
}
run('Play here',[
 ...[320,390,768,1920].map(width=>['default off, zero approved, header and restore at '+width+'px',async open=>{
  const page=await open({width,api:api(),json:fixture(false)});
  await page.goto(page.origin+'/#/on-demand');await page.ready();
  const toggle=page.getByRole('button',{name:'Play here',exact:true});assert.equal(await toggle.getAttribute('aria-pressed'),'false');
  const card=page.getByRole('link',{name:'Open Fresh Tubi Film on Tubi',exact:true});await card.waitFor();
  await layout(page);await toggle.focus();await toggle.press('Enter');
  assert.equal(await toggle.getAttribute('aria-pressed'),'true');
  await page.getByText(/No approved in-site titles are available yet/).waitFor();
  await noViewingLinks(page);await layout(page);
  await page.locator('#sullyHome').click();await page.getByText(/No approved in-site titles are available yet/).waitFor();await noViewingLinks(page);
  await search(page,'Fresh Tubi Film');await page.getByText(/No approved in-site titles are available yet/).waitFor();await noViewingLinks(page);
  await layout(page);assert.equal(await page.getByRole('button',{name:'Search more providers'}).count(),0);
  await toggle.click();assert.equal(await toggle.getAttribute('aria-pressed'),'false');await card.waitFor();
  await toggle.click();await page.getByText(/No approved in-site titles are available yet/).waitFor();
  await page.goto(page.origin+'/#/on-demand');await page.ready();assert.equal(await toggle.getAttribute('aria-pressed'),'true');
  await page.getByText(/No approved in-site titles are available yet/).waitFor();
  await page.getByRole('button',{name:'Show all titles',exact:true}).click();await card.waitFor();
  assert.equal(await toggle.getAttribute('aria-pressed'),'false');
  assert.deepEqual(page.problems,[]);
 }]),
 ...[320,1920].map(width=>['approved direct fixture, no redirect or unapproved fixture at '+width+'px',async open=>{
  const page=await open({width,api:api(),json:fixture(true)});
  await page.goto(page.origin+'/#/on-demand');await page.ready();
  const direct=page.getByRole('button',{name:'Watch Approved Local Film',exact:true});
  await direct.waitFor();const toggle=page.getByRole('button',{name:'Play here',exact:true});await toggle.click();
  await direct.waitFor();await noViewingLinks(page);
  assert.equal(await page.getByText('Unapproved Local Film',{exact:true}).count(),0);
  assert.equal(await page.getByText('Pending Local Film',{exact:true}).count(),0);
  await direct.click();const modal=page.getByRole('dialog',{name:'Video player'});await modal.waitFor();assert.equal(await modal.locator('video').getAttribute('src'),'https://example.test/approved.mp4');await modal.getByRole('button',{name:/Close/}).click();
  await page.locator('#sullyHome').click();await direct.waitFor();await noViewingLinks(page);
  await search(page,'Approved Local Film');await direct.waitFor();await noViewingLinks(page);
  await search(page,'Fresh Tubi Film');await page.getByText(/No approved in-site titles match this view/).waitFor();await noViewingLinks(page);
  await page.goto(page.origin+'/#/guide');await page.getByText(/This section is hidden in Play here mode/).waitFor();await noViewingLinks(page);
  await page.getByRole('button',{name:'Browse Play here'}).click();await direct.waitFor();await noViewingLinks(page);
  await page.goto(page.origin+'/#/couch');const couch=page.locator('#sofaheadCouchPlayHere');await couch.waitFor();assert.equal(await couch.getAttribute('aria-pressed'),'true');const tile=page.locator('.couchTile').filter({hasText:'Approved Local Film'}).first();await tile.waitFor();await noViewingLinks(page);assert.equal(await page.locator('.couchTile').filter({hasText:'Fresh Tubi Film'}).count(),0);await couch.focus();await couch.press('Enter');await page.locator('.couchTile').filter({hasText:'Fresh Tubi Film'}).first().waitFor();assert.equal(await couch.getAttribute('aria-pressed'),'false');
  assert.deepEqual(page.problems,[]);
 }])
]);
