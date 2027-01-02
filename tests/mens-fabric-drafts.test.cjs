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
test("known existing private Isi Agu draft gets seven individually pictured options with commercial data preserved",()=>{
 const row=manifest.products.find(r=>r.id==="tf-men-isi-agu"),image="assets/img/material-references/isi-agu-print.jpg";
 const p={sku:"TF-FINAL-ISI-AGU-PRINT",name:"Isi Agu Lion-Head Printed Fabric",category:"Fabrics",status:"Draft",badge:"Reference image · enquiry only",
 price:15000,salePrice:16000,stockOnHand:null,images:[image],image1:image,imageSource:"Existing photo attribution",description:"Prior description",
 variants:["Cobalt blue (reference only)","Dark navy / black (reference only)","Scarlet red (reference only)"].map((color,i)=>({id:"old-"+i,color,image,price:1000+i,stockOnHand:null,sizes:[]}))};
 const patch=api.isiAguPatch(row,p,0);
 assert.equal(patch.variants.length,7);assert.equal(new Set(patch.variants.map(v=>v.image)).size,7);
 assert.equal(patch.images.length,8);assert(patch.images.includes(image));
 for(let i=0;i<3;i++){assert.deepEqual({...patch.variants[i],image,color:p.variants[i].color},p.variants[i]);assert.match(patch.variants[i].color,/^Lion head \| /);}
 for(const v of patch.variants.slice(3))assert.equal(v.price,null);
 assert(!("price" in patch));assert(!("salePrice" in patch));assert(!("status" in patch));
 assert(patch.imageSource.includes(p.imageSource));assert.equal(api.isiAguPatch(row,{...p,...patch},0),null);
 assert.equal(api.isiAguPatch(row,{...p,status:"Published"},0),null);
 assert.equal(api.isiAguPatch(row,{...p,variants:p.variants.map((v,i)=>i? v:{...v,stockOnHand:1})},0),null);
});

test("motif varieties and colour shades are separately grouped, with pictured options",()=>{
 const {variantGroups,variantParts,enquiryMessage,selection}=require("../assets/js/product-editorial.js");
 const isi=manifest.products.find(r=>r.id==="tf-men-isi-agu");
 const groups=variantGroups(isi.variants);
 assert.deepEqual(groups.map(g=>[g.name,g.options.length]),[["Lion head",3],["Elephant",2],["Tiger head",2]]);
 assert.equal(variantParts(isi.variants[3].color).shade,"Ivory & gold");
 assert.match(enquiryMessage(isi,selection(isi,3),"","","quote"),/Variety: Elephant\nColour: Ivory & gold/);
 assert.deepEqual(variantGroups(manifest.products.find(r=>r.id==="tf-men-cashmere").variants),[]);
});
