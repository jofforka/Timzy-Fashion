const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),crypto=require("node:crypto");
const api=require("../admin/mens-fabric-drafts.js"),manifest=require("../data/mens-fabric-drafts.json");
const editor=require("../admin/catalogue-edit-policy.js");
test("21 male fabric families with 32 distinct, verified WebP sourcing illustrations; exclusions and named choices",()=>{
 const rows=api.validate(manifest);
 assert.equal(rows.length,21);
 assert(!rows.some(r=>/guinea brocade|gabardine|gambadin/i.test(r.name)));
 for(const row of rows){
  const d=api.documentFor(row,0);
  assert.equal(d.status,"Draft");assert.equal(d.price,null);assert.equal(d.stockOnHand,null);assert.equal(d.salePrice,null);
  assert.equal(d.badge,"Reference image · enquiry only");assert(!("aliases" in d));assert(!("id" in d));
  for(const file of d.images){
   const bytes=fs.readFileSync(file),expected=manifest.media[file];
   assert.equal(bytes.subarray(0,4).toString(),"RIFF");assert.equal(bytes.subarray(8,12).toString(),"WEBP");
   assert.equal(bytes.length,expected.bytes);assert.equal(crypto.createHash("sha256").update(bytes).digest("hex"),expected.sha256);
  }
 }
 assert.equal(rows.find(r=>r.id==="tf-men-isi-agu").variants.length,7);
 assert.equal(rows.find(r=>r.id==="tf-men-lining").variants.length,4);
 assert.equal(rows.find(r=>r.id==="tf-men-cashmere").variants.length,3);
 for(const patch of [{status:"Published"},{price:9000},{stockOnHand:1},{name:"Gabardine"}]){
   const bad=structuredClone(manifest);Object.assign(bad.products[0],patch);assert.throws(()=>api.validate(bad));
 }
 const bad=structuredClone(manifest);bad.products.at(-1).variants[0].price=9000;assert.throws(()=>api.validate(bad));
});
test("create-only batch preserves existing published materials and other records, enriches only empty safe draft, supports rerun",async()=>{
 const map=new Map([
  ["old-aso-oke",{name:"Classic Aso-Oke Fabric",category:"Fabrics",status:"Published",price:9000}],
  ["old-cashmere",{name:"Cashmere",category:"Fabrics",status:"Draft",price:null,stockOnHand:null,variants:[]}],
  ["old-lining",{name:"Tailoring Lining",category:"Fabrics",status:"Draft",price:1000,images:["actual.webp"],variants:[]}],
  ["unrelated",{name:"Isi Agu Shirt",category:"Outfits",status:"Published",price:12000}],
 ]);
 const original=structuredClone([...map]);
 const doc=id=>({id,data:()=>map.get(id),exists:map.has(id)});
 const collection={get:async()=>({docs:[...map.keys()].map(doc)}),doc:id=>({id})};
 const db={runTransaction:async fn=>fn({
  get:async ref=>doc(ref.id),
  set:(ref,d)=>{assert(!map.has(ref.id));map.set(ref.id,d)},
  update:(ref,d)=>{assert(map.has(ref.id));map.set(ref.id,{...map.get(ref.id),...d})}
 })};
 const args={db,collection,manifest,timestamp:()=>0,check:()=>{}};
 const r=await api.createOnly(args);
 assert.equal(r.created.length,18);assert.equal(r.enriched.length,1);assert.equal(r.skipped.length,2);
 assert.equal(map.get("old-cashmere").variants.length,3);assert.equal(map.get("old-cashmere").status,"Draft");assert.equal(map.get("old-cashmere").price,null);
 for(const [id,data] of original.filter(([id])=>id!=="old-cashmere"))assert.deepEqual(map.get(id),data);
 assert.equal(map.get("tf-men-isi-agu").variants.length,7);
 const again=await api.createOnly(args);
 assert.equal(again.created.length,0);assert.equal(again.enriched.length,0);assert.equal(again.skipped.length,21);
});
test("explicit variant prices can be saved independently, including intentional blank; existing price rules unchanged",()=>{
 assert.equal(editor.variantPrice({_priceEdited:true,price:2500},1000,null,false),2500);
 assert.equal(editor.variantPrice({_priceEdited:true,price:null},9000,7000,true),null);
 assert.equal(editor.variantPrice({price:3000},4000,4000,true),3000);
 assert.equal(editor.variantPrice({price:3000},5000,4000,true),5000);
 assert.throws(()=>editor.variantPrice({_priceEdited:true,price:0},null,null,false));
});
test("mens sourcing products stay unsellable until price and stock are confirmed",()=>{
 const row=api.documentFor(manifest.products.at(-1),0);
 assert(editor.canPublishMensFabric(row));
 assert(!editor.canPublishMensFabric({...row,status:"Published"}));
 const completed={...row,status:"Published",variants:row.variants.map(v=>({...v,price:5000,stockOnHand:0}))};
 assert(editor.canPublishMensFabric(completed));
 assert(!editor.canPublishMensFabric({...completed,variants:completed.variants.map((v,i)=>i===2?{...v,stockOnHand:null}:v)}));
});
