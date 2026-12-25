const assert=require('node:assert/strict');
const fs=require('node:fs');
const repair=require('../admin/material-catalogue-repair.js');
const manifest=require('../data/material-catalogue-repair.json');
const rows=repair.validate(manifest);
for(const r of rows){
 const draft=!!r.expectedImages;
 const p={name:r.name,category:"Fabrics",storeSection:"materials",productType:"Fabric / Material",status:draft?"Draft":"Published",description:r.expectedDescription,images:r.expectedImages||[],price:draft?null:5000,stockOnHand:draft?null:4,variants:draft?[]:[{price:5000}]};
 const patch=repair.patchFor(r,p,123);
 assert.ok(patch,r.id);
 assert.equal(patch.description,r.description);
 assert.equal(patch.status,draft?"Published":undefined);
 assert.ok(!("price" in patch)&&!("stockOnHand" in patch)&&!("sizes" in patch)&&!("variants" in patch));
 assert.equal(repair.patchFor(r,{...p,description:"edited"},123),null);
 assert.equal(repair.patchFor(r,{...p,status:"Archived"},123),null);
 if(draft){
  assert.equal(repair.patchFor(r,{...p,price:4000},123),null);
  assert.equal(repair.patchFor(r,{...p,images:["unexpected.jpg"]},123),null);
  assert.equal(repair.patchFor(r,{...p,variants:[{}]},123),null);
 }
 if(r.image)assert.ok(fs.existsSync(require('node:path').join(__dirname,'..',r.image)));
}
assert.throws(()=>repair.validate({...manifest,entries:rows.map((r,i)=>i===0?{...r,id:"high-target"}:r)}));
const research=require('../admin/material-research-import.js');
const ankara=require('../data/material-research.draft.json').products.find(r=>r.id==="tf-research-ankara");
assert.ok(research.duplicate(ankara,{id:"nigerian-wax",data:()=>({name:"Nigerian Wax",category:"Fabrics"})}));
console.log("Catalogue repair guards, commerce preservation and duplicate alias assertions passed");
