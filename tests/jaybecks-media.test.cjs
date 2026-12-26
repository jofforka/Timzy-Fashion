const { test }=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const crypto=require('node:crypto');
const manifest=require('../data/jaybecks-media-sources.json');
test('all 42 authorized supplier photos are individually sourced and match their optimized bytes',()=>{
 assert.equal(manifest.media.length,42);
 assert.equal(new Set(manifest.media.map(p=>p.slug)).size,42);
 assert.equal(new Set(manifest.media.map(p=>p.asset)).size,42);
 for(const item of manifest.media){
   assert.match(item.asset,/^assets\/img\/material-references\/jaybecks\/[a-z0-9-]+\.webp$/);
   assert.match(item.source,/^https:\/\/jaybecksstore\.com\/wp-content\/uploads\//);
   assert(item.optimized_dimensions.every(n=>n>0&&n<=1050));
   const data=fs.readFileSync(item.asset);
   assert.equal(data.length,item.bytes); assert.equal(data.subarray(0,4).toString(),'RIFF');
   assert.equal(data.subarray(8,12).toString(),'WEBP');
   assert.equal(crypto.createHash('sha256').update(data).digest('hex'),item.sha256);
 }
});
