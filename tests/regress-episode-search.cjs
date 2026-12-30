const assert=require('assert/strict');
const {run,titles,api,read}=require('./regress-lib.cjs');
const catalogue=read('data/free-source-titles.json').items;
const episodes=[
 ['pbs-series-outscider-classroom','OutSCIder Classroom','Saguaro National Park','https://www.pbs.org/video/saguaro-national-park-6svrxm/'],
 ['pbs-series-untamed-wildlife','Untamed (wildlife series)','Bats','https://www.pbs.org/video/bats-TyNVCR/']
];
const generic=catalogue.find(i=>i.id==='pbs-series-your-fantastic-mind');
const selected=episodes.map(([id])=>catalogue.find(i=>i.id===id));
assert(selected.every(Boolean)&&generic,'real curated PBS regression records exist');
assert(selected.every((i,n)=>i.title===episodes[n][1]&&i.url===episodes[n][3]&&i.source_url===i.url));
function fixture(){
 const data=titles();data['/data/free-source-titles.json'].items.push(...selected,generic);
 return data;
}
async function searchBox(page){
 if(!await page.locator('#search').isVisible())await page.locator('#sullySearchToggle').click();
 return page.locator('#search');
}
async function checkCard(page,record){
 const [,series,episode,url]=record;
 const link=page.getByRole('link',{name:'Open '+series+' on PBS — episode: '+episode,exact:true});
 await link.waitFor();
 assert.equal(await link.getAttribute('href'),url);
 assert.equal(await link.getAttribute('target'),'_blank');
 assert.match(await link.getAttribute('rel'),/noopener noreferrer/);
 const card=page.locator('article.sullyCinematicProgram').filter({has:link});
 const subtitle=card.getByText('Episode: '+episode,{exact:true});
 assert(await subtitle.isVisible(),'episode label visible on result card');
 assert(await card.getByRole('button',{name:'Save to My List: '+series}).isVisible(),'series identity preserved');
 assert(await card.getByRole('button',{name:'Details about '+series}).isVisible());
 const bounds=await subtitle.boundingBox(),parent=await card.boundingBox();
 assert(bounds&&parent&&bounds.x>=parent.x-1&&bounds.x+bounds.width<=parent.x+parent.width+1,'subtitle fits card');
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'no page horizontal overflow');
 return card;
}
run('episode search',[
 ...[320,1920].map(width=>['Browse and global episode + series searches at '+width+'px',async open=>{
  const page=await open({width,api:api(),json:fixture()});
  await page.goto(page.origin+'/#/on-demand');await page.ready();
  const inventory=page.locator('#content p.muted').filter({hasText:/\d+ titles? · \d+ play here/});
  await inventory.waitFor();
  const initial=(await inventory.innerText()).match(/^\d+ titles?/);assert(initial,'inventory count displayed');
  for(const record of episodes){
   for(const query of [record[2],record[1]]){
    let input=await searchBox(page);await input.fill(query);
    await checkCard(page,record);
    assert.match(await inventory.innerText(),/^1 title\b/);
   }
  }
  await (await searchBox(page)).fill('');
  await inventory.filter({hasText:new RegExp('^'+initial[0]+' ·')}).waitFor();
  assert((await inventory.innerText()).startsWith(initial[0]),'clearing query restores original catalogue count');
  // A generic show landing page must not be presented as an exact episode link.
  await (await searchBox(page)).fill('Your Fantastic Mind');
  const genericCard=page.locator('article.sullyCinematicProgram').filter({has:page.getByRole('link',{name:'Open Your Fantastic Mind on PBS',exact:true})});
  await genericCard.waitFor();assert.equal(await genericCard.locator('.sullyProgramEpisode').count(),0);
  await (await searchBox(page)).fill('New Paths Forward');
  await inventory.filter({hasText:/^0 titles\b/}).waitFor();
  assert.match(await inventory.innerText(),/^0 titles\b/);
  // Submit through the real header magnifier / Enter, not direct internal helpers.
  await page.locator('#sullyHome').click();
  const before=await page.evaluate(()=>location.hash);
  await page.locator('#sofaheadSkipMain').focus();await page.locator('#sofaheadSkipMain').press('Enter');
  assert.equal(await page.evaluate(()=>document.activeElement?.id),'content');
  assert.equal(await page.evaluate(()=>location.hash),before);
  for(const record of episodes){
   for(const query of [record[2],record[1]]){
    const input=await searchBox(page);await input.fill(query);
    await input.press('Enter');
    await page.getByRole('heading',{name:'Search: '+query,exact:true}).waitFor();
    const card=await checkCard(page,record);
    await card.getByRole('button',{name:'Details about '+record[1]}).click();
    const dialog=page.getByRole('dialog',{name:'Title details'});
    assert(await dialog.getByText('Episode: '+record[2],{exact:true}).isVisible());
    assert(await dialog.getByRole('heading',{name:record[1],exact:true}).isVisible());
    const provider=dialog.getByRole('link',{name:/Open PBS/});assert.equal(await provider.getAttribute('href'),record[3]);
    await dialog.getByRole('button',{name:/Close/}).click();
    assert(!decodeURIComponent(await page.evaluate(()=>location.href)).includes(query),'private search stays off URL');
   }
  }
  assert.deepEqual(page.problems,[]);
 }]),
 ['SofaHead Guide exact episode query retains verified provider link',async open=>{
  const page=await open({width:390,api:api(),json:fixture()});
  await page.goto(page.origin+'/#/home');await page.ready();
  await page.locator('#flicktownGuideLaunch').click();
  const input=page.locator('#flicktownGuideInput');await input.fill('Saguaro National Park');await input.press('Enter');
  const result=page.locator('.flicktownGuideResult').filter({hasText:'OutSCIder Classroom'});await result.waitFor();
  assert(await result.getByText('Episode: Saguaro National Park',{exact:true}).isVisible());
  assert.equal(await result.getByRole('link',{name:/Open PBS/}).getAttribute('href'),episodes[0][3]);
  assert.match(await page.locator('.flicktownGuideLog').innerText(),/I found 1 matching catalog listing/);
  assert.deepEqual(page.problems,[]);
 }]
]);
