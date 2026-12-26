const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),crypto=require('node:crypto');
const api=require('../admin/catalogue-finalization.js');
const manifest=require('../data/final-catalogue-references.json');

function mock(initial=[]){
 const docs=new Map(initial);
 const collection={get:async()=>({docs:[...docs].map(([id,data])=>({id,data:()=>data}))}),doc:id=>id};
 const db={runTransaction:async fn=>fn({
  get:async id=>({exists:docs.has(id),data:()=>docs.get(id)}),
  set:(id,value)=>{assert(!docs.has(id));docs.set(id,value);},
  update:(id,patch)=>{assert(docs.has(id));docs.set(id,{...docs.get(id),...patch});}
 })};
 return {docs,collection,db,manifest,check:()=>{},timestamp:()=>1};
}

test('all nine draft entries have verified repository reference bytes and licensed credits',()=>{
 const m=api.validate(manifest);assert.equal(m.drafts.length,9);assert.equal(m.references.length,2);
 for(const r of [...m.drafts,...m.references]){
  const data=fs.readFileSync(r.asset.path);
  assert.equal(data.length,r.asset.bytes);
  assert.equal(crypto.createHash('sha256').update(data).digest('hex'),r.asset.sha256);
  if(r.asset.path.endsWith('.jpg'))assert.equal(data.subarray(0,2).toString('hex'),'ffd8');
  else assert.equal(data.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.match(r.asset.licenseUrl,/creativecommons\.org/);
 }
 for(const row of m.drafts){
   const doc=api.documentFor(row,0);assert.equal(doc.status,'Draft');assert.equal(doc.price,null);
   assert.equal(doc.salePrice,null);assert.equal(doc.stockOnHand,null);assert.equal(doc.sizes,'');
   assert.equal(doc.badge,'Reference image · enquiry only');assert.match(doc.description,/not actual Timzy stock/);
   assert.ok(doc.description.includes(row.asset.sourcePage));assert.ok(doc.imageSource.includes(row.asset.licenseUrl));
 }
 const isi=api.documentFor(m.drafts.find(x=>x.id==='tf-final-isi-agu-print'),0);
 assert.equal(isi.variants.length,3);
 assert(isi.variants.every(v=>v.stockOnHand===null&&v.price===null&&v.sizes.length===0&&v.color.includes('reference only')));
 assert.equal(m.drafts.filter(x=>x.section==='outfits').length,1);
 const bad=structuredClone(m);bad.drafts[0].asset.path='https://bad.example/img.png';assert.throws(()=>api.validate(bad));
});

test('create-only draft import deduplicates actual material names and preserves existing priced records',async()=>{
 const original={name:'Original Isiagu Material',category:'Fabrics',price:8000,status:'Published'};
 const outfit={name:'Heritage Isi Agu',category:'Outfits',status:'Published',price:null};
 const g=mock([['owner-isi',original],['tf-concept-001',outfit]]);
 assert.equal((await api.createOnly(g)).created.length,8);
 assert.equal((await api.createOnly(g)).created.length,0);
 assert.deepEqual(g.docs.get('owner-isi'),original);assert.deepEqual(g.docs.get('tf-concept-001'),outfit);
 assert(!g.docs.has('tf-final-isi-agu-print'));
 assert([...g.docs].filter(([id])=>id.startsWith('tf-final-')).every(([,p])=>p.status==='Draft'&&p.price===null));
});

test('exact legacy repair mutates only verified stale merchant metadata; preserves prices, sizes and stock, skips changed fields',async()=>{
 const fixtures=api.outfitRows.map(row=>[row.id,{...Object.fromEntries(Object.entries(row).filter(([k])=>!['id','newTags'].includes(k))),category:'Agbada',storeSection:'outfits',productType:'Custom Sewing',sizes:'Custom',status:'Published',variants:[],stockOnHand:null,images:['owner-garment.jpg'],instagramVideoUrl:'owner-video',measurementRequired:true}]);
 const wax=api.pendingRows.map(row=>[row.id,{name:row.name,description:row.description,imageSource:row.imageSource,category:'Fabrics',storeSection:'materials',productType:'Fabric / Material',status:'Published',price:null,salePrice:null,stockOnHand:null,images:[api.placeholder],image1:api.placeholder,image:"../"+api.placeholder,image2:api.placeholder,variants:[]}]);
 const changed=fixtures[2][1];changed.price+=500;
 const g=mock([...fixtures,...wax,['unrelated',{name:'Owner product',status:'Draft',price:1000}]]);
 const before=structuredClone([...g.docs]);
 const result=await api.repair(g);
 assert.equal(result.updated.length,5);assert.deepEqual(result.skipped,[fixtures[2][0]]);
 for(const [id,p] of before){
  const after=g.docs.get(id);const row=api.outfitRows.find(r=>r.id===id);const ref=manifest.references.find(r=>r.id===id);
  if(id===fixtures[2][0]||(!row&&!ref)){assert.deepEqual(after,p);continue;}
  if(row){const allowed=['fabricType','materialProductId','tags','updatedAt'];
   assert.equal(after.fabricType,'Fabric type to be confirmed by studio');assert.equal(after.materialProductId,'');
   assert(Object.keys(after).filter(k=>JSON.stringify(after[k])!==JSON.stringify(p[k])).every(k=>allowed.includes(k)));
  }else{
   const allowed=['description','imageSource','images','image1','image','image2','badge','updatedAt'];
   assert.equal(after.image,'');assert.equal(after.image2,'');assert(!Object.hasOwn(after,'image3'));
   assert.equal(after.badge,'Reference image · enquiry only');assert.deepEqual(after.images,[ref.asset.path]);
   assert.match(after.description,/Exact Timzy sample photograph pending/);assert.ok(after.description.includes(ref.asset.sourcePage));
   assert(Object.keys(after).filter(k=>JSON.stringify(after[k])!==JSON.stringify(p[k])).every(k=>allowed.includes(k)));
  }
 }
 assert.deepEqual((await api.repair(g)).updated,[]);
 const ref=manifest.references[0],p=wax.find(([id])=>id===ref.id)[1];
 assert.equal(api.referencePatch(ref,{...p,price:9000},2),null);
 assert.equal(api.referencePatch(ref,{...p,images:['owner-current.jpg']},2),null);
 const row=api.outfitRows[0],p2=fixtures[0][1];
 assert.equal(api.outfitPatch(row,{...p2,materialProductId:'owner-confirmed'},2),null);
 assert.equal(api.outfitPatch(row,{...p2,description:'New owner description'},2),null);
});
