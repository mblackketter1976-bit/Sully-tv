// A doubled backslash inside a regex literal silently matches the wrong thing. This caught five live bugs.
const fs=require('fs'),assert=require('assert/strict');
const html=fs.readFileSync('index.html','utf8');
const bad=html.split('\n').flatMap((line,i)=>[...line.matchAll(/\\\\(?:u[0-9a-f]{4}|p\{|[bdswBDSW](?![a-z]))/gi)].map(m=>(i+1)+': '+line.slice(Math.max(0,m.index-30),m.index+20)));
assert.deepEqual(bad,[],'Double-escaped regex tokens');
console.log('PASS no double-escaped regex tokens in index.html');
