const assert=require('assert/strict');
const {run,titles,api}=require('./regress-lib.cjs');
run('skip navigation',[
 ...[320,1920].map(width=>[`keyboard bypass at ${width}px`,async open=>{
  const page=await open({width,json:titles(),api:api()});
  await page.goto(page.origin+'/#/home');
  await page.ready();
  const skip=page.locator('#sofaheadSkipMain');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(()=>document.activeElement?.id),'sofaheadSkipMain','skip link is first focusable control');
  const bounds=await skip.boundingBox();assert(bounds&&bounds.y>=0&&bounds.y+bounds.height<=900,'focused link is visible');
  const before=await page.evaluate(()=>location.hash);
  await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(()=>document.activeElement?.id),'content','focus goes to main content');
  assert.equal(await page.evaluate(()=>location.hash),before,'route remains unchanged');
  await page.keyboard.press('Tab');
  assert(await page.evaluate(()=>document.querySelector('#content').contains(document.activeElement)),'next Tab stays in main content');
  assert.deepEqual(page.problems,[]);
 }]),
 ['direct Browse route remains intact',async open=>{
  const page=await open({width:390,json:titles(),api:api()});
  await page.goto(page.origin+'/#/on-demand');
  await page.ready();
  const before=await page.evaluate(()=>location.hash);
  const skip=page.locator('#sofaheadSkipMain');
  await skip.focus();await skip.press('Enter');
  assert.equal(await page.evaluate(()=>document.activeElement?.id),'content');
  assert.equal(await page.evaluate(()=>location.hash),before);
  assert.deepEqual(page.problems,[]);
 }]
]);
