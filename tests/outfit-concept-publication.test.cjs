const {test}=require('node:test');const assert=require('node:assert/strict');
const api=require('../admin/outfit-concept-publication.js');
function fixture(r){return {name:r.name,category:r.category,sku:r.sku,storeSection:"outfits",productType:"Custom Sewing",status:"Draft",price:null,salePrice:null,stockOnHand:null,sizes:"Custom",color:r.color,fabricType:r.fabricType,measurementRequired:true,description:r.oldDescription,images:[r.url],image1:r.url,variants:[],badge:""};}
test("exact six illustrative concepts only; no commerce writes",()=>{
 assert.equal(api.rows.length,6);
 for(const r of api.rows){
  const p=fixture(r),patch=api.patchFor(r,p,123);
  assert.deepEqual(Object.keys(patch).sort(),["badge","description","status","updatedAt"]);
  assert.equal(patch.status,"Published");assert.equal(patch.badge,api.badge);
  assert.match(patch.description,/not a photograph of a finished garment/);
  assert.ok(api.patchFor(r,{...p,price:0,stockOnHand:0},123));
  for(const changed of [{status:"Published"},{category:"Fabrics"},{name:"Other"},{price:10},{stockOnHand:1},{variants:[{}]},{sizes:"XL"},{image1:"https://example.com/other.webp"},{description:"edited"}])assert.equal(api.patchFor(r,{...p,...changed},123),null);
 }
});
test("transaction reads exact six IDs, updates guarded records only and is idempotent",async()=>{
 const data=Object.fromEntries(api.rows.map(r=>[r.id,fixture(r)]));
 data[api.rows[0].id].price=1000;
 const db={runTransaction:async fn=>fn({get:async id=>({exists:!!data[id],data:()=>data[id]}),update:(id,patch)=>{data[id]={...data[id],...patch};}})};
 const args={db,collection:{doc:id=>id},check:()=>{},timestamp:()=>123};
 let result=await api.publishExisting(args);
 assert.equal(result.updated.length,5);assert.match(result.diagnostics[api.rows[0].id].join(","),/confirmed price/);
 assert.equal(data[api.rows[0].id].status,"Draft");
 result=await api.publishExisting(args);assert.equal(result.updated.length,0);
 assert.equal(result.diagnostics[api.rows[1].id][0],"already applied");
});
