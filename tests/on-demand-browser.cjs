// Run from the repository root. All requests stay local. Optional playback uses
// pre-verified moby.webm and girl.webm files in SULLY_TEST_MEDIA_DIR.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { chromium, devices } = require('playwright');

const catalog = require('../data/legal-library.json').items;
const films = new Map();
const mediaDir = process.env.SULLY_TEST_MEDIA_DIR;
const origin = 'https://sully.test';
const assets = new Set(['/data/legal-library.json', '/data/provider-titles.json',
                        '/data/archive-titles.json', '/data/tv-guide.json']);

async function checkFile(file, edition) {
  assert.equal(fs.statSync(file).size, edition.bytes);
  const hash = crypto.createHash('sha256');
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
  assert.equal(hash.digest('hex'), edition.sha256);
}

function serveRange(route, { file, edition }) {
  const request = route.request();
  const match = /^bytes=(\d+)-(\d*)$/.exec(request.headers().range || 'bytes=0-');
  const size = edition.bytes;
  if (!match || +match[1] >= size) return route.fulfill({status:416});
  const start = +match[1];
  const end = Math.min(size - 1, match[2] ? +match[2] : size - 1, start + 2097151);
  const bytes = Buffer.alloc(end - start + 1);
  const fd = fs.openSync(file, 'r');
  try { assert.equal(fs.readSync(fd, bytes, 0, bytes.length, start), bytes.length); }
  finally { fs.closeSync(fd); }
  return route.fulfill({status:206, contentType:'video/webm', body:bytes, headers:{
    'accept-ranges':'bytes', 'content-range':'bytes '+start+'-'+end+'/'+size
  }});
}

async function intercept(route) {
  const url = new URL(route.request().url());
  if (films.has(url.href)) return serveRange(route, films.get(url.href));
  if (url.origin === origin) {
    if (url.pathname === '/') return route.fulfill({path:'index.html',contentType:'text/html'});
    if (assets.has(url.pathname)) return route.fulfill({path:'.'+url.pathname,contentType:'application/json'});
  }
  if (url.hostname === 'iptv-org.github.io') return route.fulfill({json:[]});
  return route.abort();
}

async function play(page, film) {
  const card = page.locator('.sullyCleanProgram').filter({hasText:film.title});
  assert.match(await card.innerText(), /English audio.*U.S. public domain/);
  await card.locator('button').click();
  const video = page.locator('.sullyInfoPanel video');
  assert.equal(await video.getAttribute('src'), film.playback.url);
  const source = page.locator('.sullyInfoPanel a');
  assert.equal(await source.getAttribute('href'), film.rights.source);
  if (mediaDir) {
    await video.evaluate(v => v.play());
    await page.waitForFunction(() => document.querySelector('.sullyInfoPanel video').currentTime > 1);
    const result = await video.evaluate(v => ({
      duration:Math.round(v.duration), audio:v.webkitAudioDecodedByteCount,
      width:v.videoWidth, frames:v.getVideoPlaybackQuality().totalVideoFrames
    }));
    assert.equal(result.duration, film.durationSeconds);
    assert(result.width > 0 && result.frames > 0 && result.audio > 0);
    await video.evaluate(v => {v.currentTime=v.duration-2;});
    await page.waitForFunction(() => document.querySelector('.sullyInfoPanel video').ended);
  } else {
    await page.locator('.sullyInfoPanel [role=status]:visible').waitFor();
  }
  await page.locator('.sullyInfoClose').click();
  assert.equal(await video.count(),0);
}

(async () => {
  const selected = [];
  for (const [id,name] of [['commons:184762716','moby'],['commons:202804898','girl']]) {
    const film = catalog.find(item => item.id === id);
    selected.push(film);
    if (mediaDir) {
      const file = path.join(mediaDir, name+'.webm');
      await checkFile(file, film.edition);
      films.set(film.playback.url,{file, edition:film.edition});
    }
  }
  const browser = await chromium.launch({executablePath:process.env.SULLY_TEST_CHROMIUM || undefined});
  try {
    for (const [label,settings] of [['desktop',{viewport:{width:1440,height:900}}],['mobile',devices['Pixel 7']]]) {
      const page = await browser.newPage({...settings,serviceWorkers:'block'});
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.route('**/*',intercept);
      await page.goto(origin);
      await page.waitForFunction(() => typeof sullyCategory === 'function');
      await page.evaluate(() => sullyCategory('🍿 On Demand'));
      const chips = page.locator('.sullyDemandTabs');
      await chips.getByText('Movies',{exact:true}).click();
      const silent = page.locator('.sullyCleanProgram').filter({hasText:'Safety Last'});
      assert.match(await silent.innerText(), /No audio track/);
      for (const film of selected) await play(page,film);
      await chips.getByText('Provider links',{exact:true}).click();
      for (const title of ['The Hitch-Hiker','Paywall','Why NATO','The WAC Is a Soldier']) {
        const card = page.locator('.sullyCleanProgram').filter({hasText:title});
        assert.equal(await card.locator('a[target=_blank]').count(),1,title);
        assert.equal(await card.locator('button,video').count(),0);
      }
      assert.equal(await page.locator('.sullyCleanProgram').filter({hasText:'Moby Dick'}).count(),0);
      assert.deepEqual(errors, []);
      console.log('PASS',label,mediaDir?'verified playback':'unavailable stream fallback','and provider separation');
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => {console.error(error);process.exitCode=1;});
