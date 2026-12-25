const assert=require('node:assert/strict');
const fs=require('node:fs');
const repair=require('../admin/material-catalogue-repair.js');
const manifest=require('../data/material-catalogue-repair.json');
const rows=repair.validate(manifest);
for(const r of rows){
 const draft=!!r.expectedImages;
 const p={name:r.name,category:"Fabrics",storeSection:"materials",productType:"Fabric / Material",status:draft?"Draft":"Published",description:r.expectedDescription,images:r.expectedImages||[],imageSource:r.expectedImageSource||"",price:draft?null:5000,stockOnHand:draft?null:4,variants:draft?[]:[{price:5000}]};
 const patch=repair.patchFor(r,p,123);
 assert.ok(patch,r.id);
 assert.equal(patch.description,r.description);
 assert.equal(patch.status,draft?"Published":undefined);
 assert.ok(!("price" in patch)&&!("stockOnHand" in patch)&&!("sizes" in patch)&&!("variants" in patch));
 assert.equal(repair.patchFor(r,{...p,description:"edited"},123),null);
 assert.equal(repair.patchFor(r,{...p,status:"Archived"},123),null);
 if(draft){
  assert.equal(repair.patchFor(r,{...p,price:4000},123),null);
  const legacy={...p,price:0,salePrice:0,stockOnHand:0,quantity:0,storeSection:"",productType:undefined};
  const legacyPatch=repair.patchFor(r,legacy,123);
  assert.ok(legacyPatch,r.id+" accepts zero/missing legacy defaults");
  assert.ok(!("price" in legacyPatch)&&!("stockOnHand" in legacyPatch)&&!("storeSection" in legacyPatch)&&!("productType" in legacyPatch));
  assert.ok(repair.guardIssues(r,{...p,price:1},123).some(x=>x.includes("price")));
  assert.ok(repair.guardIssues(r,{...p,productType:"Custom Sewing"}).some(x=>x.includes("type")));
  assert.ok(repair.guardIssues(r,{...p,storeSection:"outfits"}).some(x=>x.includes("section")));
  assert.ok(repair.guardIssues(r,{...p,quantity:1}).some(x=>x.includes("quantity")));
  assert.ok(repair.guardIssues(r,{...p,images:["https://example.com/secret?token=abc"]}).some(x=>x.includes("non-local image path")));
  assert.ok(!repair.guardIssues(r,{...p,images:["https://example.com/secret?token=abc"]}).join(" ").includes("token"));
  assert.equal(repair.patchFor(r,{...p,price:"0"},123),null);
  assert.equal(repair.patchFor(r,{...p,category:"Agbada"},123),null);
  assert.equal(repair.patchFor(r,{...p,images:["unexpected.jpg"]},123),null);
  assert.equal(repair.patchFor(r,{...p,variants:[{}]},123),null);
 }
 if(r.expectedImageSource!==undefined){assert.equal(repair.patchFor(r,{...p,imageSource:"already supplied"},123),null);assert.equal(patch.image1,"assets/img/materials/sample-photo-pending.svg");}
 if(r.image)assert.ok(fs.existsSync(require('node:path').join(__dirname,'..',r.image)));
}
assert.throws(()=>repair.validate({...manifest,entries:rows.map((r,i)=>i===0?{...r,id:"high-target"}:r)}));
for(const r of rows.filter(x=>x.expectedImageSource!==undefined)) {
 const bad=structuredClone(manifest);bad.entries.find(x=>x.id===r.id).image="assets/img/materials/research/ankara.webp";
 assert.throws(()=>repair.validate(bad),/Invalid pending sample/);
}
const research=require('../admin/material-research-import.js');
const ankara=require('../data/material-research.draft.json').products.find(r=>r.id==="tf-research-ankara");
assert.ok(research.duplicate(ankara,{id:"nigerian-wax",data:()=>({name:"Nigerian Wax",category:"Fabrics"})}));
console.log("Catalogue repair guards, commerce preservation and duplicate alias assertions passed");
