const fs = require('node:fs');
const assert = require('node:assert/strict');
const read = path => JSON.parse(fs.readFileSync(path, 'utf8'));
const catalog = read('data/free-source-titles.json');
const permissions = read('data/playback-permissions.json');
function pageURL(value, label) {
  const u = new URL(value);
  assert.equal(u.protocol, 'https:', label);
  assert.ok(!u.username && !u.password, label);
  assert.ok(!/\.(?:m3u8|mpd|mp4|webm|m4a|mp3|aac)(?:$|\?)/i.test(u.pathname + u.search) || (u.hostname === 'commons.wikimedia.org' && u.pathname.startsWith('/wiki/File:')), label + ' must be a source page, not a media URL');
  return u;
}
assert.ok(Array.isArray(catalog.items));
assert.equal(new Set(catalog.items.map(row => row.id)).size, catalog.items.length);
for (const row of catalog.items) {
  assert.ok(row.id && row.title && row.provider && row.access, 'Missing catalog identity or source label');
  const url = pageURL(row.url, row.id);
  assert.ok(!row.playback && !row.downloadUrl && !row.streamUrl, row.id + ' is link-only');
  if (row.linkPermissionEvidence && row.provider === 'PBS') {
    assert.equal(url.hostname, 'www.pbs.org');
    // A verified exact episode can be the public destination when a series landing page is unavailable.
    assert.ok(url.pathname.startsWith('/show/') || (url.pathname.startsWith('/video/') && row.url === row.source_url), row.id + ' must link to a PBS series or its exact reviewed episode');
    assert.equal(pageURL(row.source_url, row.id).hostname, 'www.pbs.org');
    assert.ok(new URL(row.source_url).pathname.startsWith('/video/'));
    assert.equal(pageURL(row.linkPermissionEvidence,row.id).hostname, 'help.pbs.org');
    assert.ok(row.availabilityChecked && row.rightsNote);
  }
}
assert.equal(permissions.mode, 'default-deny');
for (const row of permissions.externalChannels) {
  assert.equal(row.linkType, 'official-watch-page');
  pageURL(row.watchUrl, row.id);
  assert.ok(row.evidenceUrls?.length && row.reviewedAt);
}
console.log('Verified ' + catalog.items.length + ' unique link-only catalogue records and ' + permissions.externalChannels.length + ' official channel links. No media network requests.');
