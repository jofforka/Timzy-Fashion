const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),crypto=require('node:crypto');
const api=require('../admin/outfit-atelier-import.js'),manifest=require('../data/outfit-atelier.draft.json');
test('ten distinct self-hosted design concept images and physical tailoring descriptions',()=>{
 const rows=api.validate(manifest);assert.equal(rows.length,10);
 assert.equal(new Set(rows.map(row=>row.imageSource.outputSha256)).size,10);
 for(const row of rows){
  const bytes=fs.readFileSync(row.image1);assert.equal(bytes.toString('ascii',0,4),'RIFF');assert.equal(bytes.toString('ascii',8,12),'WEBP');
  assert.equal(bytes.length,row.imageSource.outputBytes);assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),row.imageSource.outputSha256);
  const doc=api.documentFor(row,0);assert.equal(doc.status,'Draft');assert.equal(doc.price,null);
  assert.equal(doc.salePrice,null);assert.equal(doc.stockOnHand,null);assert.equal(doc.sizes,'');assert.deepEqual(doc.variants,[]);
  assert.equal(doc.productType,'Custom Sewing');assert.equal(doc.measurementRequired,true);
  assert.match(doc.description,/AI-generated original design concept.*not a photograph of an actual Timzy garment/);
  assert.match(doc.fabricType,/Suggested fabric/);
 }
 for(const mutation of [{status:'Published'},{stockOnHand:1},{price:500},{sizes:'L'},{variants:[{}]},{image1:'https://unverified.example/concept.webp'},{storeSection:'materials'}]){
  const bad=structuredClone(manifest);Object.assign(bad.products[0],mutation);assert.throws(()=>api.validate(bad));
 }
 const duplicate=structuredClone(manifest);duplicate.products[1].name=duplicate.products[0].name;assert.throws(()=>api.validate(duplicate));
});
test('create-only skips ID, SKU and normalized name matches and preserves original records',async()=>{
 const rows=manifest.products;
 const map=new Map([[rows[0].id,{name:'Existing owner listing',status:'Published',price:100,stockOnHand:4}],['existing-sku',{sku:rows[1].sku.toLowerCase(),name:'Owner item',status:'Draft',price:500}],['name-match',{name:rows[2].name.toUpperCase(),status:'Published',price:800}]]);
 const before=structuredClone([...map]);
 const collection={get:async()=>({docs:[...map].map(([id,row])=>({id,data:()=>row}))}),doc:id=>id};
 const db={runTransaction:async work=>work({get:async id=>({exists:map.has(id)}),set:(id,value)=>{assert.ok(!map.has(id));map.set(id,value)}})};
 const args={db,collection,manifest,timestamp:()=>0,check:()=>{}};
 assert.deepEqual(await api.createOnly(args),{created:7,skipped:3});
 for(const [id,row] of before)assert.deepEqual(map.get(id),row);
 assert.deepEqual(await api.createOnly(args),{created:0,skipped:10});
 const lateRow=rows[3];
 const racing={db:{runTransaction:async work=>work({get:async id=>({exists:id===lateRow.id}),set:(id)=>assert.notEqual(id,lateRow.id)})},collection:{get:async()=>({docs:[]}),doc:id=>id},manifest,timestamp:()=>0,check:()=>{}};
 assert.deepEqual(await api.createOnly(racing),{created:9,skipped:1});
});
test('changed admin session prevents writes and rejects the import',async()=>{
 let checks=0;const args={db:{runTransaction:()=>{throw Error('transaction unexpectedly started')}},collection:{get:async()=>({docs:[]})},manifest,timestamp:()=>0,check:()=>{if(++checks===2)throw Error('Admin session changed.')}};
 await assert.rejects(api.createOnly(args),/Admin session changed/);
});
