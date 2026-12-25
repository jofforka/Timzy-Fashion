const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const crypto = require("node:crypto");
const api = require("../admin/material-research-import.js");
const manifest = require("../data/material-research.draft.json");

test("twelve sourcing-only references have matching local images, checksums and explicit licensing", () => {
 const rows = api.validate(manifest); assert.equal(rows.length,12);
 for (const row of rows) {
   const bytes = fs.readFileSync(row.image1);
   assert.equal(bytes.toString("ascii",0,4),"RIFF"); assert.equal(bytes.toString("ascii",8,12),"WEBP");
   assert.equal(crypto.createHash("sha256").update(bytes).digest("hex"),row.imageSource.outputSha256);
   assert.equal(bytes.length,row.imageSource.outputBytes);
   const doc=api.documentFor(row,"timestamp");
   assert.equal(doc.status,"Draft"); assert.equal(doc.price,null); assert.equal(doc.stockOnHand,null);
   assert.equal(doc.salePrice,null); assert.equal(doc.sizes,""); assert.deepEqual(doc.variants,[]);
   assert.match(doc.description,/not actual Timzy stock/); assert.ok(doc.description.includes(row.imageSource.licenseUrl));
 }
 for (const invalid of [{status:"Published"},{stockOnHand:1},{price:100},{image1:"https://untrusted.example/x.jpg"},{variants:[{}]}]) {
   const mutated=structuredClone(manifest); Object.assign(mutated.products[0],invalid);
   assert.throws(()=>api.validate(mutated));
 }
});

test("create-only transaction skips equivalent fabric candidates, preserves every existing document, and is idempotent", async () => {
 const map = new Map([["existing-aso-oke",{category:"Fabrics",name:"Premium Aso-Oke fabric",price:1000,status:"Published"}],["existing-brocade",{category:"Fabrics",name:"Luxury Brocade",status:"Draft",stockOnHand:9}],["other-ankara-dress",{category:"Outfits",name:"Ankara Dress",status:"Published"}]]);
 const original=structuredClone([...map]);
 const collection={get:async()=>({docs:[...map].map(([id,row])=>({id,data:()=>row}))}),doc:id=>id};
 const db={runTransaction:async work=>work({get:async id=>({exists:map.has(id)}),set:(id,value)=>{assert.ok(!map.has(id));map.set(id,value)}})};
 const args={db,collection,manifest,timestamp:()=>0,check:()=>{}};
 assert.deepEqual(await api.createOnly(args),{created:10,skipped:2});
 for (const [id,data] of original) assert.deepEqual(map.get(id),data);
 assert.deepEqual(await api.createOnly(args),{created:0,skipped:12});
 assert.equal(map.get("tf-research-ankara").status,"Draft");
 assert.ok(!map.has("tf-research-aso-oke")); assert.ok(!map.has("tf-research-jacquard"));
});


test("expanded batch preserves first-round drafts and existing Nigerian Wax; creates only six new private records", async () => {
 const prior = manifest.products.slice(0,6).filter(row=>row.id!=="tf-research-ankara");
 const docs = new Map(prior.map(row=>[row.id,api.documentFor(row,"existing")]));
 docs.set("original-nigerian-wax",{name:"Nigerian Wax",sku:"ORIGINAL",category:"Fabrics",status:"Published",price:7000});
 const before = structuredClone([...docs]);
 const collection={get:async()=>({docs:[...docs].map(([id,row])=>({id,data:()=>row}))}),doc:id=>id};
 const db={runTransaction:async work=>work({get:async id=>({exists:docs.has(id)}),set:(id,value)=>{assert.ok(!docs.has(id));docs.set(id,value)}})};
 const args={db,collection,manifest,timestamp:()=>0,check:()=>{}};
 assert.deepEqual(await api.createOnly(args),{created:6,skipped:6});
 assert.deepEqual(await api.createOnly(args),{created:0,skipped:12});
 for (const [id,data] of before) assert.deepEqual(docs.get(id),data);
 assert.ok(!docs.has("tf-research-ankara"));
 for (const row of manifest.products.slice(6)) {
   const written=docs.get(row.id); assert.equal(written.status,"Draft"); assert.equal(written.price,null);
   assert.equal(written.stockOnHand,null); assert.equal(written.image1,row.image1);
 }
 const bad=structuredClone(manifest); bad.products[11].aliases.push("corduroy");
 assert.throws(()=>api.validate(bad),/Duplicate research material/);
});
